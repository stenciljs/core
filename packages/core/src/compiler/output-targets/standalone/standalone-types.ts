import { dirname } from 'path';
import type * as d from '@stencil/core';

import {
  dashToPascalCase,
  isOutputTargetStandalone,
  join,
  normalizePath,
  relative,
} from '../../../utils';

/**
 * Entrypoint for generating types for one or more `standalone` output targets defined in a Stencil project's
 * configuration
 * @param config the Stencil configuration associated with the project being compiled
 * @param compilerCtx the current compiler context
 * @param buildCtx the context associated with the current build
 * @param typesDir the path to the directory where type declarations are saved
 */
export const generateStandaloneTypes = async (
  config: d.ValidatedConfig,
  compilerCtx: d.CompilerCtx,
  buildCtx: d.BuildCtx,
  typesDir: string,
): Promise<void> => {
  const outputTargets = config.outputTargets.filter(isOutputTargetStandalone);

  await Promise.all(
    outputTargets.map((outputTarget) =>
      generateStandaloneTypesOutput(config, compilerCtx, buildCtx, typesDir, outputTarget),
    ),
  );
};

/**
 * Generates types for a single `standalone` output target definition in a Stencil project's configuration
 *
 * @param config the Stencil configuration associated with the project being compiled
 * @param compilerCtx the current compiler context
 * @param buildCtx the context associated with the current build
 * @param typesDir path to the directory where type declarations are saved
 * @param outputTarget the output target for which types are being currently generated
 */
const generateStandaloneTypesOutput = async (
  config: d.ValidatedConfig,
  compilerCtx: d.CompilerCtx,
  buildCtx: d.BuildCtx,
  typesDir: string,
  outputTarget: d.OutputTargetStandalone,
) => {
  const isBarrelExport = outputTarget.customElementsExportBehavior === 'single-export-module';
  const isBundleExport = outputTarget.customElementsExportBehavior === 'bundle';

  // the path where we're going to write the typedef for the whole standalone output
  const customElementsDtsPath = join(outputTarget.dir!, 'index.d.ts');
  // the directory where types for the individual components are written
  const componentsTypeDirectoryRelPath = relative(outputTarget.dir!, typesDir);

  const components = buildCtx.components.filter((m) => !m.isCollectionDependency);

  const componentsDtsRelPath = relDts(outputTarget.dir!, join(typesDir, 'components.d.ts'));

  // Check for user's index.ts to augment it with Stencil types
  const usersIndexJsPath = join(config.srcDir, 'index.ts');
  const hasUserIndex = await compilerCtx.fs.access(usersIndexJsPath);
  const userIndexRelPath = hasUserIndex ? normalizePath(dirname(componentsDtsRelPath)) : null;

  // Relative path from standalone dir to types/standalone.d.ts
  const standaloneTypesRelPath = relDts(outputTarget.dir!, join(typesDir, 'standalone.d.ts'));

  const code = [
    // To mirror the index.js file and only export the typedefs for the
    // entities exported there, we will re-export the typedefs iff
    // the `customElementsExportBehavior` is set to barrel component exports
    ...(isBarrelExport
      ? [
          `/* ${config.namespace} custom elements */`,
          ...components.map((component) => {
            const exportName = dashToPascalCase(component.tagName);
            const importName = component.componentClassName;

            // typedefs for individual components can be found under paths like
            // $TYPES_DIR/components/my-component/my-component.d.ts
            //
            // To construct this path we:
            //
            // - get the relative path to the component's source file from the source directory
            // - join that relative path to the relative path from the `index.d.ts` file to the
            //   directory where typedefs are saved
            const componentSourceRelPath = relative(
              config.srcDir,
              component.sourceFilePath,
            ).replace(/\.tsx?$/, '.js');
            const componentDTSPath = join(componentsTypeDirectoryRelPath, componentSourceRelPath);

            const defineFunctionExportName = `defineCustomElement${exportName}`;
            // Get the path to the sibling typedef file for the current component
            // When we bundle the code to generate the component JS files it generates
            // the JS and typedef files based on the component tag name. So, we can
            // just use the tagname to create the relative path
            const localComponentTypeDefFilePath = `./${component.tagName}.js`;

            return [
              `export { ${importName} as ${exportName} } from '${
                componentDTSPath.startsWith('.') ? componentDTSPath : './' + componentDTSPath
              }';`,
              // We need to alias each `defineCustomElement` function typedef to match the aliased name given to the
              // function in the `index.js`
              `export { defineCustomElement as ${defineFunctionExportName} } from '${localComponentTypeDefFilePath}';`,
            ].join('\n');
          }),
          ``,
        ]
      : []),
    // Re-export standalone API types from the centralized types directory
    `export * from '${standaloneTypesRelPath}';`,
    // Always export user's index.ts types if it exists (matching JS behavior)
    ...(userIndexRelPath ? [``, `export * from '${userIndexRelPath}/index.js';`] : []),
    ...(isBundleExport
      ? [
          ``,
          `/**`,
          ` * Utility to define all custom elements within this package using the tag name provided in the component's source.`,
          ` * When defining each custom element, it will also check it's safe to define by:`,
          ` *`,
          ` * 1. Ensuring the "customElements" registry is available in the global context (window).`,
          ` * 2. Ensuring that the component tag name is not already defined.`,
          ` *`,
          ` * Use the standard [customElements.define()](https://developer.mozilla.org/en-US/docs/Web/API/CustomElementRegistry/define)`,
          ` * method instead to define custom elements individually, or to provide a different tag name.`,
          ` */`,
          `export declare const defineCustomElements: (opts?: any) => void;`,
        ]
      : []),
  ];

  // Export from components.d.ts for barrel exports if user doesn't have an index.ts
  if (isBarrelExport && !userIndexRelPath) {
    code.push(`export * from '${componentsDtsRelPath}';`);
  }

  await compilerCtx.fs.writeFile(customElementsDtsPath, code.join('\n') + `\n`, {
    outputTargetType: outputTarget.type,
  });

  await Promise.all(
    components.map(async (cmp) => {
      const dtsCode = generateCustomElementType(componentsDtsRelPath, cmp);
      const fileName = `${cmp.tagName}.d.ts`;
      const filePath = join(outputTarget.dir!, fileName);
      await compilerCtx.fs.writeFile(filePath, dtsCode, { outputTargetType: outputTarget.type });
    }),
  );

  // Generate loader.d.ts if autoLoader is enabled
  if (outputTarget.autoLoader) {
    const loaderFileName =
      typeof outputTarget.autoLoader === 'object'
        ? outputTarget.autoLoader.fileName || 'loader'
        : 'loader';
    const loaderDtsPath = join(outputTarget.dir!, `${loaderFileName}.d.ts`);
    // matches the hasComponentsWithAssets check in addStandaloneInputs, which decides
    // whether setAssetPath is actually exported from the generated loader module
    const hasAssets = buildCtx.components.some(
      (cmp) => cmp.assetsDirs != null && cmp.assetsDirs.length > 0,
    );
    const loaderDtsCode = generateLoaderType(hasAssets);
    await compilerCtx.fs.writeFile(loaderDtsPath, loaderDtsCode, {
      outputTargetType: outputTarget.type,
    });
  }
};

/**
 * Generate a type declaration file for the auto-loader module
 * @param hasAssets whether any component declares assets, matching whether setAssetPath is actually exported
 * @returns the contents of the type declaration file for the loader
 */
const generateLoaderType = (hasAssets: boolean): string => {
  return [
    `/**`,
    ` * Start the auto-loader, scanning the DOM and watching for changes.`,
    ` * The loader uses MutationObserver to detect when custom elements are added`,
    ` * to the DOM and lazily loads their definitions.`,
    ` * @param root - The root element to observe (default: document.body)`,
    ` */`,
    `export declare function start(root?: Element): void;`,
    ``,
    `/**`,
    ` * Stop the auto-loader and disconnect the MutationObserver.`,
    ` */`,
    `export declare function stop(): void;`,
    ``,
    ...(hasAssets
      ? [
          `/**`,
          ` * Used to manually set the base path where component assets can be found. The`,
          ` * default is relative to this module's own location, which may not hold once a`,
          ` * consuming bundler relocates it - call this before start() to override.`,
          ` * @param path the asset path to set`,
          ` * @returns the set path`,
          ` */`,
          `export declare function setAssetPath(path: string): string;`,
          ``,
        ]
      : []),
  ].join('\n');
};

/**
 * Generate a type declaration file for a specific Stencil component
 * @param componentsDtsRelPath the path to a root type declaration file from which commonly used entities can be
 * referenced from in the newly generated file
 * @param cmp the component to generate the type declaration file for
 * @returns the contents of the type declaration file for the provided `cmp`
 */
export const generateCustomElementType = (
  componentsDtsRelPath: string,
  cmp: d.ComponentCompilerMeta,
): string => {
  const tagNameAsPascal = dashToPascalCase(cmp.tagName);
  const o: string[] = [
    `import type { Components, JSX } from "${componentsDtsRelPath}";`,
    `import type { HTMLStencilElement } from "${dirname(componentsDtsRelPath)}/stencil-public-runtime.js";`,
    ``,
    `interface ${tagNameAsPascal} extends Components.${tagNameAsPascal}, HTMLStencilElement {}`,
    `export const ${tagNameAsPascal}: {`,
    `    prototype: ${tagNameAsPascal};`,
    `    new (): ${tagNameAsPascal};`,
    `};`,
    `/**`,
    ` * Used to define this component and all nested components recursively.`,
    ` */`,
    `export const defineCustomElement: (opts?: { registry?: CustomElementRegistry }) => void;`,
    ``,
  ];

  return o.join('\n');
};

/**
 * Determines the relative path between two provided paths. If a type declaration file extension is present on
 * `dtsPath`, it is replaced with `.js`, as `nodenext` consumers need an extension.
 * @param fromPath the path from which to start at
 * @param dtsPath the destination path
 * @returns the relative path from the provided `fromPath` to the `dtsPath`
 */
const relDts = (fromPath: string, dtsPath: string): string => {
  dtsPath = relative(fromPath, dtsPath);

  return normalizePath(dtsPath.replace(/\.d\.ts$/, '.js'), true);
};
