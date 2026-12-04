/**
 * Runs the Stencil CSS plugins (`pluginType: 'css'` - e.g. `@stencil/sass`,
 * `@stencil-community/postcss`) from the project's `stencil.config` the way `stencil build`
 * does, so their options - sass `includePaths`, `injectGlobalPaths`, postcss plugins - apply to
 * component styles here too.
 *
 * The plugins only get the parts of the plugin context they use: `config.rootDir`, `sys`
 * (`normalizePath` / `resolveModuleId`), a pass-through `fs` and `diagnostics`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, resolve } from 'node:path';

/** The shape of a Stencil CSS plugin (`d.Plugin`), as far as running it goes. */
export interface StencilCssPlugin {
  name?: string;
  pluginType?: string;
  // method syntax - plugins type `ctx` as Stencil's `PluginCtx`
  transform?(code: string, id: string, ctx: unknown): unknown;
}

/** What {@link runCssPlugins} needs: the plugins to run, and the root relative paths resolve from. */
export interface CssPluginsConfig {
  plugins: StencilCssPlugin[];
  rootDir: string;
}

interface Diagnostic {
  level?: string;
  messageText?: unknown;
  header?: string;
}

/**
 * @param plugins a stencil config's `plugins`
 * @returns the ones that transform CSS
 */
export const getCssPlugins = (plugins: unknown): StencilCssPlugin[] =>
  Array.isArray(plugins)
    ? plugins.filter(
        (p): p is StencilCssPlugin =>
          !!p &&
          typeof p === 'object' &&
          (p as StencilCssPlugin).pluginType === 'css' &&
          typeof (p as StencilCssPlugin).transform === 'function',
      )
    : [];

const normalizePath = (p: string) => p.replace(/\\/g, '/');

function createPluginCtx(rootDir: string, diagnostics: Diagnostic[]) {
  const req = createRequire(join(rootDir, 'package.json'));
  const readFile = (p: string) => (existsSync(p) ? readFileSync(p, 'utf-8') : undefined);
  const sys = {
    normalizePath,
    // `~pkg/...` imports (@stencil/sass)
    resolveModuleId: async ({ moduleId }: { moduleId: string }) => {
      try {
        return { moduleId, pkgDirPath: dirname(req.resolve(`${moduleId}/package.json`)) };
      } catch {
        return { moduleId, pkgDirPath: null };
      }
    },
  };
  return {
    config: { rootDir, sys },
    sys,
    fs: {
      readFileSync: readFile,
      readFile: async (p: string) => readFile(p),
      // plugins cache their output for later plugins - the result is passed along anyway
      writeFile: async () => ({ changedContent: false, queuedWrite: false, ignored: true }),
    },
    cache: {
      get: async () => null,
      put: async () => false,
      has: async () => false,
      createKey: async () => '',
    },
    diagnostics,
  };
}

const CSS_IMPORT_RE = /@import\s+(?:url\(\s*)?(["'])([^"']+)\1\s*\)?\s*;/g;

/**
 * Inline `@import`s of local `.css` files - plugins inject them (`injectGlobalPaths`), and
 * `stencil build` concatenates them the same way. Anything else (URLs, missing files) is left.
 * @param css the stylesheet
 * @param fromFile the file `css` came from - relative imports resolve from its directory
 * @param deps collects the inlined files
 * @param seen files already inlined on this branch (cycles)
 * @returns the stylesheet with local imports inlined
 */
export function inlineLocalCssImports(
  css: string,
  fromFile: string,
  deps: string[],
  seen = new Set<string>([fromFile]),
): string {
  return css.replace(CSS_IMPORT_RE, (match, _q, spec: string) => {
    if (/^[a-z]+:/i.test(spec) || !spec.endsWith('.css')) return match;
    const abs = isAbsolute(spec) ? spec : resolve(dirname(fromFile), spec);
    if (seen.has(abs) || !existsSync(abs)) return match;
    deps.push(abs);
    return inlineLocalCssImports(readFileSync(abs, 'utf-8'), abs, deps, new Set([...seen, abs]));
  });
}

/**
 * Run `code` through the CSS plugins in order, like core's `runPluginTransforms`: each sees the
 * previous one's output and id (so a `.scss` file compiled by `@stencil/sass` reaches the postcss
 * plugin as `.css`).
 * @param config the plugins and the project root
 * @param code the stylesheet source
 * @param filePath its absolute path
 * @returns the output, its final id and the files it depends on - or `null` if no plugin
 * handled the file
 */
export async function runCssPlugins(
  config: CssPluginsConfig,
  code: string,
  filePath: string,
): Promise<{ css: string; id: string; deps: string[] } | null> {
  const diagnostics: Diagnostic[] = [];
  const ctx = createPluginCtx(config.rootDir, diagnostics);
  let id = filePath;
  let handled = false;
  const deps: string[] = [];

  for (const plugin of config.plugins) {
    const result = (await plugin.transform!(code, id, ctx)) as
      | string
      | { code?: unknown; id?: unknown; dependencies?: unknown }
      | null
      | undefined;
    if (result == null) continue;
    handled = true;
    if (typeof result === 'string') {
      code = result;
      continue;
    }
    if (typeof result.code === 'string') code = result.code;
    if (typeof result.id === 'string') id = result.id;
    if (Array.isArray(result.dependencies)) {
      for (const dep of result.dependencies) {
        if (typeof dep === 'string' && !deps.includes(dep)) deps.push(dep);
      }
    }
  }

  const message = (d: Diagnostic) =>
    [d.header, d.messageText].filter(Boolean).map(String).join(': ');
  for (const warning of diagnostics.filter((d) => d.level === 'warn')) {
    console.warn(`[@stencil/unplugin] ${filePath}: ${message(warning)}`);
  }
  const errors = diagnostics.filter((d) => d.level === 'error');
  if (errors.length) throw new Error(`${filePath}: ${errors.map(message).join('\n')}`);

  if (!handled) return null;
  return {
    css: inlineLocalCssImports(code, filePath, deps),
    id,
    deps: deps.map((d) => resolve(d)).filter((d) => d !== filePath),
  };
}
