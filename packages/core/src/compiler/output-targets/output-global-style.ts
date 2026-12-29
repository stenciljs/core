import type * as d from '@stencil/core';

import {
  buildError,
  isOutputTargetGlobalStyle,
  isOutputTargetLoaderBundle,
  isOutputTargetWww,
  join,
  normalizePath,
  relative,
} from '../../utils';
import { buildGlobalStyleFromInput } from '../style/global-styles';
import { getStencilCssMergeTarget, mergeStencilCss } from './output-stencil-css';

/**
 * Output target generator for global styles.
 *
 * Builds and writes CSS for each global-style output target.
 * Each output target can have its own `input` file and `fileName`.
 *
 * The target writing `{fsNamespace}.css` into the assets dir (if any) also gets the generated
 * stencil CSS prepended - see `output-stencil-css.ts`.
 *
 * Also handles backwards-compatible copies:
 * - If `copyToLoaderBrowser` is true (default), copies to the loader-bundle browser directory
 * - Copies to www build directories for dev server usage
 *
 * @param config the Stencil configuration
 * @param compilerCtx the compiler context
 * @param buildCtx the build context
 */
export const outputGlobalStyle = async (
  config: d.ValidatedConfig,
  compilerCtx: d.CompilerCtx,
  buildCtx: d.BuildCtx,
): Promise<void> => {
  const globalStyleTargets = config.outputTargets.filter(isOutputTargetGlobalStyle);
  if (globalStyleTargets.length === 0) {
    return;
  }

  // Get other output targets for compat copies
  const loaderBundleTargets = config.outputTargets.filter(isOutputTargetLoaderBundle);
  const wwwTargets = config.outputTargets.filter(isOutputTargetWww);
  const namespace = config.fsNamespace || 'app';
  const mergeTarget = getStencilCssMergeTarget(config);

  const getLoaderPaths = ({ copyToLoaderBrowser, fileName }: d.OutputTargetGlobalStyle) =>
    copyToLoaderBrowser
      ? loaderBundleTargets.map((t) => join(t.buildDir, namespace, fileName))
      : [];
  const getWwwPaths = ({ fileName }: d.OutputTargetGlobalStyle) =>
    wwwTargets.map((t) => join(t.buildDir, fileName));

  const inputByPath = new Map<string, string>();
  for (const outputTarget of globalStyleTargets) {
    if (!outputTarget.input) continue;

    const input = normalizePath(outputTarget.input);
    const loaderPaths = getLoaderPaths(outputTarget);
    for (const path of [
      join(outputTarget.dir, outputTarget.fileName),
      ...loaderPaths,
      ...getWwwPaths(outputTarget),
    ]) {
      const otherInput = inputByPath.get(path) ?? input;
      if (otherInput !== input) {
        const [first, second, output] = [otherInput, input, path].map((p) =>
          relative(config.rootDir, p),
        );
        const orSkipCopy = loaderPaths.includes(path)
          ? ', or "copyToLoaderBrowser: false" to skip this copy'
          : '';
        const err = buildError(buildCtx.diagnostics);
        err.header = 'Global style file name clash';
        err.messageText =
          `"${first}" and "${second}" would both be written to "${output}". ` +
          `Set a different "fileName" on one of the "global-style" output targets${orSkipCopy}.`;
        return;
      }
      inputByPath.set(path, input);
    }
  }

  const timespan = buildCtx.createTimeSpan('generate global styles output started', true);

  await Promise.all(
    globalStyleTargets.map(async (outputTarget) => {
      // Skip if no input configured
      if (!outputTarget.input) {
        return;
      }

      // Build CSS for this input (uses cache if already built)
      const targetCss = await buildGlobalStyleFromInput(
        config,
        compilerCtx,
        buildCtx,
        outputTarget.input,
      );
      const css =
        outputTarget === mergeTarget
          ? await mergeStencilCss(config, compilerCtx, buildCtx, outputTarget, targetCss ?? '')
          : targetCss;

      if (!css) {
        return;
      }

      const writePromises: Promise<unknown>[] = [];

      // Write to the primary location (e.g., dist/assets/{fileName})
      const primaryPath = join(outputTarget.dir, outputTarget.fileName);
      writePromises.push(
        compilerCtx.fs.writeFile(primaryPath, css, { outputTargetType: outputTarget.type }),
      );

      for (const copyPath of [...getLoaderPaths(outputTarget), ...getWwwPaths(outputTarget)]) {
        writePromises.push(compilerCtx.fs.writeFile(copyPath, css));
      }

      await Promise.all(writePromises);
    }),
  );

  timespan.finish('generate global styles output finished');
};
