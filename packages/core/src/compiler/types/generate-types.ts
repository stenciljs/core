import type * as d from '@stencil/core';

import {
  isDtsFile,
  isOutputTargetLoaderBundle,
  isOutputTargetStandalone,
  join,
  relative,
} from '../../utils';
import { rewriteExternalImports } from '../output-targets/output-paths';
import { generateStandaloneTypes } from '../output-targets/standalone/standalone-types';
import { generateAppTypes } from './generate-app-types';
import { copyStencilCoreDts, updateStencilTypesImports } from './stencil-types';

/**
 * For a single output target, generate types, then copy the Stencil core type declaration file
 * @param config the Stencil configuration associated with the project being compiled
 * @param compilerCtx the current compiler context
 * @param buildCtx the context associated with the current build
 * @param outputTarget the output target to generate types for
 */
export const generateTypes = async (
  config: d.ValidatedConfig,
  compilerCtx: d.CompilerCtx,
  buildCtx: d.BuildCtx,
  outputTarget: d.OutputTargetTypes,
): Promise<void> => {
  if (!buildCtx.hasError) {
    await generateTypesOutput(config, compilerCtx, buildCtx, outputTarget);
    await copyStencilCoreDts(config, compilerCtx);
  }
};

/**
 * Generate type definition files and write them to a dist directory
 * @param config the Stencil configuration associated with the project being compiled
 * @param compilerCtx the current compiler context
 * @param buildCtx the context associated with the current build
 * @param outputTarget the output target to generate types for
 */
const generateTypesOutput = async (
  config: d.ValidatedConfig,
  compilerCtx: d.CompilerCtx,
  buildCtx: d.BuildCtx,
  outputTarget: d.OutputTargetTypes,
): Promise<void> => {
  // get all type declaration files in a project's src/ directory
  const srcDirItems = await compilerCtx.fs.readdir(config.srcDir, { recursive: false });
  const srcDtsFiles = srcDirItems.filter((srcItem) => srcItem.isFile && isDtsFile(srcItem.absPath));

  // Copy .d.ts files from src to dist
  // In addition, all references to @stencil/core are replaced
  const copiedDTSFilePaths = await Promise.all(
    srcDtsFiles.map(async (srcDtsFile) => {
      const relPath = relative(config.srcDir, srcDtsFile.absPath);
      const distPath = join(outputTarget.dir!, relPath);

      const originalDtsContent = await compilerCtx.fs.readFile(srcDtsFile.absPath);
      const distDtsContent = updateStencilTypesImports(
        outputTarget.dir!,
        distPath,
        rewriteExternalImports(config, srcDtsFile.absPath, originalDtsContent),
      );

      await compilerCtx.fs.writeFile(distPath, distDtsContent);
      return distPath;
    }),
  );
  const distDtsFilePath = copiedDTSFilePaths.slice(-1)[0];

  const distPath = outputTarget.dir!;
  await generateAppTypes(config, compilerCtx, buildCtx, distPath);
  const typesDir = outputTarget.dir!;

  if (distDtsFilePath) {
    await generateStandaloneTypes(config, compilerCtx, buildCtx, typesDir);
  }

  // setAssetPath is only exported from the generated bundles when at least one
  // component declares assets
  const hasAssets = buildCtx.components.some(
    (cmp) => cmp.assetsDirs != null && cmp.assetsDirs.length > 0,
  );

  // Generate loader.d.ts if loader-bundle output target exists
  const hasLoaderBundle = config.outputTargets.some(isOutputTargetLoaderBundle);
  if (hasLoaderBundle) {
    await generateLoaderTypes(compilerCtx, typesDir, hasAssets);
  }

  // Generate standalone.d.ts if standalone output target exists
  const hasStandalone = config.outputTargets.some(isOutputTargetStandalone);
  if (hasStandalone) {
    await generateStandaloneApiTypes(compilerCtx, typesDir, hasAssets);
  }
};

/**
 * Generate loader.d.ts file for the loader entry point.
 * This provides types for defineCustomElements, setNonce, and CustomElementsDefineOptions.
 *
 * @param compilerCtx the current compiler context
 * @param typesDir the directory to write the loader.d.ts file to
 * @param hasAssets whether any component declares assets, matching whether setAssetPath is actually exported
 */
const generateLoaderTypes = async (
  compilerCtx: d.CompilerCtx,
  typesDir: string,
  hasAssets: boolean,
): Promise<void> => {
  const loaderDtsContent = `export * from './components.js';
export interface CustomElementsDefineOptions {
  exclude?: string[];
  syncQueue?: boolean;
  jmp?: (c: Function) => any;
  raf?: (c: FrameRequestCallback) => number;
  ael?: (el: EventTarget, eventName: string, listener: EventListenerOrEventListenerObject, options: boolean | AddEventListenerOptions) => void;
  rel?: (el: EventTarget, eventName: string, listener: EventListenerOrEventListenerObject, options: boolean | AddEventListenerOptions) => void;
}
export declare function defineCustomElements(win?: Window, opts?: CustomElementsDefineOptions): Promise<void>;

/**
 * Used to specify a nonce value that corresponds with an application's CSP.
 * When set, the nonce will be added to all dynamically created style tags at runtime.
 * Alternatively, the nonce value can be set on a meta tag in the DOM head
 * (<meta name="csp-nonce" content="{ nonce value here }" />) which
 * will result in the same behavior.
 */
export declare function setNonce(nonce: string): void;

/**
 * Pre-configure the scoped CustomElementRegistry used by the lazy loader.
 * Call this before the bundle executes (i.e. before defineCustomElements()).
 */
export declare function setRegistry(registry: CustomElementRegistry, root?: Node): void;

/** A function that transforms a custom-element tag name before it is registered or looked up. */
export type TagTransformer = (tag: string) => string;

/**
 * Install a tag-name transformer. Every component tag name is passed through
 * this function before being registered with the registry or matched in the DOM.
 * Useful for namespacing (e.g. \`my-button\` → \`acme-button\`) in multi-library pages.
 */
export declare function setTagTransformer(transformer: TagTransformer): void;

/**
 * Get the installed tag transformer (\`undefined\` if none is set), e.g. to compose with a
 * transformer another library installed instead of replacing it.
 */
export declare function getTagTransformer(): TagTransformer | undefined;

/**
 * Pass a tag name through the installed tag transformer (returns it unchanged if none is set).
 * Useful for framework wrappers and imperative code that creates components by tag name.
 */
export declare function transformTag(tag: string): string;
${
  hasAssets
    ? `
/**
 * Used to manually set the base path where component assets can be found. The
 * default is relative to this module's own location, which may not hold once a
 * bundler relocates it, or once its CDN URL diverges from the assets' own -
 * import and call this before the module's default has been used to override it.
 * @param path the asset path to set
 * @returns the set path
 */
export declare function setAssetPath(path: string): string;
`
    : ''
}`;

  const loaderDtsPath = join(typesDir, 'loader.d.ts');
  await compilerCtx.fs.writeFile(loaderDtsPath, loaderDtsContent);
};

/**
 * Generate standalone.d.ts file for the standalone output target.
 * This provides types for setNonce and setPlatformOptions, and re-exports the component
 * types (as loader.d.ts does) so they're reachable from a standalone-only package root.
 *
 * @param compilerCtx the current compiler context
 * @param typesDir the directory to write the standalone.d.ts file to
 * @param hasAssets whether any component declares assets, matching whether setAssetPath is actually exported
 */
const generateStandaloneApiTypes = async (
  compilerCtx: d.CompilerCtx,
  typesDir: string,
  hasAssets: boolean,
): Promise<void> => {
  const standaloneDtsContent = `export * from './components.js';
/**
 * Used to specify a nonce value that corresponds with an application's CSP.
 * When set, the nonce will be added to all dynamically created style tags at runtime.
 * Alternatively, the nonce value can be set on a meta tag in the DOM head
 * (<meta name="csp-nonce" content="{ nonce value here }" />) which
 * will result in the same behavior.
 */
export declare const setNonce: (nonce: string) => void;

/**
 * Pre-configure the scoped CustomElementRegistry before the standalone bundle runs.
 * Call this before any component modules are imported. Components subsequently defined
 * via defineCustomElement() will use this registry.
 */
export declare const setRegistry: (registry: CustomElementRegistry, root?: Node) => void;

/** A function that transforms a custom-element tag name before it is registered or looked up. */
export type TagTransformer = (tag: string) => string;

/**
 * Install a tag-name transformer. Every component tag name is passed through
 * this function before being registered with the registry or matched in the DOM.
 * Useful for namespacing (e.g. \`my-button\` → \`acme-button\`) in multi-library pages.
 */
export declare const setTagTransformer: (transformer: TagTransformer) => void;

/**
 * Get the installed tag transformer (\`undefined\` if none is set), e.g. to compose with a
 * transformer another library installed instead of replacing it.
 */
export declare const getTagTransformer: () => TagTransformer | undefined;

/**
 * Pass a tag name through the installed tag transformer (returns it unchanged if none is set).
 * Useful for framework wrappers and imperative code that creates components by tag name.
 */
export declare const transformTag: (tag: string) => string;

export interface SetPlatformOptions {
  raf?: (c: FrameRequestCallback) => number;
  ael?: (el: EventTarget, eventName: string, listener: EventListenerOrEventListenerObject, options: boolean | AddEventListenerOptions) => void;
  rel?: (el: EventTarget, eventName: string, listener: EventListenerOrEventListenerObject, options: boolean | AddEventListenerOptions) => void;
}
export declare const setPlatformOptions: (opts: SetPlatformOptions) => void;
${
  hasAssets
    ? `
/**
 * Used to manually set the base path where component assets can be found. The
 * default is relative to this module's own location, which may not hold once a
 * consuming bundler relocates it - call this before any component module is imported to override.
 * @param path the asset path to set
 * @returns the set path
 */
export declare const setAssetPath: (path: string) => string;
`
    : ''
}`;

  const standaloneDtsPath = join(typesDir, 'standalone.d.ts');
  await compilerCtx.fs.writeFile(standaloneDtsPath, standaloneDtsContent);
};
