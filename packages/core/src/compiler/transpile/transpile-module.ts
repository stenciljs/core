import ts from 'typescript';
import type * as d from '@stencil/core';

import { createNodeLogger } from '../../sys/node';
import { isNumber, isString, loadTypeScriptDiagnostics, normalizePath } from '../../utils';
import { BuildContext } from '../build/build-ctx';
import { CompilerContext } from '../build/compiler-ctx';
import { STENCIL_APP_DATA_ID } from '../bundle/entry-alias-ids';
import { performAutomaticKeyInsertion } from '../transformers/automatic-key-insertion';
import { lazyComponentTransform } from '../transformers/component-lazy/transform-lazy-component';
import { nativeComponentTransform } from '../transformers/component-native/tranform-to-native-component';
import { resetDeprecatedApiWarning } from '../transformers/decorators-to-static/component-decorator';
import { convertDecoratorsToStatic } from '../transformers/decorators-to-static/convert-decorators';
import {
  rewriteAliasedDTSImportPaths,
  rewriteAliasedSourceFileImportPaths,
} from '../transformers/rewrite-aliased-paths';
import { convertStaticToMeta } from '../transformers/static-to-meta/visitor';
import { updateStencilCoreImports } from '../transformers/update-stencil-core-import';

/**
 * Stand-alone compiling of a single string
 *
 * @param config the Stencil configuration to use in the compilation process
 * @param input the string to compile
 * @param transformOpts a configuration object for how the string is compiled
 * @returns the results of compiling the provided input string
 */
export const transpileModule = (
  config: d.ValidatedConfig,
  input: string,
  transformOpts: d.TransformOptions,
): d.TranspileModuleResults => {
  if (!config.logger) {
    config = {
      ...config,
      logger: createNodeLogger(),
    };
  }
  // each transpile is its own build
  resetDeprecatedApiWarning();
  const compilerCtx = new CompilerContext();
  const buildCtx = new BuildContext(config, compilerCtx);
  const tsCompilerOptions: ts.CompilerOptions = {
    ...config.tsCompilerOptions,
  };

  let sourceFilePath = transformOpts.file;
  if (isString(sourceFilePath)) {
    sourceFilePath = normalizePath(sourceFilePath);
  } else {
    sourceFilePath = tsCompilerOptions.jsx ? `module.tsx` : `module.ts`;
  }

  const results: d.TranspileModuleResults = {
    sourceFilePath: sourceFilePath,
    code: null,
    map: null,
    diagnostics: [],
    moduleFile: null,
  };

  if (transformOpts.module === 'cjs') {
    tsCompilerOptions.module = ts.ModuleKind.CommonJS;
  } else {
    tsCompilerOptions.module = ts.ModuleKind.ESNext;
  }

  tsCompilerOptions.target = getScriptTargetKind(transformOpts);

  if (
    (sourceFilePath.endsWith('.tsx') || sourceFilePath.endsWith('.jsx')) &&
    tsCompilerOptions.jsx == null
  ) {
    // ensure we're setup for JSX in typescript
    tsCompilerOptions.jsx = ts.JsxEmit.React;
  }

  // Only set jsxFactory and jsxFragmentFactory for classic React mode
  // For ReactJSX and ReactJSXDev modes (automatic runtime), these should not be set
  const isAutomaticRuntime =
    tsCompilerOptions.jsx === ts.JsxEmit.ReactJSX ||
    tsCompilerOptions.jsx === ts.JsxEmit.ReactJSXDev;

  if (
    tsCompilerOptions.jsx != null &&
    !isAutomaticRuntime &&
    !isString(tsCompilerOptions.jsxFactory)
  ) {
    tsCompilerOptions.jsxFactory = 'h';
  }

  if (
    tsCompilerOptions.jsx != null &&
    !isAutomaticRuntime &&
    !isString(tsCompilerOptions.jsxFragmentFactory)
  ) {
    tsCompilerOptions.jsxFragmentFactory = 'Fragment';
  }

  const sourceFile = ts.createSourceFile(sourceFilePath, input, tsCompilerOptions.target);

  // `resolveVar()` reads its value off the type checker, so with a `resolveImport` callback let
  // the program follow imports through it - `resolveVar(EVENTS.FOO)` with `EVENTS` imported from
  // another module then sees the same declarations a full `stencil build` would. Only files that
  // use `resolveVar(` pay for this; everything else stays single-file (`noResolve`) as before.
  const importedSources = new Map<string, ts.SourceFile>();
  const resolveImport = input.includes('resolveVar(') ? transformOpts.resolveImport : undefined;
  const resolveViaCallback = (specifier: string, containingFile: string) => {
    let resolved: ReturnType<NonNullable<typeof resolveImport>> = null;
    try {
      resolved = resolveImport!(specifier, containingFile, { kind: 'type-info' });
    } catch {
      // treat a throwing resolver the same as an unresolved import
    }
    if (!resolved) return undefined;
    const extension = getResolvedExtension(resolved.path);
    if (!extension) return undefined;
    const resolvedFileName = normalizePath(resolved.path.split('?')[0]);
    if (
      resolvedFileName !== normalizePath(sourceFilePath) &&
      !importedSources.has(resolvedFileName)
    ) {
      importedSources.set(
        resolvedFileName,
        ts.createSourceFile(resolvedFileName, resolved.code, tsCompilerOptions.target!, true),
      );
    }
    return { resolvedFileName, extension, isExternalLibraryImport: false };
  };
  if (resolveImport) {
    tsCompilerOptions.noResolve = false;
  }

  // Create a compilerHost object to allow the compiler to read and write files
  const compilerHost: ts.CompilerHost = {
    getSourceFile: (fileName) =>
      normalizePath(fileName) === normalizePath(sourceFilePath)
        ? sourceFile
        : importedSources.get(normalizePath(fileName)),
    writeFile: (name, text) => {
      if (name.endsWith('.js.map') || name.endsWith('.mjs.map')) {
        results.map = text;
      } else if (name.endsWith('.js') || name.endsWith('.mjs')) {
        // if the source file is an ES module w/ `.mjs` extension then
        // TypeScript will output a `.mjs` file
        results.code = text;
      }
    },
    getDefaultLibFileName: () => `lib.d.ts`,
    useCaseSensitiveFileNames: () => false,
    getCanonicalFileName: (fileName) => fileName,
    getCurrentDirectory: () =>
      transformOpts.currentDirectory || (typeof process !== 'undefined' ? process.cwd() : '/'),
    getNewLine: () => (ts.sys && ts.sys.newLine) || '\n',
    fileExists: (fileName) =>
      normalizePath(fileName) === normalizePath(sourceFilePath) ||
      importedSources.has(normalizePath(fileName)),
    readFile: () => '',
    directoryExists: () => true,
    getDirectories: () => [],
    // Without a callback nothing can resolve (the host has only this file), so skip TypeScript's
    // resolver: with `directoryExists: () => true` it probes every ancestor's `node_modules`.
    resolveModuleNameLiterals: (moduleLiterals, containingFile) =>
      moduleLiterals.map((literal) => ({
        resolvedModule: resolveImport
          ? resolveViaCallback(literal.text, containingFile)
          : undefined,
      })),
  };

  const program = ts.createProgram([sourceFilePath], tsCompilerOptions, compilerHost);
  const typeChecker = program.getTypeChecker();

  const transformers = {
    before: [
      convertDecoratorsToStatic(config, buildCtx.diagnostics, typeChecker, program),
      performAutomaticKeyInsertion,
      updateStencilCoreImports(transformOpts.coreImportPath),
    ],
    after: [convertStaticToMeta(config, compilerCtx, buildCtx, typeChecker, null, transformOpts)],
    afterDeclarations: [] as (
      | ts.CustomTransformerFactory
      | ts.TransformerFactory<ts.SourceFile | ts.Bundle>
    )[],
  } satisfies ts.CustomTransformers;

  if (config.transformAliasedImportPaths) {
    transformers.before.push(rewriteAliasedSourceFileImportPaths);
    // TypeScript handles the generation of JS and `.d.ts` files through
    // different pipelines. One (possibly surprising) consequence of this is
    // that if you modify a source file using a transforming it will not
    // automatically result in changes to the corresponding `.d.ts` file.
    // Instead, if you want to, for instance, rewrite some import specifiers in
    // both the source file _and_ its typedef you'll need to run a transformer
    // for both of them.
    //
    // See here: https://github.com/itsdouges/typescript-transformer-handbook#transforms
    // and here: https://github.com/microsoft/TypeScript/pull/23946
    //
    // This quirk is not terribly well documented unfortunately.
    transformers.afterDeclarations.push(rewriteAliasedDTSImportPaths);
  }

  if (
    transformOpts.componentExport === 'customelement' ||
    transformOpts.componentExport === 'module'
  ) {
    transformers.after.push(nativeComponentTransform(compilerCtx, transformOpts, buildCtx));
  } else {
    transformers.after.push(lazyComponentTransform(compilerCtx, transformOpts, buildCtx));
  }

  // Only ever emit the file being transpiled - imported sources are there for type info only.
  program.emit(sourceFile, undefined, undefined, false, transformers);

  if (transformOpts.buildOverrides && results.code) {
    const mutations = Object.entries(transformOpts.buildOverrides)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `__stencilBUILD.${k}=${v};`)
      .join('');
    if (mutations) {
      results.code =
        `import{BUILD as __stencilBUILD}from"${STENCIL_APP_DATA_ID}";\n${mutations}\n` +
        results.code;
    }
  }

  const tsDiagnostics = [...program.getSyntacticDiagnostics(sourceFile)] as ts.Diagnostic[];

  if (config.validateTypes) {
    tsDiagnostics.push(...program.getOptionsDiagnostics());
  }

  buildCtx.diagnostics.push(...loadTypeScriptDiagnostics(tsDiagnostics));

  results.diagnostics.push(...buildCtx.diagnostics);

  results.moduleFile = compilerCtx.moduleMap.get(results.sourceFilePath)!;

  return results;
};

/**
 * Maps a `resolveImport` result path to the TypeScript extension the program should parse it
 * as. Only TypeScript sources are taken - `noLib`/no `allowJs` means anything else would be
 * dropped by the program anyway, so it stays unresolved exactly as it did before.
 *
 * @param path the resolved path returned by the `resolveImport` callback
 * @returns the matching `ts.Extension`, or `undefined` if the file can't add type info
 */
const getResolvedExtension = (path: string): ts.Extension | undefined => {
  const bare = path.split('?')[0];
  if (bare.endsWith('.d.ts')) return ts.Extension.Dts;
  if (bare.endsWith('.d.mts')) return ts.Extension.Dmts;
  if (bare.endsWith('.d.cts')) return ts.Extension.Dcts;
  if (bare.endsWith('.tsx')) return ts.Extension.Tsx;
  if (bare.endsWith('.mts')) return ts.Extension.Mts;
  if (bare.endsWith('.cts')) return ts.Extension.Cts;
  if (bare.endsWith('.ts')) return ts.Extension.Ts;
  return undefined;
};

const getScriptTargetKind = (transformOpts: d.TransformOptions) => {
  const target = transformOpts.target && transformOpts.target.toUpperCase();
  if (isNumber((ts.ScriptTarget as any)[target as string])) {
    return (ts.ScriptTarget as any)[target as string];
  }
  // ESNext and Latest are the same
  return ts.ScriptTarget.Latest;
};
