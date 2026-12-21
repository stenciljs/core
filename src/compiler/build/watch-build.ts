import { isString, resolve } from '@utils';
import { dirname } from 'path';
import type ts from 'typescript';

import type * as d from '../../declarations';
import { compilerRequest } from '../bundle/dev-module';
import {
  filesChanged,
  hasHtmlChanges,
  hasScriptChanges,
  hasStyleChanges,
  isWatchIgnorePath,
  scriptsAdded,
  scriptsDeleted,
} from '../fs-watch/fs-watch-rebuild';
import { hasServiceWorkerChanges } from '../service-worker/generate-sw';
import { createTsWatchProgram } from '../transpile/create-watch-program';
import { build } from './build';
import { BuildContext } from './build-ctx';

/**
 * This method contains context and functionality for a TS watch build. This is called via
 * the compiler when running a build in watch mode (i.e. `stencil build --watch`).
 *
 * In essence, this method tracks all files that change while the program is running to trigger
 * a rebuild of a Stencil project using a {@link ts.EmitAndSemanticDiagnosticsBuilderProgram}.
 *
 * @param config The validated config for the Stencil project
 * @param compilerCtx The compiler context for the project
 * @returns An object containing helper methods for the dev-server's watch program
 */
export const createWatchBuild = async (
  config: d.ValidatedConfig,
  compilerCtx: d.CompilerCtx,
): Promise<d.CompilerWatcher> => {
  let isRebuild = false;
  let tsWatchProgram: {
    program: ts.WatchOfConfigFile<ts.EmitAndSemanticDiagnosticsBuilderProgram>;
    rebuild: () => void;
  };
  let closeResolver: Function;
  const watchWaiter = new Promise<d.WatcherCloseResults>((resolve) => (closeResolver = resolve));

  const dirsAdded = new Set<string>();
  const dirsDeleted = new Set<string>();
  const filesAdded = new Set<string>();
  const filesUpdated = new Set<string>();
  const filesDeleted = new Set<string>();

  /**
   * A callback function that is invoked to trigger a rebuild of a Stencil project. This will
   * update the build context with the associated file changes (these are used downstream to trigger
   * HMR) and then calls the `build()` function to execute the Stencil build.
   *
   * @param tsBuilder A {@link ts.BuilderProgram} to be passed to the `build()` function.
   */
  const onBuild = async (tsBuilder: ts.BuilderProgram) => {
    const buildCtx = new BuildContext(config, compilerCtx);
    buildCtx.isRebuild = isRebuild;
    buildCtx.requiresFullBuild = !isRebuild;
    buildCtx.dirsAdded = Array.from(dirsAdded.keys()).sort();
    buildCtx.dirsDeleted = Array.from(dirsDeleted.keys()).sort();
    buildCtx.filesAdded = Array.from(filesAdded.keys()).sort();
    buildCtx.filesUpdated = Array.from(filesUpdated.keys()).sort();
    buildCtx.filesDeleted = Array.from(filesDeleted.keys()).sort();
    buildCtx.filesChanged = filesChanged(buildCtx);
    buildCtx.scriptsAdded = scriptsAdded(buildCtx);
    buildCtx.scriptsDeleted = scriptsDeleted(buildCtx);
    buildCtx.hasScriptChanges = hasScriptChanges(buildCtx);
    buildCtx.hasStyleChanges = hasStyleChanges(buildCtx);
    buildCtx.hasHtmlChanges = hasHtmlChanges(config, buildCtx);
    buildCtx.hasServiceWorkerChanges = hasServiceWorkerChanges(config, buildCtx);

    if (config.flags.debug) {
      config.logger.debug(`WATCH_BUILD::watchBuild::onBuild filesAdded: ${formatFilesForDebug(buildCtx.filesAdded)}`);
      config.logger.debug(
        `WATCH_BUILD::watchBuild::onBuild filesDeleted: ${formatFilesForDebug(buildCtx.filesDeleted)}`,
      );
      config.logger.debug(
        `WATCH_BUILD::watchBuild::onBuild filesUpdated: ${formatFilesForDebug(buildCtx.filesUpdated)}`,
      );
      config.logger.debug(
        `WATCH_BUILD::watchBuild::onBuild filesWritten: ${formatFilesForDebug(buildCtx.filesWritten)}`,
      );
    }

    // Make sure all files in the module map are still in the fs
    // Otherwise, we can run into build errors because the compiler can think
    // there are two component files with the same tag name
    Array.from(compilerCtx.moduleMap.keys()).forEach((key) => {
      if (filesUpdated.has(key) || filesDeleted.has(key)) {
        // Check if the file exists in the fs
        const fileExists = compilerCtx.fs.accessSync(key);
        if (!fileExists) {
          compilerCtx.moduleMap.delete(key);
        }
      }
    });

    // Make sure all added/updated files are watched
    // We need to check both added/updates since the TS watch program behaves kinda weird
    // and doesn't always handle file renames the same way
    new Set([...filesUpdated, ...filesAdded]).forEach((filePath) => {
      compilerCtx.addWatchFile(filePath);
    });

    dirsAdded.clear();
    dirsDeleted.clear();
    filesAdded.clear();
    filesUpdated.clear();
    filesDeleted.clear();

    emitFsChange(compilerCtx, buildCtx);

    buildCtx.start();

    // Rebuild the project
    const result = await build(config, compilerCtx, buildCtx, tsBuilder);

    if (result && !result.hasError) {
      isRebuild = true;
    }
  };

  /**
   * Utility method for formatting a debug message that must either list a number of files, or the word 'none' if the
   * provided list is empty
   *
   * @param files a list of files, the list may be empty
   * @returns the provided list if it is not empty. otherwise, return the word 'none'
   */
  const formatFilesForDebug = (files: ReadonlyArray<string>): string => {
    /**
     * In the created message, it's important that there's no whitespace prior to the file name.
     * Stencil's logger will split messages by whitespace according to the width of the terminal window.
     * Since file names can be fully qualified paths (and therefore quite long), putting whitespace between a '-' and
     * the path can lead to formatted messages where the '-' is on its own line
     */
    return files.length > 0 ? files.map((filename: string) => `-${filename}`).join('\n') : 'none';
  };

  /**
   * Utility method to start/construct the watch program. This will mark
   * all relevant files to be watched and then call a method to build the TS
   * program responsible for building the project.
   *
   * @returns A promise of the result of creating the watch program.
   */
  const start = async () => {
    /**
     * Stencil watches the following directories for changes:
     */
    await Promise.all([
      /**
       * the `srcDir` directory, e.g. component files
       */
      watchFiles(compilerCtx, config.srcDir, {
        excludeExtensions: getSrcDirExcludeExtensions(config),
      }),
      /**
       * the root directory, e.g. `stencil.config.ts`
       */
      watchFiles(compilerCtx, config.rootDir, {
        recursive: false,
      }),
      /**
       * the external directories, defined in `watchExternalDirs`, e.g. `node_modules`
       */
      ...(config.watchExternalDirs || []).map((dir) => watchFiles(compilerCtx, dir)),
    ]);

    tsWatchProgram = await createTsWatchProgram(config, onBuild);
    return watchWaiter;
  };

  /**
   * A map of absolute directory paths and their associated {@link d.CompilerFileWatcher} (which contains
   * the ability to teardown the watcher for the specific directory)
   */
  const watchingDirs = new Map<string, d.CompilerFileWatcher>();
  /**
   * A map of absolute file paths and their associated {@link d.CompilerFileWatcher} (which contains
   * the ability to teardown the watcher for the specific file)
   */
  const watchingFiles = new Map<string, d.CompilerFileWatcher>();

  /**
   * Callback method that will execute whenever TS alerts us that a file change
   * has occurred. This will update the appropriate set with the file path based on the
   * type of change, and then will kick off a rebuild of the project.
   *
   * @param filePath The absolute path to the file in the Stencil project
   * @param eventKind The type of file change that occurred (update, add, delete)
   */
  const onFsChange: d.CompilerFileWatcherCallback = (filePath, eventKind) => {
    if (tsWatchProgram && !isWatchIgnorePath(config, filePath)) {
      if (config.buildDocs && isUnchangedMarkdownFile(config, compilerCtx, filePath)) {
        // Stencil itself writes markdown files when generating docs (e.g. a component's readme). Rebuilding
        // because of that write would generate and write the same docs again, so only make sure the file is
        // watched, in order to pick up later edits to it.
        compilerCtx.addWatchFile(filePath);
        return;
      }

      updateCompilerCtxCache(config, compilerCtx, filePath, eventKind);

      switch (eventKind) {
        case 'dirAdd':
          dirsAdded.add(filePath);
          break;
        case 'dirDelete':
          dirsDeleted.add(filePath);
          break;
        case 'fileAdd':
          filesAdded.add(filePath);
          break;
        case 'fileUpdate':
          filesUpdated.add(filePath);
          break;
        case 'fileDelete':
          filesDeleted.add(filePath);
          break;
      }

      config.logger.debug(
        `WATCH_BUILD::fs_event_change - type=${eventKind}, path=${filePath}, time=${new Date().getTime()}`,
      );

      // Trigger a rebuild of the project
      tsWatchProgram.rebuild();
    }
  };

  /**
   * Callback method that will execute when TS alerts us that a directory modification has occurred.
   * This will just call the `onFsChange()` callback method with the same arguments.
   *
   * @param filePath The absolute path to the file in the Stencil project
   * @param eventKind The type of file change that occurred (update, add, delete)
   */
  const onDirChange: d.CompilerFileWatcherCallback = (filePath, eventKind) => {
    if (eventKind != null) {
      onFsChange(filePath, eventKind);
    }
  };

  /**
   * Utility method to teardown the TS watch program and close/clear all watched files.
   *
   * @returns An object with the `exitCode` status of the teardown.
   */
  const close = async () => {
    watchingDirs.forEach((w) => w.close());
    watchingFiles.forEach((w) => w.close());
    watchingDirs.clear();
    watchingFiles.clear();

    if (tsWatchProgram) {
      tsWatchProgram.program.close();
      tsWatchProgram = null;
    }

    const watcherCloseResults: d.WatcherCloseResults = {
      exitCode: 0,
    };
    closeResolver(watcherCloseResults);
    return watcherCloseResults;
  };

  const request = async (data: d.CompilerRequest) => compilerRequest(config, compilerCtx, data);

  // Add a definition to the `compilerCtx` for `addWatchFile`
  // This method will add the specified file path to the watched files collection and instruct
  // the `CompilerSystem` what to do when a file change occurs (the `onFsChange()` callback)
  compilerCtx.addWatchFile = (filePath) => {
    if (isString(filePath) && !watchingFiles.has(filePath) && !isWatchIgnorePath(config, filePath)) {
      watchingFiles.set(filePath, config.sys.watchFile(filePath, onFsChange));
    }
  };

  // Add a definition to the `compilerCtx` for `addWatchDir`
  // This method will add the specified file path to the watched directories collection and instruct
  // the `CompilerSystem` what to do when a directory change occurs (the `onDirChange()` callback)
  compilerCtx.addWatchDir = (dirPath, recursive) => {
    if (isString(dirPath) && !watchingDirs.has(dirPath) && !isWatchIgnorePath(config, dirPath)) {
      watchingDirs.set(dirPath, config.sys.watchDirectory(dirPath, onDirChange, recursive));
    }
  };

  // When the compiler system destroys, we need to also destroy this watch program
  config.sys.addDestroy(close);

  return {
    start,
    close,
    on: compilerCtx.events.on,
    request,
  };
};

/**
 * A list of directories that are excluded from being watched for changes.
 */
const EXCLUDE_DIRS = ['.cache', '.git', '.github', '.stencil', '.vscode', 'node_modules'];

/**
 * A list of file extensions that are excluded from being watched for changes.
 */
const EXCLUDE_EXTENSIONS = [
  '.md',
  '.markdown',
  '.txt',
  '.spec.ts',
  '.spec.tsx',
  '.e2e.ts',
  '.e2e.tsx',
  '.gitignore',
  '.editorconfig',
];

/**
 * A list of markdown file extensions. Markdown files are excluded from being watched for changes, unless docs are
 * being generated, in which case a component's `readme.md` and `usage/*.md` files are inputs of the build.
 */
const MARKDOWN_EXTENSIONS = ['.md', '.markdown'];

/**
 * Check whether a file is a markdown file
 *
 * @param filePath the path of the file to check
 * @returns whether the file has a markdown extension
 */
const isMarkdownFile = (filePath: string): boolean => {
  const lowerCasePath = filePath.toLowerCase();
  return MARKDOWN_EXTENSIONS.some((ext) => lowerCasePath.endsWith(ext));
};

/**
 * Get the file extensions to exclude from being watched in the `srcDir` directory. When docs are being generated
 * (e.g. `stencil build --watch --docs`), markdown files are watched so that changes to a component's readme and
 * usage files are reflected in the generated docs.
 *
 * @param config the validated config for the Stencil project
 * @returns a list of file extensions to exclude from being watched
 */
const getSrcDirExcludeExtensions = (config: d.ValidatedConfig): string[] =>
  config.buildDocs ? EXCLUDE_EXTENSIONS.filter((ext) => !isMarkdownFile(ext)) : EXCLUDE_EXTENSIONS;

/**
 * Check whether a markdown file on disk has the same content as the copy of it in the compiler's in-memory file
 * system. This is the case when Stencil wrote the file itself (e.g. a readme written by the `docs-readme` output
 * target), or when the file was saved without any change.
 *
 * @param config the validated config for the Stencil project
 * @param compilerCtx the compiler context for the Stencil project
 * @param filePath the path of the file to check
 * @returns `true` if the file is a markdown file whose content is unchanged, `false` otherwise
 */
const isUnchangedMarkdownFile = (config: d.ValidatedConfig, compilerCtx: d.CompilerCtx, filePath: string): boolean => {
  if (!isMarkdownFile(filePath)) {
    return false;
  }

  const inMemoryFile = compilerCtx.fs.getItem(filePath);
  if (!inMemoryFile.exists || !isString(inMemoryFile.fileText)) {
    return false;
  }

  return config.sys.readFileSync(filePath) === inMemoryFile.fileText;
};

/**
 * Marks all root files of a Stencil project to be watched for changes. Whenever
 * one of these files is determined as changed (according to TS), a rebuild of the project will execute.
 *
 * @param compilerCtx The compiler context for the Stencil project
 * @param dir The directory to watch for changes
 * @param options The options to watch files in the directory
 * @param options.recursive Whether to watch files recursively
 * @param options.excludeDirNames A list of directories to exclude from being watched
 * @param options.excludeExtensions A list of file extensions to exclude from being watched for changes
 */
const watchFiles = async (
  compilerCtx: d.CompilerCtx,
  dir: string,
  options?: {
    recursive?: boolean;
    excludeDirNames?: string[];
    excludeExtensions?: string[];
  },
) => {
  const recursive = options?.recursive ?? true;
  const excludeDirNames = options?.excludeDirNames ?? EXCLUDE_DIRS;
  const excludeExtensions = options?.excludeExtensions ?? EXCLUDE_EXTENSIONS;

  /**
   * non-src files that cause a rebuild
   * mainly for root level config files, and getting an event when they change
   */
  const rootFiles = await compilerCtx.fs.readdir(dir, {
    recursive,
    excludeDirNames,
    excludeExtensions,
  });

  /**
   * If the directory is watched recursively, we need to watch the directory itself.
   */
  if (recursive) {
    compilerCtx.addWatchDir(dir, true);
  }

  /**
   * Iterate over each file in the collection (filter out directories) and add
   * a watcher for each
   */
  rootFiles.filter(({ isFile }) => isFile).forEach(({ absPath }) => compilerCtx.addWatchFile(absPath));
};

const emitFsChange = (compilerCtx: d.CompilerCtx, buildCtx: BuildContext) => {
  if (
    buildCtx.dirsAdded.length > 0 ||
    buildCtx.dirsDeleted.length > 0 ||
    buildCtx.filesUpdated.length > 0 ||
    buildCtx.filesAdded.length > 0 ||
    buildCtx.filesDeleted.length > 0
  ) {
    compilerCtx.events.emit('fsChange', {
      dirsAdded: buildCtx.dirsAdded.slice(),
      dirsDeleted: buildCtx.dirsDeleted.slice(),
      filesUpdated: buildCtx.filesUpdated.slice(),
      filesAdded: buildCtx.filesAdded.slice(),
      filesDeleted: buildCtx.filesDeleted.slice(),
    });
  }
};

const updateCompilerCtxCache = (
  config: d.ValidatedConfig,
  compilerCtx: d.CompilerCtx,
  path: string,
  kind: d.CompilerFileWatcherEvent,
) => {
  compilerCtx.fs.clearFileCache(path);
  compilerCtx.changedFiles.add(path);

  if (kind === 'fileDelete') {
    compilerCtx.moduleMap.delete(path);
  } else if (kind === 'dirDelete') {
    const fsRootDir = resolve('/');
    compilerCtx.moduleMap.forEach((_, moduleFilePath) => {
      let moduleAncestorDir = dirname(moduleFilePath);

      for (let i = 0; i < 50; i++) {
        if (moduleAncestorDir === config.rootDir || moduleAncestorDir === fsRootDir) {
          break;
        }

        if (moduleAncestorDir === path) {
          compilerCtx.fs.clearFileCache(moduleFilePath);
          compilerCtx.moduleMap.delete(moduleFilePath);
          compilerCtx.changedFiles.add(moduleFilePath);
          break;
        }

        moduleAncestorDir = dirname(moduleAncestorDir);
      }
    });
  }
};
