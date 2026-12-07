/**
 * The project-wide component scan behind the docs/CEM and the virtual global-stylesheet imports.
 *
 * The registries are module-level on purpose: `getStencilCEM()` is public API called from outside
 * any plugin instance (e.g. a Storybook preset running in Node.js).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, normalize } from 'node:path';
import {
  cmpMetaToDocsComponent,
  generateManifest,
  parseCssOnlyComponents,
  transpile,
} from '@stencil/core/compiler';
import type {
  ComponentCompilerMeta,
  ComponentGlobalStyle,
  CustomElementsManifest,
  JsonDocsComponent,
} from '@stencil/core/compiler';

import { collectStyleDocsForComponent } from './css.js';
import { resolveImportedTypes } from './resolve-types.js';
import type { StencilCssOptions } from './options.js';

export const docsRegistry = new Map<string, JsonDocsComponent>();

// The project-wide data `@import "stencil-component-globals"`/`"stencil-css-components"` need,
// populated by the same scanDocs() walk. Tag names for `@import "stencil-hydrate"` come from
// docsRegistry.
export const componentGlobalStyles: ComponentGlobalStyle[] = [];
export const cssOnlyComponentFiles = new Set<string>();
// the tags each file in cssOnlyComponentFiles registered, so they can be dropped when it changes
const cssOnlyTagsByFile = new Map<string, string[]>();

// Compiler metadata per tag - what `components.d.ts` is generated from (see `component-types.ts`).
// JS-backed and CSS-only components are kept apart because core orders them that way.
export const componentMetaRegistry = new Map<string, ComponentCompilerMeta>();
export const cssOnlyMetaRegistry = new Map<string, ComponentCompilerMeta>();
// the tags each `.tsx`/`.ts` file defined, so they can be dropped when it changes
const tagsBySourceFile = new Map<string, string[]>();

/**
 * A snapshot of the whole docs registry's content, used to detect whether a CSS-only
 * component's docs changed after a re-scan. A `.css` file's tag(s) aren't known until after parsing
 *  - and it may define more than one; compares the whole registry rather than one entry.
 * Cheap in practice: only runs on file save
 *
 * @returns a string that changes whenever any registry entry's content does
 */
export const getRegistrySnapshot = (): string =>
  JSON.stringify([...docsRegistry.entries()].sort(([a], [b]) => a.localeCompare(b)));

/**
 * Returns the current CEM. Only populated when `docs: true` is set.
 * @returns the current CEM, or an empty CEM if `docs: true` was not set.
 */
export function getStencilCEM(): CustomElementsManifest {
  return generateManifest({ components: [...docsRegistry.values()] });
}

// cheap pre-filter before transpiling a file that might define a component
const COMPONENT_DECORATOR_RE = /(@Component|@Prop|@State|@Event|@Method|@Watch|@Listen)\s*[(\s]/;

const isTsSourceFile = (abs: string): boolean =>
  (abs.endsWith('.tsx') || abs.endsWith('.ts')) && !abs.endsWith('.d.ts');

const isCssFile = (abs: string): boolean => abs.endsWith('.css');

/**
 * Recursively collect file paths matching `matches` under `dir`, pruning
 * `node_modules` and hidden directories (`.git`, `.vite`, etc.) as it goes.
 *
 * `readdirSync(dir, { recursive: true })` can't prune during traversal - it
 * walks everything first and only lets the caller filter the flat result
 * afterward, which is disastrous under a symlink-heavy `node_modules` (e.g.
 * pnpm's `.pnpm` store, which flattens every dependency in the workspace) -
 * it can take minutes just to list, blocking `buildStart` the whole time.
 *
 * @param dir the directory to walk
 * @param matches predicate applied to each file's absolute path
 * @param out accumulator array of absolute file paths, mutated in place
 */
export function collectFiles(dir: string, matches: (abs: string) => boolean, out: string[]): void {
  let entries: import('node:fs').Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(abs, matches, out);
    } else if (entry.isFile() && matches(abs)) {
      out.push(abs);
    }
  }
}

/**
 * Parse a single `.css` file for CSS-only components (pure-CSS custom-element definitions
 * marked with a `@component` JSDoc tag - see `@stencil/core/compiler`'s `parseCssOnlyComponents`)
 * and register each one in the docs registry with `cssOnly: true` - replacing whatever the file
 * registered before, so a component whose definition was removed (or whose file was deleted)
 * stops being emitted.
 * @param file absolute path to the `.css` file
 */
export async function scanCssOnlyDocsFile(file: string): Promise<void> {
  // native separators, so the same file is one registry entry whichever form a watcher reports it in
  const abs = normalize(file);
  let code = '';
  try {
    code = readFileSync(abs, 'utf-8');
  } catch {
    // deleted/unreadable - defines nothing now
  }
  // Cheap guard, same one parseCssOnlyComponents applies internally - skip the
  // postcss parse cost for the vast majority of .css files that aren't components.
  const { components } = code.includes('@component')
    ? await parseCssOnlyComponents(abs, code)
    : { components: [] };

  for (const tag of cssOnlyTagsByFile.get(abs) ?? []) {
    docsRegistry.delete(tag);
    cssOnlyMetaRegistry.delete(tag);
  }
  if (components.length > 0) {
    cssOnlyComponentFiles.add(abs);
    cssOnlyTagsByFile.set(
      abs,
      components.map((c) => c.tagName),
    );
  } else {
    cssOnlyComponentFiles.delete(abs);
    cssOnlyTagsByFile.delete(abs);
  }
  for (const item of components) {
    // No resolveImportedTypes call here - a CSS-only component's props are always literal
    // unions/primitives with empty `references`, never an imported TS type to resolve.
    docsRegistry.set(item.tagName, { ...cmpMetaToDocsComponent(item, abs), cssOnly: true });
    cssOnlyMetaRegistry.set(item.tagName, item);
  }
}

/**
 * @param file a stylesheet path, in either separator form
 * @returns whether it currently defines CSS-only components
 */
export const isCssOnlyComponentFile = (file: string): boolean =>
  cssOnlyComponentFiles.has(normalize(file));

/**
 * Re-scan a changed stylesheet that defines (or used to define) CSS-only components - that changes
 * which ones exist, not just their CSS.
 * @param file the changed file
 */
export async function rescanIfCssOnlyComponent(file: string): Promise<void> {
  if (!isCssFile(file)) return;
  // Vite reports `/`-separated paths even on Windows, where the registry holds native ones
  const abs = normalize(file);
  let code = '';
  try {
    code = readFileSync(abs, 'utf-8');
  } catch {
    // deleted/unreadable - a registered file still needs re-scanning, to drop what it defined
  }
  if (code.includes('@component') || cssOnlyComponentFiles.has(abs)) {
    await scanCssOnlyDocsFile(abs);
  }
}

/**
 * Scan a changed directory for `.css` files not yet known as CSS-only components - a watcher
 * may report a file added to a watched directory as the directory itself.
 * @param dir the changed path - ignored unless it's a directory
 */
export async function rescanNewCssOnlyComponents(dir: string): Promise<void> {
  try {
    if (!statSync(dir).isDirectory()) return;
  } catch {
    return;
  }
  const cssFiles: string[] = [];
  collectFiles(dir, isCssFile, cssFiles);
  await Promise.all(cssFiles.filter((f) => !cssOnlyComponentFiles.has(f)).map(scanCssOnlyDocsFile));
}

/**
 * Re-derives one component's docs from its `.tsx` / `.ts` source and merges the result into the
 * docs registry.
 *
 * @param tag the custom-element tag name to refresh
 * @param filePath absolute path to the component's `.tsx`/`.ts` source
 * @param cssOptions the `css` options, for compiling Sass / Less stylesheets
 * @returns `true` if the registry entry's content actually changed
 */
export async function refreshComponentDocs(
  tag: string,
  filePath: string,
  cssOptions?: StencilCssOptions,
): Promise<boolean> {
  const prevSnapshot = JSON.stringify(docsRegistry.get(tag));
  try {
    const code = readFileSync(filePath, 'utf-8');
    const result = await transpile(code, { file: filePath, componentExport: 'customelement' });

    for (const item of result.data ?? []) {
      if (!item.tagName) continue;
      await collectStyleDocsForComponent(item, filePath, cssOptions);
      const component = cmpMetaToDocsComponent(item, filePath);
      resolveImportedTypes(component, filePath);
      docsRegistry.set(item.tagName, component);
    }
  } catch {
    return false; // stale docs are acceptable on transpile error
  }
  return JSON.stringify(docsRegistry.get(tag)) !== prevSnapshot;
}

/**
 * Transpile a component source file and return its components' compiler metadata, ready for
 * `componentMetaRegistry` and core's `generateComponentTypesFile()`.
 *
 * `transpile()` returns the *public* metadata, which drops `sourceFilePath` (it is also what gets
 * baked into the `COMPILER_META` static). The types generator needs it, though: it is the import
 * path for any type the component declares in its own file (`location: 'local'`), and without it
 * generation throws so put back the path the compiler itself used.
 * @param code the file's source
 * @param abs absolute path to the file
 * @returns the compiler metadata for each component the file defines
 */
async function transpileComponentMeta(code: string, abs: string): Promise<ComponentCompilerMeta[]> {
  const result = await transpile(code, { file: abs, componentExport: 'customelement' });
  const sourceFilePath = result.inputFilePath ?? abs;
  return ((result.data ?? []) as ComponentCompilerMeta[]).map((item) => ({
    ...item,
    sourceFilePath,
  }));
}

/**
 * Re-derive a changed (or added, or deleted) `.tsx`/`.ts` file's compiler metadata - replacing
 * whatever it defined before, so a removed or renamed component stops being typed.
 * @param file absolute path to the source file
 * @returns whether the file defines, or used to define, any component
 */
export async function refreshComponentMeta(file: string): Promise<boolean> {
  const abs = normalize(file);
  let code = '';
  try {
    code = readFileSync(abs, 'utf-8');
  } catch {
    // deleted - defines nothing now
  }
  const previous = tagsBySourceFile.get(abs) ?? [];
  let items: ComponentCompilerMeta[] = [];
  if (COMPONENT_DECORATOR_RE.test(code)) {
    try {
      items = (await transpileComponentMeta(code, abs)).filter((item) => item.tagName);
    } catch {
      return previous.length > 0; // stale types are acceptable on transpile error
    }
  }
  for (const tag of previous) componentMetaRegistry.delete(tag);
  for (const item of items) componentMetaRegistry.set(item.tagName, item);
  if (items.length > 0)
    tagsBySourceFile.set(
      abs,
      items.map((item) => item.tagName),
    );
  else tagsBySourceFile.delete(abs);
  return previous.length > 0 || items.length > 0;
}

/**
 * Scan the project for component source files (`.tsx`/`.ts`) and CSS-only components
 * (`.css`), pre-populating the docs registry, `componentGlobalStyles`, and
 * `cssOnlyComponentFiles` - the project-wide data the virtual global-stylesheet imports need
 * (see `global-css.ts`), gathered eagerly so it doesn't depend on module-graph visitation order.
 * @param filter A function to filter which `.tsx`/`.ts` files should be included - not applied
 * to `.css` files, since the default `include` (`/\.tsx?$/`) would otherwise exclude all of them.
 * @param collectStyleDocs Whether to also collect CSS custom-property docs for each component's
 * stylesheet(s) - the extra parse cost only pays off when `options.docs` is set.
 * @param cssOptions The `css` options, for compiling Sass / Less stylesheets.
 * @returns A promise that resolves when the scan is complete.
 */
export async function scanDocs(
  filter: (id: string) => boolean,
  collectStyleDocs: boolean,
  cssOptions?: StencilCssOptions,
): Promise<void> {
  // module-level, so a later plugin instance in the same process (e.g. Vite restarting its dev
  // server after a config change) must start over rather than append
  componentGlobalStyles.length = 0;
  for (const tags of cssOnlyTagsByFile.values()) for (const tag of tags) docsRegistry.delete(tag);
  cssOnlyTagsByFile.clear();
  cssOnlyComponentFiles.clear();
  componentMetaRegistry.clear();
  cssOnlyMetaRegistry.clear();
  tagsBySourceFile.clear();
  const cwd = process.cwd();
  const allFiles: string[] = [];
  collectFiles(cwd, (abs) => isTsSourceFile(abs) || isCssFile(abs), allFiles);

  const tsxFiles = allFiles.filter((abs) => isTsSourceFile(abs) && filter(abs));
  const cssFiles = allFiles.filter(isCssFile);

  await Promise.all([
    ...tsxFiles.map(async (abs) => {
      let code: string;
      try {
        code = readFileSync(abs, 'utf-8');
      } catch {
        return;
      }
      if (!COMPONENT_DECORATOR_RE.test(code)) return;
      for (const item of await transpileComponentMeta(code, abs)) {
        if (!item.tagName) continue;
        if (collectStyleDocs) await collectStyleDocsForComponent(item, abs, cssOptions);
        const component = cmpMetaToDocsComponent(item, abs);
        resolveImportedTypes(component, abs);
        docsRegistry.set(item.tagName, component);
        componentMetaRegistry.set(item.tagName, item);
        tagsBySourceFile.set(normalize(abs), [
          ...(tagsBySourceFile.get(normalize(abs)) ?? []),
          item.tagName,
        ]);
        if (item.globalStyles?.length) componentGlobalStyles.push(...item.globalStyles);
      }
    }),
    ...cssFiles.map(scanCssOnlyDocsFile),
  ]);
}
