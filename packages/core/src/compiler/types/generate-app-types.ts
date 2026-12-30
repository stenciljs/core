import { isAbsolute } from 'path';
import type * as d from '@stencil/core';

import {
  addDocBlock,
  GENERATED_DTS,
  getComponentsDtsSrcFilePath,
  normalizePath,
  relative,
  resolve,
} from '../../utils';
import { rewriteExternalImports } from '../output-targets/output-paths';
import { generateComponentTypes } from './generate-component-types';
import { generateEventDetailTypes } from './generate-event-detail-types';
import { updateStencilTypesImports } from './stencil-types';
import { COMPONENTS_DTS_HEADER, sortImportNames } from './types-utils';
import { updateReferenceTypeImports } from './update-import-refs';

/**
 * Above this many required props on a single component, the generated `OneOf<>` required-prop
 * check is skipped entirely (falling back to unchecked optional `attr:`/`prop:` variants) rather
 * than risking exponential failure in the TS checker - see the comment at its usage site.
 */
const MAX_ONE_OF_REQUIRED_PROPS = 8;

/**
 * Generates and writes a `components.d.ts` file to disk. This file may be written to the `src` directory of a project,
 * or be written to a directory that is meant to be distributed.
 * @param config the Stencil configuration associated with the project being compiled
 * @param compilerCtx the current compiler context
 * @param buildCtx the context associated with the current build
 * @param destination the relative directory in the filesystem to write the type declaration file to
 * @returns `true` if the type declaration file written to disk has changed, `false` otherwise
 */
export const generateAppTypes = async (
  config: d.ValidatedConfig,
  compilerCtx: d.CompilerCtx,
  buildCtx: d.BuildCtx,
  destination: string,
): Promise<boolean> => {
  // only gather components that are still root ts files we've found and have component metadata
  // the compilerCtx cache may still have files that may have been deleted/renamed
  const timespan = buildCtx.createTimeSpan(`generated app types started`, true);
  const areTypesInternal = destination === 'src';

  // Generate d.ts files for component types
  let componentTypesFileContent = generateComponentTypesFile(
    [
      ...buildCtx.components.filter((m) => !m.isCollectionDependency),
      ...buildCtx.cssOnlyComponents,
    ],
    config,
    areTypesInternal,
    (path) => compilerCtx.fs.statSync(path).isFile,
  );

  // immediately write the components.d.ts file to disk and put it into fs memory
  let componentsDtsFilePath = getComponentsDtsSrcFilePath(config);

  if (!areTypesInternal) {
    // import paths are generated relative to `srcDir`, where the internal copy lives
    componentTypesFileContent = rewriteExternalImports(
      config,
      componentsDtsFilePath,
      componentTypesFileContent,
    );
    componentsDtsFilePath = resolve(destination, GENERATED_DTS);
    componentTypesFileContent = updateStencilTypesImports(
      destination,
      componentsDtsFilePath,
      componentTypesFileContent,
    );
  }

  const writeResults = await compilerCtx.fs.writeFile(
    normalizePath(componentsDtsFilePath),
    componentTypesFileContent,
    {
      immediateWrite: true,
    },
  );
  const hasComponentsDtsChanged = writeResults.changedContent;

  const componentsDtsRelFileName = relative(config.rootDir, componentsDtsFilePath);
  if (hasComponentsDtsChanged) {
    config.logger.debug(`generateAppTypes: ${componentsDtsRelFileName} has changed`);
  }

  timespan.finish(`generated app types finished: ${componentsDtsRelFileName}`);
  return hasComponentsDtsChanged;
};

/**
 * The config {@link generateComponentTypesFile} reads - a subset of {@link d.ValidatedConfig}, so
 * callers without a full compiler context (e.g. `@stencil/unplugin`) can generate the same file.
 */
export type ComponentTypesConfig = Pick<d.ValidatedConfig, 'srcDir'> &
  Partial<
    Pick<d.ValidatedConfig, 'signalBacking' | 'transformAliasedImportPaths' | 'tsCompilerOptions'>
  >;

/**
 * Published types need file extensions on relative imports for `nodenext` consumers.
 * @param filePath absolute path of an imported module, with or without its source extension
 * @param isFile checks whether a source file exists
 * @returns the path ending in `.js`, or `filePath` if no source file is found for it
 */
const withJsExtension = (filePath: string, isFile: (path: string) => boolean) => {
  const sourcePath = /\.tsx?$/.test(filePath)
    ? filePath
    : // the order TypeScript resolves in
      ['.ts', '.tsx', '.d.ts', '/index.ts', '/index.tsx', '/index.d.ts']
        .map((suffix) => filePath + suffix)
        .find(isFile);
  return sourcePath?.replace(/(\.d)?\.tsx?$/, '.js') ?? filePath;
};

/**
 * Generates a `components.d.ts` file's contents, which contains the typings for all components in a Stencil project
 * @param components every component to type - JS-backed and CSS-only alike
 * @param config the config fields that affect the output - see {@link ComponentTypesConfig}
 * @param areTypesInternal determines if non-exported type definitions are being generated or not
 * @param isFile checks whether a source file exists, to find the one behind an extensionless import
 * @returns the contents of the `components.d.ts` file
 */
export const generateComponentTypesFile = (
  components: d.ComponentCompilerMeta[],
  config: ComponentTypesConfig,
  areTypesInternal = true,
  isFile: (path: string) => boolean = () => false,
): string => {
  let typeImportData: d.TypesImportData = {};
  const c: string[] = [];
  const allTypes = new Map<string, number>();
  const componentEventDetailTypes: d.TypesModule[] = [];

  const modules: d.TypesModule[] = components.map((cmp) => {
    /**
     * Generate a key-value store that uses the path to the file where an import is defined as the key, and an object
     * containing the import's original name and any 'new' name we give it to avoid collisions. We're generating this
     * data structure for each Stencil component in series, therefore the memory footprint of this entity will likely
     * grow as more components (with additional types) are processed.
     */
    typeImportData = updateReferenceTypeImports(
      typeImportData,
      allTypes,
      cmp,
      cmp.sourceFilePath,
      config,
    );
    if (cmp.events.length > 0) {
      /**
       * Only generate event detail types for components that have events.
       */
      componentEventDetailTypes.push(generateEventDetailTypes(cmp));
    }
    return generateComponentTypes(cmp, typeImportData, areTypesInternal, !!config.signalBacking);
  });

  c.push(COMPONENTS_DTS_HEADER);
  c.push(`import { HTMLStencilElement, JSXBase } from "@stencil/core/runtime";`);
  if (config.signalBacking) {
    c.push(`import { STENCIL_SIGNALS_SYMBOL, type ReadonlySignal } from "@stencil/core/signals";`);
    c.push(`export { STENCIL_SIGNALS_SYMBOL } from "@stencil/core/signals";`);
  }

  // Generate import and export statements for type dependencies
  const imports: string[] = [];
  const exports: string[] = [];

  Object.keys(typeImportData).forEach((filePath) => {
    const typeData = typeImportData[filePath];

    let importFilePath = filePath;
    if (isAbsolute(filePath)) {
      const modulePath = areTypesInternal
        ? filePath.replace(/\.(tsx|ts)$/, '')
        : withJsExtension(filePath, isFile);
      importFilePath = normalizePath('./' + relative(config.srcDir, modulePath));
    }

    // A module may have multiple local aliases for its default export.
    const defaultImports = typeData.filter((td) => td.isDefault);

    if (defaultImports.length > 0) {
      const [defaultImport, ...additionalDefaultImports] = defaultImports;
      const namedImports = typeData.filter((td) => !td.isDefault);
      const namedPart = namedImports
        .sort(sortImportNames)
        .map((td) => {
          if (td.originalName === '') {
            return `${td.localName}`;
          } else if (td.originalName === td.importName) {
            return `${td.originalName}`;
          } else {
            return `${td.originalName} as ${td.importName}`;
          }
        })
        .join(`, `);

      // Combine the first default alias with named imports when both are present.
      if (namedImports.length > 0) {
        imports.push(
          `import ${defaultImport.importName}, { ${namedPart} } from "${importFilePath}";`,
        );
        exports.push(
          `export { default as ${defaultImport.importName}, ${namedPart} } from "${importFilePath}";`,
        );
      } else {
        // Emit the first default alias by itself when there are no named imports.
        imports.push(`import ${defaultImport.importName} from "${importFilePath}";`);
        exports.push(`export { default as ${defaultImport.importName} } from "${importFilePath}";`);
      }

      // Each additional default alias needs its own import statement.
      additionalDefaultImports.forEach((td) => {
        imports.push(`import ${td.importName} from "${importFilePath}";`);
        exports.push(`export { default as ${td.importName} } from "${importFilePath}";`);
      });
    } else {
      // Named imports only
      const namedPart = typeData
        .sort(sortImportNames)
        .map((td) => {
          if (td.originalName === '') {
            return `${td.localName}`;
          } else if (td.originalName === td.importName) {
            return `${td.originalName}`;
          } else {
            return `${td.originalName} as ${td.importName}`;
          }
        })
        .join(`, `);
      imports.push(`import { ${namedPart} } from "${importFilePath}";`);
      exports.push(`export { ${namedPart} } from "${importFilePath}";`);
    }
  });

  // Write all import and export statements for event types
  c.push(...imports, ...exports);

  c.push(`export namespace Components {`);
  c.push(...modules.map((m) => `${m.component}`));
  c.push(`}`);

  c.push(...componentEventDetailTypes.map((m) => `${m.component}`));

  c.push(`declare global {`);

  c.push(...modules.map((m) => m.element));

  c.push(`    interface HTMLElementTagNameMap {`);
  c.push(...modules.map((m) => `        "${m.tagName}": ${m.htmlElementName};`));
  c.push(`    }`);

  c.push(`}`);

  c.push(`declare namespace LocalJSX {`);

  // Add OneOf helper type for required prop unions.
  //
  // This only distinguishes the bare key from `attr:` - `prop:` is intentionally left out of the
  // union. Including it would make this a 3-way (rather than 2-way) exclusive union, and since
  // required-prop enforcement combines one of these unions per required prop via intersection,
  // TypeScript must distribute across all of them, which grows as (branch count)^(required prop
  // count). At 3 branches this hits `TS2590` ("union type too complex") around 10-11 required
  // props; capping at 2 branches roughly doubles that ceiling. `prop:` remains valid on required
  // props via `baseOptional` below - it just can't single-handedly satisfy the required-prop check.
  const hasAnyRequiredProps = modules.some(
    (m) =>
      m.requiredProps &&
      m.requiredProps.length > 0 &&
      m.requiredProps.length <= MAX_ONE_OF_REQUIRED_PROPS,
  );
  if (hasAnyRequiredProps) {
    c.push(
      `    type OneOf<K extends string, PropT, AttrT = PropT> = { [P in K]: PropT } & { [P in \`attr:\${K}\`]?: never } | { [P in \`attr:\${K}\`]: AttrT } & { [P in K]?: never };`,
    );
    c.push(``);
  }

  c.push(
    ...modules.map((m) => {
      const docs = components.find((cmp) => cmp.tagName === m.tagName).docs;
      return addDocBlock(m.jsx, docs, 4);
    }),
  );

  const attributeInterfaces = modules
    .filter((m) => m.explicitAttributes)
    .map((m) => m.explicitAttributes);
  if (attributeInterfaces.length > 0) {
    c.push(``);
    c.push(...attributeInterfaces);
    c.push(``);
  }

  c.push(`    interface IntrinsicElements {`);
  c.push(
    ...modules.map((m) => {
      if (m.explicitAttributes) {
        // Base optional props (props without attributes or optional props with attributes)
        const baseOptional = `Omit<${m.tagNameAsPascal}, keyof ${m.tagNameAsPascal}Attributes> & { [K in keyof ${m.tagNameAsPascal} & keyof ${m.tagNameAsPascal}Attributes]?: ${m.tagNameAsPascal}[K] } & { [K in keyof ${m.tagNameAsPascal} & keyof ${m.tagNameAsPascal}Attributes as \`attr:\${K}\`]?: ${m.tagNameAsPascal}Attributes[K] } & { [K in keyof ${m.tagNameAsPascal} & keyof ${m.tagNameAsPascal}Attributes as \`prop:\${K}\`]?: ${m.tagNameAsPascal}[K] }`;

        if (
          m.requiredProps &&
          m.requiredProps.length > 0 &&
          m.requiredProps.length <= MAX_ONE_OF_REQUIRED_PROPS
        ) {
          // Generate OneOf unions for each required prop
          const requiredUnions = m.requiredProps
            .map((prop) => {
              // Get both the property type and attribute type
              return `OneOf<"${prop.name}", ${m.tagNameAsPascal}["${prop.name}"], ${m.tagNameAsPascal}Attributes["${prop.name}"]>`;
            })
            .join(' & ');

          return `        "${m.tagName}": ${baseOptional} & ${requiredUnions};`;
        } else {
          return `        "${m.tagName}": ${baseOptional};`;
        }
      } else {
        return `        "${m.tagName}": ${m.tagNameAsPascal};`;
      }
    }),
  );
  c.push(`    }`);

  c.push(`}`);

  c.push(`export { LocalJSX as JSX };`);

  c.push(`declare module "@stencil/core" {`);
  c.push(`    export namespace JSX {`);
  c.push(`        interface IntrinsicElements {`);
  c.push(
    ...modules.map((m) => {
      const docs = components.find((cmp) => cmp.tagName === m.tagName).docs;

      return addDocBlock(
        `            "${m.tagName}": LocalJSX.IntrinsicElements["${m.tagName}"] & JSXBase.HTMLAttributes<${m.htmlElementName}>;`,
        docs,
        12,
      );
    }),
  );
  c.push(`        }`);
  c.push(`    }`);
  c.push(`}`);

  // TODO: remove once tsdown gains deps.dts.alwaysBundle to inline @preact/signals-core types.
  // checker.typeToString() and signatureToString() emit inline import("@preact/signals-core")
  // paths for types whose canonical declaration lives in that package. Rewrite them here in a
  // single pass rather than intercepting each individual typeToString() call.
  const out = c.join(`\n`) + `\n`;
  return out.includes('@preact/signals-core')
    ? out.replaceAll('import("@preact/signals-core")', 'import("@stencil/core/signals")')
    : out;
};
