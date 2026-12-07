import type { ConfigCompat, StencilConfig, TranspileOptions } from '@stencil/core/compiler';

type TranspileCompatKeys = 'lightDomPatches' | 'lifecycleDOMEvents' | 'initializeNextTick';

/**
 * The subset of `stencil.config.ts` fields that affect transpilation.
 * Derived from {@link StencilConfig} and {@link ConfigCompat} — no parallel docs to maintain.
 *
 * Auto-populated from the project's `stencil.config.ts`; values set here override the auto-detected ones.
 */
export type StencilConfigSubset = Pick<
  StencilConfig,
  'signalBacking' | 'hydratedFlag' | 'srcDir'
> & {
  compat?: Pick<ConfigCompat, TranspileCompatKeys>;
};

/** Options for one preprocessor (`sass` / `less`) - as Vite's `css.preprocessorOptions.<lang>`. */
export interface PreprocessorOptions {
  /**
   * Prepended to every stylesheet - e.g. `@use "tokens" as *;`. A function gets the source and
   * filename, and returns the new source (or, as in Vite, `{ content }` - a `map` is ignored).
   */
  additionalData?:
    | string
    | ((
        source: string,
        filename: string,
      ) => string | { content: string } | Promise<string | { content: string }>);
  /** Anything else is passed to the preprocessor - e.g. sass `loadPaths`, less `paths`. */
  [option: string]: unknown;
}

/** Options for the component stylesheet pipeline - the same shape as Vite's `css` config. */
export interface StencilCssOptions {
  preprocessorOptions?: {
    scss?: PreprocessorOptions;
    sass?: PreprocessorOptions;
    less?: PreprocessorOptions;
  };
  /**
   * An inline PostCSS config (`{ plugins, ...processOptions }`), or the directory to load a
   * `postcss.config.*` from. Defaults to the nearest `postcss.config.*` of each stylesheet.
   */
  postcss?: string | { plugins?: unknown[] };
}

export interface StencilPluginOptions {
  /**
   * Additional options forwarded to `transpileSync` for every `.tsx`/`.ts` file.
   * `file`, `resolveImport`, `styleImportData`, `componentMetadata`, and `coreImportPath`
   * are managed by the plugin and should not be set here.
   */
  transpileOptions?: Omit<
    TranspileOptions,
    | 'file'
    | 'resolveImport'
    | 'styleImportData'
    | 'componentExport'
    | 'componentMetadata'
    | 'coreImportPath'
  > & {
    /**
     * `'customelement'` (default) - each component module registers its tag
     * (`customElements.define`) when imported.
     *
     * `'module'` - the module only exports the component class, with no
     * registration side effect; the consumer calls `customElements.define()` itself.
     *
     * Ignored in `mode: 'spec-page'`.
     */
    componentExport?: 'customelement' | 'module';
  };

  /**
   * `'build'` (default) transpiles components into self-registering custom
   * elements for a real bundler/DOM - the output used by `stencilVite`,
   * `stencilRollup`, etc.
   *
   * `'spec-page'` transpiles components for use with `newSpecPage()` from
   * `@stencil/core/testing`: no self-registration, static `COMPILER_META`
   * for the mock-doc registry instead. Also redirects any bare `@stencil/core`
   * import to `@stencil/core/testing`, so a test file that (mistakenly) imports
   * e.g. `setMode` from `@stencil/core` still shares the one platform instance
   * instead of silently getting a disconnected copy. Use `stencilSpecPage`
   * rather than setting this directly.
   */
  mode?: 'build' | 'spec-page';

  /**
   * Patterns (globs relative to the project root, or RegExps) for files to include.
   * Defaults to `[/\.tsx?$/]` - files without Stencil decorators are skipped anyway.
   */
  include?: (string | RegExp)[];

  /**
   * Glob patterns to exclude. Defaults to `['node_modules/**']`.
   */
  exclude?: (string | RegExp)[];

  /**
   * Enable HMR client code injection. Automatically `true` in Vite dev mode
   * (`command === 'serve'`). For webpack/rspack, set this explicitly when
   * running with `webpack-dev-server` or `@rspack/dev-server`.
   */
  dev?: boolean;

  /**
   * When `true`, the plugin scans all component source files at build start and
   * accumulates per-component `JsonDocsComponent` metadata. The aggregate is
   * exposed via the `@stencil/unplugin/docs` virtual module and the
   * `getStencilDocs()` helper.
   *
   * Off by default — opt in only when you need docs output (e.g. in a Storybook
   * preset) to avoid paying the startup scan cost for non-docs builds.
   */
  docs?: boolean;

  /**
   * When `true`, the plugin writes `<srcDir>/components.d.ts` - the same typings `stencil build`
   * generates, CSS-only components included - at build start, and keeps it current as component
   * sources change. For projects whose dev loop doesn't run the Stencil compiler (e.g. Storybook).
   *
   * Uses the same project scan as `docs`. Off by default.
   */
  types?: boolean;

  /**
   * Sass / Less / PostCSS options for component stylesheets, in the same shape as Vite's `css`
   * config.
   *
   * - Rollup, webpack, Rspack, esbuild: set them here - the plugin can't read those bundlers'
   *   CSS config.
   * - Vite: the plugin reads Vite's own `css.preprocessorOptions` / `css.postcss`, so you usually
   *   don't need this. Set it only for component-only options: for each preprocessor, an option
   *   set here replaces Vite's value, and the rest of Vite's options still apply.
   */
  css?: StencilCssOptions;

  /**
   * Stencil config flags that affect transpilation. The plugin automatically
   * detects and reads `stencil.config.ts` from the project root — set this only
   * to override specific values from the auto-detected config.
   *
   * Precedence (highest wins):
   *   `transpileOptions.buildOverrides` > `stencilConfig` > auto-detected config
   */
  stencilConfig?: StencilConfigSubset;
}
