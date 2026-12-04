/**
 * CSS pipeline for Stencil component stylesheets.
 *
 * When the Stencil compiler emits a style import such as
 * `./foo.css?tag=my-cmp&encapsulation=shadow`, `resolveStencilCss` rewrites it
 * to a `\0stencil-css:` virtual module ID. The bundler then calls `load`, which
 * reads the real file and runs it through any installed preprocessors in order:
 * Sass/Less → PostCSS → lightningcss → scoped-selector rewrite (for scoped
 * encapsulation). The result is returned as `export default () => "…css…"` so
 * the bundler treats it as a normal JS module dependency.
 *
 * Each preprocessor step is silently skipped if the relevant peer dep is absent.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getScopeId, scopeCss, transpileSync } from '@stencil/core/compiler';
import { isPackageExists } from 'local-pkg';
import type { ComponentCompilerMeta } from '@stencil/core/compiler';

import { runCssPlugins, type CssPluginsConfig } from './css-plugins.js';

// Matches Stencil's emitted style imports: `./foo.css?tag=my-cmp&…`
const STENCIL_CSS_RE = /\.(?:css|scss|sass|less|styl)\?[^/]*\btag=/;
const STENCIL_CSS_PREFIX = '\0stencil-css:';

// Evaluated once at startup — avoids repeated filesystem probes per CSS file.
const PKG = {
  sass: isPackageExists('sass'),
  less: isPackageExists('less'),
  postcss: isPackageExists('postcss') && isPackageExists('postcss-load-config'),
  lightningcss: isPackageExists('lightningcss'),
};

/**
 * Rewrites a Stencil CSS import to a `\0stencil-css:` virtual module ID.
 * The file extension is stored dotless as `__ext` so Vite's `CSS_LANGS_RE`
 * never matches the virtual ID and tries to own the module itself.
 * @param specifier - the raw import specifier from the component source
 * @param importer - absolute path of the importing file
 * @returns virtual module ID, or `null` for non-Stencil CSS imports
 */
export function resolveStencilCss(specifier: string, importer: string): string | null {
  if (!STENCIL_CSS_RE.test(specifier)) return null;
  const [base, query] = specifier.split('?');
  const absBase = resolve(dirname(importer), base);
  const ext = extname(absBase);
  const stem = absBase.slice(0, absBase.length - ext.length);
  return `${STENCIL_CSS_PREFIX}${stem}?${query}&__ext=${encodeURIComponent(ext.slice(1))}`;
}

export function isStencilCss(id: string): boolean {
  return id.startsWith(STENCIL_CSS_PREFIX);
}

/**
 * Extracts the real CSS file path from a `\0stencil-css:` virtual module ID.
 * @param id - virtual module ID produced by `resolveStencilCss`
 * @returns absolute file path, or `null` if not a Stencil CSS virtual module
 */
export function getRealCssPath(id: string): string | null {
  if (!id.startsWith(STENCIL_CSS_PREFIX)) return null;
  const withoutPrefix = id.slice(STENCIL_CSS_PREFIX.length);
  const qIdx = withoutPrefix.indexOf('?');
  const stem = qIdx === -1 ? withoutPrefix : withoutPrefix.slice(0, qIdx);
  const query = qIdx === -1 ? '' : withoutPrefix.slice(qIdx + 1);
  const ext = decodeURIComponent(new URLSearchParams(query).get('__ext') ?? 'css');
  return `${stem}.${ext}`;
}

async function compileSass(
  source: string,
  filePath: string,
  indented: boolean,
): Promise<{ css: string; deps: string[] }> {
  const sass = await import('sass');
  const mainUrl = `file://${filePath}`;
  const result = sass.compileString(source, {
    url: new URL(mainUrl),
    syntax: indented ? 'indented' : 'scss',
  });
  const deps = result.loadedUrls
    .filter((u) => u.protocol === 'file:' && u.href !== mainUrl)
    .map((u) => fileURLToPath(u));
  return { css: result.css, deps };
}

async function compileLess(
  source: string,
  filePath: string,
): Promise<{ css: string; deps: string[] }> {
  const less = await import('less');
  const result = await less.default.render(source, {
    filename: filePath,
    paths: [dirname(filePath)],
  });
  return { css: result.css, deps: result.imports ?? [] };
}

// Cache PostCSS config per directory to avoid repeated filesystem lookups.
const postcssConfigCache = new Map<
  string,
  { plugins: unknown[]; options: Record<string, unknown> } | null
>();

async function runPostCss(css: string, filePath: string): Promise<string> {
  const dir = dirname(filePath);
  let config = postcssConfigCache.get(dir);

  if (config === undefined) {
    try {
      const { default: loadConfig } = await import('postcss-load-config');
      const loaded = await loadConfig({}, dir);
      config = {
        plugins: loaded.plugins as unknown[],
        options: loaded.options as Record<string, unknown>,
      };
    } catch {
      config = null;
    }
    postcssConfigCache.set(dir, config);
  }

  if (!config?.plugins.length) return css;

  const { default: postcss } = await import('postcss');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = await postcss(config.plugins as any[]).process(css, {
    ...config.options,
    from: filePath,
  });
  return result.css;
}

async function runLightningCss(css: string, filePath: string, minify: boolean): Promise<string> {
  const { transform } = await import('lightningcss');
  try {
    const result = transform({
      filename: filePath,
      code: Buffer.from(css),
      minify,
    });
    return result.code.toString();
  } catch (e) {
    // lightningcss errors (e.g. "Invalid state") don't say where - add the file and position
    const err = e as Error & { loc?: { line: number; column: number } };
    const at = err.loc ? `:${err.loc.line}:${err.loc.column}` : '';
    throw new Error(`${filePath}${at}: ${err.message}`, { cause: e });
  }
}

/**
 * Runs a `.css`/`.scss`/`.sass`/`.less` file through Stencil's preprocessor chain:
 * 1. Preprocessor: Sass/SCSS (`sass`) or Less (`less`) if installed
 * 2. PostCSS with `postcss.config.*` if `postcss` + `postcss-load-config` are installed
 * 3. lightningcss if installed — syntax lowering, vendor prefixes, minification in prod
 * Each step is skipped silently if the relevant peer dep is not installed.
 *
 * With `cssPlugins` (the stencil config's CSS plugins - see `css-plugins.ts`), those run first,
 * as in `stencil build`. Step 1 is then skipped for any file a plugin already compiled.
 *
 * Shared by `loadStencilCss` (per-component `?tag=` styles) and `global-css.ts`
 * (including the files that feed `@import "stencil-component-globals"`/`"stencil-css-components"`)
 *
 * @param filePath - absolute path to the source file, with its real extension
 * @param isDev - `true` in dev mode (disables minification)
 * @param cssPlugins - the stencil config's CSS plugins to run first
 * @returns the processed CSS and any extra files it depends on (e.g. Sass `@use`/`@import`), or
 * `null` if the file doesn't exist
 */
export async function processCssFile(
  filePath: string,
  isDev: boolean,
  cssPlugins?: CssPluginsConfig | null,
): Promise<{ css: string; deps: string[] } | null> {
  if (!existsSync(filePath)) return null;

  let ext = extname(filePath).slice(1);
  let css = readFileSync(filePath, 'utf-8');
  let deps: string[] = [];

  const plugged = cssPlugins?.plugins.length
    ? await runCssPlugins(cssPlugins, css, filePath)
    : null;
  if (plugged) {
    css = plugged.css;
    deps = plugged.deps;
    ext = extname(plugged.id).slice(1);
  }

  if (PKG.sass && (ext === 'scss' || ext === 'sass')) {
    const r = await compileSass(css, filePath, ext === 'sass');
    css = r.css;
    deps = r.deps;
  } else if (PKG.less && ext === 'less') {
    const r = await compileLess(css, filePath);
    css = r.css;
    deps = r.deps;
  }

  if (PKG.postcss) css = await runPostCss(css, filePath);
  if (PKG.lightningcss) css = await runLightningCss(css, filePath, !isDev);

  return { css, deps };
}

/**
 * Loads a Stencil CSS virtual module.
 *
 * Runs the file through {@link processCssFile}, then applies the scoped-selector rewrite for
 * `encapsulation: 'scoped'`. Returns `export default "css string"` so bundlers treat the import
 * as a JS module.
 * @param id - virtual module id produced by `resolveStencilCss`
 * @param isDev - `true` in dev mode (disables minification)
 * @param cssPlugins - the stencil config's CSS plugins (see {@link processCssFile})
 * @returns ESM string export of the processed CSS, or `null` if not a Stencil CSS virtual module
 */
export async function loadStencilCss(
  id: string,
  isDev = true,
  cssPlugins?: CssPluginsConfig | null,
): Promise<{ code: string; deps: string[] } | null> {
  if (!id.startsWith(STENCIL_CSS_PREFIX)) return null;

  const withoutPrefix = id.slice(STENCIL_CSS_PREFIX.length);
  const qIdx = withoutPrefix.indexOf('?');
  const stem = qIdx === -1 ? withoutPrefix : withoutPrefix.slice(0, qIdx);
  const query = qIdx === -1 ? '' : withoutPrefix.slice(qIdx + 1);
  const params = new URLSearchParams(query);
  const tag = params.get('tag') ?? '';
  const encapsulation = params.get('encapsulation') ?? 'none';
  const ext = decodeURIComponent(params.get('__ext') ?? 'css');
  const filePath = `${stem}.${ext}`;

  const result = await processCssFile(filePath, isDev, cssPlugins);
  if (!result) return { code: 'export default () => ""', deps: [] };

  let { css } = result;
  if (encapsulation === 'scoped' && tag) {
    css = scopeCss(css, getScopeId(tag), false);
  }

  return { code: `export default () => ${JSON.stringify(css)};`, deps: result.deps };
}

/**
 * Compiles a Sass/Less stylesheet to plain CSS for doc extraction. Unlike {@link processCssFile},
 * this skips PostCSS and lightningcss - to leave JSDoc-style comments alone.
 *
 * @param filePath - absolute path to the source stylesheet
 * @returns plain CSS text, or `null` if the file doesn't exist
 */
async function compileCssForDocs(filePath: string): Promise<string | null> {
  if (!existsSync(filePath)) return null;

  const ext = extname(filePath).slice(1);
  const css = readFileSync(filePath, 'utf-8');

  if (PKG.sass && (ext === 'scss' || ext === 'sass')) {
    return (await compileSass(css, filePath, ext === 'sass')).css;
  }
  if (PKG.less && ext === 'less') {
    return (await compileLess(css, filePath)).css;
  }
  return css;
}

/**
 * Populates `cmp.styleDocs` from `cmp.styles` - the CSS custom-property docs a bundler plugin
 * needs to assemble a custom-elements-manifest entry for a component's stylesheet(s).
 *
 * @param cmp - component metadata from `transpile`/`transpileSync`, mutated in place
 * @param componentPath - absolute path to the component's `.tsx`/`.ts` file, used to build a
 * synthetic `file` for `transpileSync`
 */
export async function collectStyleDocsForComponent(
  cmp: ComponentCompilerMeta,
  componentPath: string,
): Promise<void> {
  const cssBase = componentPath.replace(/\.\w+$/, '.css');

  for (const style of cmp.styles ?? []) {
    const cssTexts: string[] = [];
    if (style.styleStr) cssTexts.push(style.styleStr);
    for (const external of style.externalStyles ?? []) {
      if (!external.absolutePath) continue;
      const css = await compileCssForDocs(external.absolutePath);
      if (css) cssTexts.push(css);
    }

    for (const css of cssTexts) {
      const params = new URLSearchParams({
        tag: cmp.tagName,
        mode: style.modeName,
        encapsulation: cmp.encapsulation ?? 'none',
      });
      const result = transpileSync(css, { file: `${cssBase}?${params}`, docs: true });
      if (result.styleDocs?.length) {
        cmp.styleDocs ??= [];
        cmp.styleDocs.push(...result.styleDocs);
      }
    }
  }
}
