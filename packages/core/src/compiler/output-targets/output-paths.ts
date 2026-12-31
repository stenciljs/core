import { dirname } from 'path';
import ts from 'typescript';
import type * as d from '@stencil/core';

import { join, normalizePath, relative } from '../../utils';

/**
 * Output subdirectory for modules that live outside `srcDir`.
 */
const EXTERNAL_DIR = '_external';

type OutputPathConfig = Pick<d.ValidatedConfig, 'srcDir'> &
  Partial<Pick<d.ValidatedConfig, 'rootDir' | 'tsCompilerOptions'>>;

/**
 * String-based (not `path.relative`) so Windows-style paths behave the same on any host.
 *
 * @param dir the candidate parent directory
 * @param filePath the path to test
 * @returns `filePath` relative to `dir` (`''` for `dir` itself), or `undefined` when it isn't inside `dir`
 */
const childPath = (dir: string, filePath: string) => {
  const parent = normalizePath(dir, false).replace(/\/$/, '') + '/';
  const child = normalizePath(filePath, false);
  return `${child}/`.startsWith(parent) ? child.slice(parent.length) : undefined;
};

/**
 * Path of a source (or source-adjacent) file relative to an output target's directory
 * (`dist/types`, `dist/collection`, ...).
 *
 * Files under `srcDir` keep their `srcDir`-relative layout. Files outside it (e.g. shared
 * monorepo source reached via the tsconfig `rootDir`) go under {@link EXTERNAL_DIR}, keyed by
 * their path relative to that `rootDir`, so they can't escape the output directory.
 *
 * @param config the Stencil config
 * @param filePath absolute path of the file
 * @returns the output-relative path
 */
export const getOutputRelativePath = (config: OutputPathConfig, filePath: string): string => {
  const inSrc = childPath(config.srcDir, filePath);
  if (inSrc !== undefined) return inSrc;

  const inBase = childPathOfRoot(config, filePath);
  return inBase !== undefined ? join(EXTERNAL_DIR, inBase) : relative(config.srcDir, filePath);
};

/**
 * @param config the Stencil config
 * @param filePath absolute path of the file
 * @returns whether {@link getOutputRelativePath} places `filePath` inside the output directory
 */
export const isInOutputLayout = (config: OutputPathConfig, filePath: string): boolean =>
  childPath(config.srcDir, filePath) !== undefined ||
  childPathOfRoot(config, filePath) !== undefined;

const childPathOfRoot = (config: OutputPathConfig, filePath: string) => {
  const base = config.tsCompilerOptions?.rootDir ?? config.rootDir;
  return base ? childPath(base, filePath) : undefined;
};

/**
 * Rewrite a path written relative to `sourceFilePath` so it still resolves once both files are
 * laid out by {@link getOutputRelativePath}. Unchanged unless it crosses the `srcDir` boundary.
 *
 * @param config the Stencil config
 * @param sourceFilePath absolute path of the file the path appears in
 * @param relPath a path relative to `sourceFilePath`
 * @returns the output-relative path
 */
export const rewriteRelativePath = (
  config: OutputPathConfig,
  sourceFilePath: string,
  relPath: string,
): string => {
  const target = join(dirname(sourceFilePath), relPath);
  const fromInSrc = childPath(config.srcDir, sourceFilePath) !== undefined;
  if ((childPath(config.srcDir, target) !== undefined) === fromInSrc) return relPath;

  const fromOutDir = dirname(getOutputRelativePath(config, sourceFilePath));
  const spec = relative(fromOutDir, getOutputRelativePath(config, target));
  return spec.startsWith('.') ? spec : `./${spec}`;
};

/**
 * Rewrite the relative module specifiers in `code` with {@link rewriteRelativePath}.
 *
 * @param config the Stencil config
 * @param sourceFilePath absolute path of the source file `code` was produced from
 * @param code emitted JS or declaration text
 * @returns `code` with crossing specifiers rewritten
 */
export const rewriteExternalImports = (
  config: OutputPathConfig,
  sourceFilePath: string,
  code: string,
): string => {
  let out = '';
  let last = 0;

  for (const { fileName, pos } of ts.preProcessFile(code, true, true).importedFiles) {
    if (!fileName.startsWith('./') && !fileName.startsWith('../')) continue;

    const spec = rewriteRelativePath(config, sourceFilePath, fileName);
    if (spec === fileName) continue;

    const start = code.indexOf(fileName, pos);
    if (start < last) continue;
    out += code.slice(last, start) + spec;
    last = start + fileName.length;
  }

  return last === 0 ? code : out + code.slice(last);
};
