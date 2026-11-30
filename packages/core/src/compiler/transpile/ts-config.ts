import ts from 'typescript';
import type * as d from '@stencil/core';

import { isOutputTargetTypes, join } from '../../utils';

/**
 * Derive a {@link ts.CompilerOptions} object from the options currently set
 * on the user-supplied configuration object.
 *
 * Some of these options (like the `module` setting) are hardcoded here, but
 * the following are derived from the configuration object:
 *
 * - if one of the output targets requires type declaration output then we'll set `declaration: true`
 * - the `rootDir` is the user's tsconfig `compilerOptions.rootDir` when set, otherwise {@link d.Config.rootDir}
 * - the `outDir` is set to the configured cache directory
 * - the `sourceMap` and `inlineSources` options are set based on the user's
 *   {@link d.Config.sourceMap} configuration
 *
 * @param config the current user-supplied configuration
 * @returns an object containing TypeScript compiler options
 */
export const getTsOptionsToExtend = (config: d.ValidatedConfig): ts.CompilerOptions => {
  const cacheDir = config.cacheDir || config.sys.tmpDirSync();

  const tsOptions: ts.CompilerOptions = {
    experimentalDecorators: true,
    // if the `TYPES` output target is present then we'd like to emit
    // declaration files
    declaration: config.outputTargets.some(isOutputTargetTypes),
    module: config.tsCompilerOptions?.module || ts.ModuleKind.ESNext,
    // Only `NodeJs` and `Bundler` are supported: Stencil hardcodes `module: ESNext` for its
    // bundler-based (rolldown/esbuild) output pipeline, which is incompatible with
    // Node16/NodeNext (they require `module` to match exactly, and mandate explicit file
    // extensions on relative imports, which Stencil components don't use). Default to
    // `Bundler` rather than the deprecated `NodeJs`/`Node10` unless a user explicitly opted
    // into it.
    moduleResolution:
      config.tsCompilerOptions?.moduleResolution === ts.ModuleResolutionKind.NodeJs
        ? ts.ModuleResolutionKind.NodeJs
        : ts.ModuleResolutionKind.Bundler,
    noEmitOnError: config.tsCompilerOptions?.noEmitOnError || false,
    // Explicitly set rootDir so TypeScript doesn't have to infer it from the
    // LCA of source files - important when the tsconfig lives at a different
    // location from the source root (e.g. a shared test fixture).
    // An explicit `compilerOptions.rootDir` from the user's tsconfig wins, so
    // sources outside the Stencil package (e.g. a shared monorepo directory)
    // don't trigger TS6059.
    rootDir: config.tsCompilerOptions?.rootDir ?? config.rootDir,
    outDir: cacheDir,
    sourceMap: config.sourceMap,
    inlineSources: config.sourceMap,
    // Enable incremental compilation with persistent .tsbuildinfo file
    // This allows TypeScript to skip re-checking unchanged files on cold builds
    incremental: config.enableCache !== false,
    tsBuildInfoFile: config.enableCache !== false ? join(cacheDir, '.tsbuildinfo') : undefined,
  };

  // Default to skipping full type-checking of .d.ts files (lib.dom.d.ts, node_modules
  // types, etc.) since that's a large chunk of cold-build cost.
  // Only apply it when the user's own tsconfig (including via
  // `extends`) hasn't already made an explicit choice.
  if (config.tsCompilerOptions?.skipLibCheck === undefined) {
    tsOptions.skipLibCheck = true;
  }

  return tsOptions;
};
