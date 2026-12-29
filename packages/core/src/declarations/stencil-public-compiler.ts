import type { InputOptions as RolldownInputOptions, Plugin as RolldownPlugin } from 'rolldown';

import type {
  BuildConditionals,
  BuildCtx,
  Cache,
  CompilerCtx,
  ComponentCompilerMeta,
  DocData,
  InMemoryFileSystem,
  PrerenderUrlResults,
  PrintLine,
  SsrResults,
} from './stencil-private';
import type {
  JsonDocs,
  JsonDocsComponent,
  JsonDocsEvent,
  JsonDocsProp,
  StyleDoc,
} from './stencil-public-docs';
import type { ResolutionHandler } from './stencil-public-runtime';

export * from './stencil-public-docs';

/**
 * https://stenciljs.com/docs/config/
 */
export interface StencilConfig {
  /**
   * By default, Stencil will attempt to optimize small scripts by inlining them in HTML. Setting
   * this flag to `false` will prevent this optimization and keep all scripts separate from HTML.
   */
  allowInlineScripts?: boolean;
  /**
   * By setting `autoprefixCss` to `true`, Stencil will use the appropriate config to automatically
   * prefix css. For example, developers can write modern and standard css properties, such as
   * "transform", and Stencil will automatically add in the prefixed version, such as "-webkit-transform".
   * As of Stencil v2, autoprefixing CSS is no longer the default.
   * Defaults to `false`
   */
  autoprefixCss?: boolean | any;

  /**
   * By default, Stencil will statically analyze the application and generate a component graph of
   * how all the components are interconnected.
   *
   * From the component graph it is able to best decide how components should be grouped
   * depending on their usage with one another within the app.
   * By doing so it's able to bundle components together in order to reduce network requests.
   * However, bundles can be manually generated using the bundles config.
   *
   * The bundles config is an array of objects that represent how components are grouped together
   * in lazy-loaded bundles.
   * This config is rarely needed as Stencil handles this automatically behind the scenes.
   */
  bundles?: ConfigBundle[];

  /**
   * Stencil will cache build results in order to speed up rebuilds.
   * To disable this feature, set enableCache to false.
   */
  enableCache?: boolean;
  /**
   * The directory where sub-directories will be created for caching when `enableCache` is set
   * `true` or if using Stencil's Screenshot Connector.
   *
   * @default '.stencil'
   *
   * @example
   *
   * A Stencil config like the following:
   * ```ts
   * export const config = {
   *  ...,
   *  enableCache: true,
   *  cacheDir: '.cache',
   *  testing: {
   *    screenshotConnector: 'connector.js'
   *  }
   * }
   * ```
   *
   * Will result in the following file structure:
   * ```tree
   * stencil-project-root
   * └── .cache
   *     ├── .build <-- Where build related file caching is written
   *     |
   *     └── screenshot-cache.json <-- Where screenshot caching is written
   * ```
   */
  cacheDir?: string;

  /**
   * Stencil is traditionally used to compile many components into an app,
   * and each component comes with its own compartmentalized styles.
   * However, it's still common to have styles which should be "global" across all components and the website.
   * A global CSS file is often useful to set CSS Variables.
   *
   * Additionally, the globalStyle config can be used to precompile styles with Sass, PostCSS, etc.
   * Below is an example folder structure containing a webapp's global sass file, named app.css.
   */
  globalStyle?: string;

  /**
   * Will generate {@link https://nodejs.org/api/packages.html#packages_exports export map} entry points
   * for each component in the build when `true`.
   *
   * @default false
   */
  generateExportMaps?: boolean;

  /**
   * Set to `false` to disable discovery of "CSS-only components" - pure-CSS custom-element
   * definitions marked with a `@component` JSDoc tag in `.css` files under `srcDir`. No JS
   * class, never registered via `customElements.define()` - just a documented,
   * type-checked tag name and its CSS custom properties/attribute variants.
   *
   * Defaults to `true`.
   */
  enableCssOnlyComponents?: boolean;

  /**
   * The namespace config is a string representing a namespace for the app.
   * For apps that are not meant to be a library of reusable components,
   * the default of App is just fine. However, if the app is meant to be consumed
   * as a third-party library, such as Ionic, a unique namespace is required.
   */
  namespace?: string;

  /**
   * Stencil is able to take an app's source and compile it to numerous targets,
   * such as an app to be deployed on an http server, or as a third-party library
   * to be distributed on npm. By default, Stencil apps have an output target type of www.
   *
   * The outputTargets config is an array of objects, with types of www and dist.
   */
  outputTargets?: OutputTarget[];

  /**
   * The plugins config can be used to add your own rolldown plugins, or Stencil's own
   * legacy `resolveId`/`load`/`transform` style plugins (identified by a `pluginType`
   * property). By default, Stencil does not come with Sass or PostCSS support.
   * However, either can be added using the plugin array.
   */
  plugins?: (Plugin | RolldownPlugin)[];

  /**
   * Generate js source map files for all bundles.
   * Set to `true` to always generate source maps, `false` to never generate source maps.
   * Set to `'dev'` to only generate source maps when the `--dev` flag is passed.
   * Defaults to `'dev'`.
   */
  sourceMap?: boolean | 'dev';

  /**
   * The srcDir config specifies the directory which should contain the source typescript files
   * for each component. The standard for Stencil apps is to use src, which is the default.
   */
  srcDir?: string;

  /**
   * Sets whether or not Stencil should transform path aliases set in a project's
   * `tsconfig.json` from the assigned module aliases to resolved relative paths.
   *
   * This behavior defaults to `true`, but may be opted-out of by setting this flag to `false`.
   */
  transformAliasedImportPaths?: boolean;

  /**
   * Passes custom configuration to Rolldown's module resolution (its `resolve` option), e.g. `alias`.
   * For further information: https://stenciljs.com/docs/module-bundling
   */
  nodeResolve?: NodeResolveConfig;

  /**
   * Passes custom configuration down to rolldown itself, not all rolldown options can be overridden.
   */
  rolldownConfig?: RolldownConfig;

  /**
   * Sets if the JS browser files are minified or not.
   * Defaults to `false` in dev mode and `true` in production mode.
   */
  minifyJs?: boolean;

  /**
   * Which minifier to use for JS output when `minifyJs` is enabled.
   *
   * - `oxc`: built into rolldown. Much faster than terser. Output may be slightly larger.
   * - `terser`: slower, but currently produces the smallest output.
   *
   * Defaults to `oxc`.
   */
  jsMinifier?: 'terser' | 'oxc';

  /**
   * Sets if the CSS is minified or not.
   * Defaults to `false` in dev mode and `true` in production mode.
   */
  minifyCss?: boolean;

  /**
   * Object to provide a custom logger. By default a `logger` is already provided for the
   * platform the compiler is running on, such as NodeJS or a browser.
   */
  logger?: Logger;

  /**
   * Compatibility and workaround flags for framework/bundler edge cases
   * and rarely-needed diagnostic suppressions.
   */
  compat?: ConfigCompat;

  /**
   * Replace `@State` and `@Prop` internals with `@preact/signals-core` signal primitives.
   * Enables cross-framework reactive interop - component state becomes subscribable by
   * Solid, Angular, Preact and any TC39-signal-compatible library without event/attribute
   * roundtrips. No API changes required in component code.
   * Defaults to `false`.
   */
  signalBacking?: boolean;

  /**
   * The hydrated flag identifies if a component and all of its child components
   * have finished hydrating. This helps prevent any flash of unstyled content (FOUC)
   * as various components are asynchronously downloaded and rendered. By default it
   * will add the `hydrated` CSS class to the element. The `hydratedFlag` config can be used
   * to change the name of the CSS class, change it to an attribute, or change which
   * type of CSS properties and values are assigned before and after hydrating. This config
   * can also be used to not include the hydrated flag at all by setting it to `null`.
   */
  hydratedFlag?: HydratedFlag | null;

  /**
   * Ionic prefers to hide all components prior to hydration with a style tag appended
   * to the head of the document containing some `visibility: hidden;` css rules.
   *
   * Disabling this will remove the style tag that sets `visibility: hidden;` on all
   * un-hydrated web components. This more closely follows the HTML spec, and allows
   * you to set your own fallback content.
   *
   */
  invisiblePrehydration?: boolean;

  /**
   * Sets the task queue used by stencil's runtime. The task queue schedules DOM read and writes
   * across the frames to efficiently render and reduce layout thrashing. By default,
   * `async` is used. It's recommended to also try each setting to decide which works
   * best for your use-case. In all cases, if your app has many CPU intensive tasks causing the
   * main thread to periodically lock-up, it's always recommended to try
   * [Web Workers](https://stenciljs.com/docs/web-workers) for those tasks.
   *
   * - `async`: DOM read and writes are scheduled in the next frame to prevent layout thrashing.
   *   During intensive CPU tasks it will not reschedule rendering to happen in the next frame.
   *   `async` is ideal for most apps, and if the app has many intensive tasks causing the main
   *   thread to lock-up, it's recommended to try [Web Workers](https://stenciljs.com/docs/web-workers)
   *   rather than the congestion async queue.
   *
   * - `congestionAsync`: DOM reads and writes are scheduled in the next frame to prevent layout
   *   thrashing. When the app is heavily tasked and the queue becomes congested it will then
   *   split the work across multiple frames to prevent blocking the main thread. However, it can
   *   also introduce unnecessary reflows in some cases, especially during startup. `congestionAsync`
   *   is ideal for apps running animations while also simultaneously executing intensive tasks
   *   which may lock-up the main thread.
   *
   * - `immediate`: Makes writeTask() and readTask() callbacks to be executed synchronously. Tasks
   *   are not scheduled to run in the next frame, but do note there is at least one microtask.
   *   The `immediate` setting is ideal for apps that do not provide long running and smooth
   *   animations. Like the async setting, if the app has intensive tasks causing the main thread
   *   to lock-up, it's recommended to try [Web Workers](https://stenciljs.com/docs/web-workers).
   */
  taskQueue?: 'async' | 'immediate' | 'congestionAsync';

  /**
   * Provide a object of key/values accessible within the app, using the `Env` object.
   */
  env?: { [prop: string]: string | undefined };

  docs?: StencilDocsConfig;

  globalScript?: string;
  srcIndexHtml?: string;
  maxConcurrentWorkers?: number;
  preamble?: string;
  rolldownPlugins?: { before?: RolldownPlugin[]; after?: RolldownPlugin[] };

  entryComponentsHint?: string[];
  buildLogFilePath?: string;
  devInspector?: boolean;
  devServer?: StencilDevServerConfig;
  sys?: CompilerSystem;
  tsconfig?: string;
  validateTypes?: boolean;

  /**
   * Sets whether Stencil will watch for changes in the source files and rebuild the project automatically.
   * @default true
   */
  watch?: boolean;
  /**
   * External directories to watch for changes. By default, Stencil will watch the root and {@link StencilConfig.srcDir}
   * directory for changes. If you want to watch additional directories, including e.g. `node_modules`, you can add them here.
   * @default []
   */
  watchExternalDirs?: string[];
  /**
   * An array of RegExp patterns that are matched against all source files before adding
   * to the watch list in watch mode. If the file path matches any of the patterns, when it
   * is updated, it will not trigger a re-run of tests.
   */
  watchIgnoredRegex?: RegExp | RegExp[];

  /**
   * An array of component tag names to exclude from production builds.
   * Useful to remove test, demo or experimental components from final output.
   *
   * **Note:** Exclusion only applies to production builds (the default).
   * Development builds (with `--dev` flag) will include all components to support local testing.
   *
   * Supports glob patterns for matching multiple components:
   * - `['demo-*']` - Excludes all components starting with "demo-"
   * - `['*-test', '*-demo']` - Excludes components ending with "-test" or "-demo"
   * - `['my-component']` - Excludes a specific component
   *
   * Components matching these patterns will be completely excluded from all output targets.
   *
   * @example
   * ```ts
   * export const config: Config = {
   *   excludeComponents: ['demo-*', 'test-component', '*-internal'],
   * };
   * ```
   *
   * @default []
   */
  excludeComponents?: string[];

  /**
   * Set whether unused dependencies should be excluded from the built output.
   */
  excludeUnusedDependencies?: boolean;

  /**
   * Declares the set of valid style "modes" (e.g. `ios`, `md`) used by mode-keyed
   * `styleUrls`/`styles` in `@Component()`. When set, the compiler validates that
   * every mode key used in a component matches one of these entries, catching typos
   * at build time. Entries marked `required` must be present on every component that
   * defines any mode-keyed styles.
   *
   * @example
   * ```ts
   * export const config: Config = {
   *   modes: ['ios', { mode: 'md', required: true }],
   * };
   * ```
   *
   * @default []
   */
  modes?: (string | ModeConfig)[];

  /**
   * Explicitly declare which npm packages are Stencil collections to be re-bundled into this project.
   *
   * Without this option, collection ingestion is triggered only by a side-effect import:
   * ```ts
   * import '@ionic/core';
   * ```
   * @example
   * ```ts
   * export const config: Config = {
   *   collections: ['@ionic/core', '@my-org/design-system'],
   * };
   * ```
   *
   * @default []
   */
  collections?: string[];
}

/**
 * DOM patches for light-dom / scoped components that use `<slot>`.
 *
 * These patches shield the component's slot machinery from framework DOM mutations
 * (e.g. when Angular or React insert / remove nodes they route directly to the host
 * element, bypassing the slot polyfill) and prevent hydration errors when a framework
 * encounters Stencil's internal slot reference nodes during SSR reconciliation.
 *
 * Patches are only applied at runtime when a component is both non-shadow **and**
 * declares at least one `<slot>`, so enabling them has no effect on pure shadow-DOM
 * components.
 *
 * Set to `true` (default) to enable all patches, `false` to disable all, or an object
 * for granular control.
 */
export type LightDomPatches = {
  /** Patches `childNodes`/`children` getters to return only slotted content. */
  childNodes?: boolean;
  /** Patches `cloneNode()` to correctly deep-clone slotted content. */
  cloneNode?: boolean;
  /** Patches `appendChild()`, `insertBefore()`, and `removeChild()` to route to the correct slot, and the `innerHTML` / `innerText` setters to replace only slotted content. */
  domMutations?: boolean;
  /** Patches `textContent` to act like shadow DOM (reads/writes slotted text only). */
  textContent?: boolean;
};

/**
 * Compatibility and workaround flags, primarily for shielding non-shadow DOM components
 * from consuming frameworks that mutate internals they don't know about, plus other
 * framework/bundler integration edge cases and rarely-needed diagnostic suppressions.
 * These are opt-in behaviors that aren't needed by every project.
 */
export interface ConfigCompat {
  /**
   * Projects that use a Stencil library built using the `dist` output target may have trouble lazily
   * loading components when using a bundler such as Vite or Parcel. Setting this flag to `true` will change how Stencil
   * lazily loads components in a way that works with additional bundlers. Setting this flag to `true` will increase
   * the size of the compiled output. Defaults to `true`.
   */
  enableImportInjection?: boolean;

  /**
   * Dispatches component lifecycle events. Mainly used for testing. Defaults to `false`.
   */
  lifecycleDOMEvents?: boolean;

  /**
   * When a component is first attached to the DOM, this setting will wait a single tick before
   * rendering. This works around an Angular issue, where Angular attaches the elements before
   * settings their initial state, leading to double renders and unnecessary event dispatches.
   * Defaults to `false`.
   */
  initializeNextTick?: boolean;

  /**
   * Adds `transformTag` calls to css strings and querySelector(All) calls.
   * Use `'prod'` to enable only in production builds.
   */
  additionalTagTransformers?: boolean | 'prod';

  /**
   * DOM patches for light-dom / scoped components that use `<slot>`.
   * See {@link LightDomPatches} for granular control. Defaults to `true`.
   */
  lightDomPatches?: boolean | LightDomPatches;

  /**
   * When `true`, Stencil will suppress diagnostics which warn about public members using reserved names
   * (for example, decorating a method named `focus` with `@Method()`). Defaults to `false`.
   */
  suppressPublicNameWarnings?: boolean;

  /**
   * When `true`, Stencil will suppress diagnostics which warn about event names conflicting with native DOM event names. Defaults to `false`.
   */
  suppressEventNameWarnings?: boolean;
}

export interface Config extends StencilConfig {
  buildAppCore?: boolean;
  configPath?: string;
  writeLog?: boolean;
  devServer?: DevServerConfig;
  fsNamespace?: string;
  logLevel?: LogLevel;
  rootDir?: string;
  packageJsonFilePath?: string;
  suppressLogs?: boolean;
  profile?: boolean;
  tsCompilerOptions?: any;
  tsWatchOptions?: any;
  _isValidated?: boolean;
  _isTesting?: boolean;

  /**
   * Whether running in a CI environment (disables interactive features, adjusts worker count)
   */
  ci?: boolean;

  /**
   * Enable server-side rendering mode
   */
  ssr?: boolean;

  /**
   * Enable prerendering
   */
  prerender?: boolean;

  /**
   * Path to output docs JSON file (when --docsJson flag is used)
   */
  docsJsonPath?: string;

  /**
   * Path to output stats JSON file, or true to use default path
   */
  statsJsonPath?: string | boolean;

  /**
   * Whether to generate service worker
   */
  generateServiceWorker?: boolean;

  /**
   * Dev server address override
   */
  devServerAddress?: string;

  /**
   * Dev server port override
   */
  devServerPort?: number;

  /**
   * Whether to open browser on dev server start
   */
  devServerOpen?: boolean;
}

/**
 * A 'loose' type useful for wrapping an incomplete / possible malformed
 * object as we work on getting it comply with a particular Interface T.
 *
 * Example:
 *
 * ```ts
 * interface Foo {
 *   bar: string
 * }
 *
 * function validateFoo(foo: Loose<Foo>): Foo {
 *   let validatedFoo = {
 *     ...foo,
 *     bar: foo.bar || DEFAULT_BAR
 *   }
 *
 *   return validatedFoo
 * }
 * ```
 *
 * Use this when you need to take user input or something from some other part
 * of the world that we don't control and transform it into something
 * conforming to a given interface. For best results, pair with a validation
 * function as shown in the example.
 */
type Loose<T extends object> = Record<string, any> & Partial<T>;

/**
 * A Loose version of the Config interface. This is intended to let us load a partial config
 * and have type information carry though as we construct an object which is a valid `Config`.
 */
export type UnvalidatedConfig = Loose<Config>;

/**
 * Helper type to strip optional markers from keys in a type, while preserving other type information for the key.
 * This type takes a union of keys, K, in type T to allow for the type T to be gradually updated.
 *
 * ```typescript
 * type Foo { bar?: number, baz?: string }
 * type ReqFieldFoo = RequireFields<Foo, 'bar'>; // { bar: number, baz?: string }
 * ```
 */
type RequireFields<T, K extends keyof T> = T & { [P in K]-?: T[P] };

/**
 * Fields in {@link Config} to make required for {@link ValidatedConfig}
 */
type StrictConfigFields = keyof Pick<
  Config,
  | 'cacheDir'
  | 'devServer'
  | 'compat'
  | 'fsNamespace'
  | 'hydratedFlag'
  | 'jsMinifier'
  | 'logLevel'
  | 'logger'
  | 'minifyCss'
  | 'minifyJs'
  | 'namespace'
  | 'outputTargets'
  | 'packageJsonFilePath'
  | 'rolldownConfig'
  | 'rootDir'
  | 'srcDir'
  | 'srcIndexHtml'
  | 'sys'
  | 'transformAliasedImportPaths'
>;

/**
 * A version of {@link Config} that makes certain fields required. This type represents a valid configuration entity.
 * When a configuration is received by the user, it is a bag of unverified data. In order to make stricter guarantees
 * about the data from a type-safety perspective, this type is intended to be used throughout the codebase once
 * validations have occurred at runtime.
 */
export type ValidatedConfig = RequireFields<Config, StrictConfigFields> & {
  /**
   * Whether the build is running in development mode.
   * Set by the `--dev` CLI flag. Not user-configurable in `stencil.config.ts`.
   */
  devMode: boolean;
  sourceMap: boolean;
};

export interface ModeConfig {
  /**
   * The mode name, matched against `styleUrls`/`styles` object keys in `@Component()`.
   */
  mode: string;
  /**
   * When `true`, every component that defines mode-keyed `styleUrls` or `styles`
   * must include this mode. Defaults to `false`.
   */
  required?: boolean;
}

export interface HydratedFlag {
  /**
   * Defaults to `hydrated`.
   */
  name?: string;
  /**
   * Can be either `class` or `attribute`. Defaults to `class`.
   */
  selector?: 'class' | 'attribute';
  /**
   * The CSS property used to show and hide components. Defaults to use the CSS `visibility`
   * property. Other commonly used CSS properties would be `display` with the `initialValue`
   * setting as `none`, or `opacity` with the `initialValue` as `0`. Defaults to `visibility`
   * and the default `initialValue` is `hidden`.
   */
  property?: string;
  /**
   * This is the CSS value to give all components before it has been hydrated.
   * Defaults to `hidden`.
   */
  initialValue?: string;
  /**
   * This is the CSS value to assign once a component has finished hydrating.
   * This is the CSS value that'll allow the component to show. Defaults to `inherit`.
   */
  hydratedValue?: string;
}

export interface StencilDevServerConfig {
  /**
   * IP address used by the dev server. The default is `0.0.0.0`, which points to all IPv4 addresses
   * on the local machine, such as `localhost`.
   */
  address?: string;
  /**
   * Base path to be used by the server. Defaults to the root pathname.
   */
  basePath?: string;
  /**
   * EXPERIMENTAL!
   * During development, node modules can be independently requested and bundled, making for
   * faster build times. This is only available using the Stencil Dev Server throughout
   * development. Production builds will override this setting to `false`. Default is `false`.
   */
  experimentalDevModules?: boolean;
  /**
   * If the dev server should respond with gzip compressed content. Defaults to `true`.
   */
  gzip?: boolean;
  /**
   * When set, the dev server will run via https using the SSL certificate and key you provide
   * (use `fs` if you want to read them from files).
   */
  https?: Credentials;
  /**
   * The URL the dev server should first open to. Defaults to `/`.
   */
  initialLoadUrl?: string;
  /**
   * When `true`, every request to the server will be logged within the terminal.
   * Defaults to `false`.
   */
  logRequests?: boolean;
  /**
   * When set to `true`, the local dev URL is opened in your default browser when the dev server starts.
   * Defaults to `false`.
   */
  openBrowser?: boolean;
  /**
   * Sets the server's port. Defaults to `3333`.
   */
  port?: number;
  /**
   * When set to `true`, the dev server will exit with an error if the specified port is already in use.
   * When set to `false`, the dev server will automatically try the next available port.
   * Defaults to `false`.
   */
  strictPort?: boolean;
  /**
   * When files are watched and updated, by default the dev server will use `hmr` (Hot Module Replacement)
   * to update the page without a full page refresh. To have the page do a full refresh use `pageReload`.
   * To disable any reloading, use `null`. Defaults to `hmr`.
   */
  reloadStrategy?: PageReloadStrategy;
  /**
   * Local path to a NodeJs file with a dev server request listener as the default export.
   * The user's request listener is given the first chance to handle every request the dev server
   * receives, and can choose to handle it or instead pass it on to the default dev server
   * by calling `next()`.
   *
   * Below is an example of a NodeJs file the `requestListenerPath` config is using.
   * The request and response arguments are the same as Node's `http` module and `RequestListener`
   * callback. https://nodejs.org/api/http.html#http_http_createserver_options_requestlistener
   *
   * ```js
   * module.exports = function (req, res, next) {
   *    if (req.url === '/ping') {
   *      // custom response overriding the dev server
   *      res.setHeader('Content-Type', 'text/plain');
   *      res.writeHead(200);
   *      res.end('pong');
   *    } else {
   *      // pass request on to the default dev server
   *      next();
   *    }
   * };
   * ```
   */
  requestListenerPath?: string;
  /**
   * The root directory to serve the files from.
   */
  root?: string;
  /**
   * If the dev server should Server-Side Render (SSR) each page, meaning it'll dynamically generate
   * server-side rendered html on each page load. The `--ssr` flag will most commonly be used with
   * the`--dev --watch --serve` flags during development. Note that this is for development purposes
   * only, and the built-in dev server should not be used for production. Defaults to `false`.
   */
  ssr?: boolean;
  /**
   * If the dev server fails to start up within the given timeout (in milliseconds), the startup will
   * be canceled. Set to zero to disable the timeout. Defaults to `15000`.
   */
  startupTimeout?: number;
  /**
   * Whether to use the dev server's websocket client or not. Defaults to `true`.
   */
  websocket?: boolean;
  /**
   * If the dev server should fork a worker for the server process or not. A singled-threaded dev server
   * is slower, however it is useful for debugging http requests and responses. Defaults to `true`.
   */
  worker?: boolean;
}

export interface DevServerConfig extends StencilDevServerConfig {
  browserUrl?: string;
  devServerDir?: string;
  /**
   * A list of glob patterns like `subdir/*.js`  to exclude from hot-module
   * reloading updates.
   */
  excludeHmr?: string[];
  /** Serve `index` for page requests that match no file (single-page app routes). `null` turns it off. */
  historyApiFallback?: HistoryApiFallback | null;
  openBrowser?: boolean;
  prerenderConfig?: string;
  protocol?: 'http' | 'https';
  srcIndexHtml?: string;

  /**
   * Route to be used for the "ping" sub-route of the Stencil dev server.
   * This route will return a 200 status code once the Stencil build has finished.
   * Setting this to `null` will disable the ping route.
   *
   * Defaults to `/ping`
   */
  pingRoute?: string | null;
}

export interface HistoryApiFallback {
  index?: string;
  disableDotRule?: boolean;
}

export interface DevServerEditor {
  id: string;
  name?: string;
  supported?: boolean;
  priority?: number;
}

export type PageReloadStrategy = 'hmr' | 'pageReload' | null;

/**
 * The prerender config is used when prerendering a `www` output target.
 * Within `stencil.config.ts`, set the path to the prerendering
 * config file path using the `prerenderConfig` property, such as:
 *
 * ```tsx
 * import { Config } from '@stencil/core';
 * export const config: Config = {
 *   outputTargets: [
 *     {
 *       type: 'www',
 *       baseUrl: 'https://stenciljs.com/',
 *       prerenderConfig: './prerender.config.ts',
 *     }
 *   ]
 * };
 * ```
 *
 * The `prerender.config.ts` should export a `config` object using
 * the `PrerenderConfig` interface.
 *
 * ```tsx
 * import { PrerenderConfig } from '@stencil/core';
 * export const config: PrerenderConfig = {
 *   ...
 * };
 * ```
 *
 * For more info: https://stenciljs.com/docs/static-site-generation
 */
export interface PrerenderConfig {
  /**
   * Run after each `document` is hydrated, but before it is serialized
   * into an HTML string. Hook is passed the `document` and its `URL`.
   */
  afterSsr?(document: Document, url: URL, results: PrerenderUrlResults): any | Promise<any>;
  /**
   * Run before each `document` is hydrated. Hook is passed the `document` it's `URL`.
   */
  beforeSsr?(document: Document, url: URL): any | Promise<any>;
  /**
   * Runs after the template Document object has serialize into an
   * HTML formatted string. Returns an HTML string to be used as the
   * base template for all prerendered pages.
   */
  afterSerializeTemplate?(html: string): string | Promise<string>;
  /**
   * Runs before the template Document object is serialize into an
   * HTML formatted string. Returns the Document to be serialized which
   * will become the base template html for all prerendered pages.
   */
  beforeSerializeTemplate?(document: Document): Document | Promise<Document>;
  /**
   * A hook to be used to generate the canonical `<link>` tag
   * which goes in the `<head>` of every prerendered page. Returning `null`
   * will not add a canonical url tag to the page.
   */
  canonicalUrl?(url: URL): string | null;
  /**
   * While prerendering, crawl same-origin URLs found within `<a href>` elements.
   * Defaults to `true`.
   */
  crawlUrls?: boolean;
  /**
   * URLs to start the prerendering from. By default the root URL of `/` is used.
   */
  entryUrls?: string[];
  /**
   * Return `true` the given `<a>` element should be crawled or not.
   */
  filterAnchor?(attrs: { [attrName: string]: string }, base?: URL): boolean;
  /**
   * Return `true` if the given URL should be prerendered or not.
   */
  filterUrl?(url: URL, base: URL): boolean;
  /**
   * Returns the file path which the prerendered HTML content
   * should be written to.
   */
  filePath?(url: URL, filePath: string): string;
  /**
   * Returns the prerender options to use for each individual prerendered page.
   */
  prerenderOptions?(url: URL): PrerenderOptions;
  /**
   * Returns the template file's content. The template is the base
   * HTML used for all prerendered pages.
   */
  loadTemplate?(filePath: string): string | Promise<string>;
  /**
   * Used to normalize the page's URL from a given a string and the current
   * page's base URL. Largely used when reading an anchor's `href` attribute
   * value and normalizing it into a `URL`.
   */
  normalizeUrl?(href: string, base: URL): URL;
  robotsTxt?(opts: RobotsTxtOpts): string | RobotsTxtResults;
  sitemapXml?(opts: SitemapXmpOpts): string | SitemapXmpResults;
  /**
   * Static Site Generated (SSG). Does not include Stencil's client-side
   * JavaScript, custom elements or preload modules.
   */
  staticSite?: boolean;
  /**
   * If the prerendered URLs should have a trailing "/"" or not. Defaults to `false`.
   */
  trailingSlash?: boolean;
}

export interface SsrDocumentOptions {
  /**
   * Build ID that will be added to `<html data-stencil-build="BUILD_ID">`. By default
   * a random ID will be generated
   */
  buildId?: string;
  /**
   * Sets the `href` attribute on the `<link rel="canonical">`
   * tag within the `<head>`. If the value is not defined it will
   * ensure a canonical link tag is no included in the `<head>`.
   */
  canonicalUrl?: string;
  /**
   * Include the HTML comments and attributes used by the client-side
   * JavaScript to read the structure of the HTML and rebuild each
   * component. Defaults to `true`.
   */
  clientSsrAnnotations?: boolean;
  /**
   * Constrain `setTimeout()` to 1ms, but still async. Also
   * only allows `setInterval()` to fire once, also constrained to 1ms.
   * Defaults to `true`.
   */
  constrainTimeouts?: boolean;
  /**
   * Sets `document.cookie`
   */
  cookie?: string;
  /**
   * Sets the `dir` attribute on the top level `<html>`.
   */
  direction?: string;
  /**
   * Component tag names listed here will not be prerendered, nor will
   * hydrated on the client-side. Components listed here will be ignored
   * as custom elements and treated no differently than a `<div>`.
   */
  excludeComponents?: string[];
  /**
   * Sets the `lang` attribute on the top level `<html>`.
   */
  language?: string;
  /**
   * Maximum number of components to hydrate on one page. Defaults to `300`.
   */
  maxHydrateCount?: number;
  /**
   * Sets `document.referrer`
   */
  referrer?: string;
  /**
   * Render into one long-lived mock window, reset between renders, instead of creating a new one
   * for every call. Skips evaluating the whole SSR platform (runtime and every component)
   * on each render: most of the cost of rendering a small fragment, and a good part of a whole page.
   *
   * Applies to HTML string input (not a `Document`). One window per distinct `serializeShadowRoot` value,
   * and renders sharing a window run one at a time.
   * Defaults to `false`, except in the `ssr-wasm` output target, where it defaults to `true`.
   */
  reuseWindow?: boolean;
  /**
   * Removes every `<script>` element found in the `document`. Defaults to `false`.
   */
  removeScripts?: boolean;
  /**
   * Removes CSS not used by elements within the `document`. Defaults to `true`.
   */
  removeUnusedStyles?: boolean;
  /**
   * The url the runtime uses for the resources, such as the assets directory.
   */
  resourcesUrl?: string;
  /**
   * Prints out runtime console logs to the NodeJS process. Defaults to `false`.
   */
  runtimeLogging?: boolean;
  /**
   * Component tags listed here will only be prerendered or server-side-rendered
   * and will not be client-side hydrated. This is useful for components that
   * are not dynamic and do not need to be defined as a custom element within the
   * browser. For example, a header or footer component would be a good example that
   * may not require any client-side JavaScript.
   */
  staticComponents?: string[];
  /**
   * The amount of milliseconds to wait for a page to finish rendering until
   * a timeout error is thrown. Defaults to `15000`.
   */
  timeout?: number;
  /**
   * Sets `document.title`.
   */
  title?: string;
  /**
   * Sets `location.href`
   */
  url?: string;
  /**
   * Sets `navigator.userAgent`
   */
  userAgent?: string;
  /**
   * Configure how Stencil serializes the components shadow root.
   * - If set to `declarative-shadow-dom` the component will be rendered within a Declarative Shadow DOM.
   * - If set to `scoped` Stencil will render the contents of the shadow root as a `scoped: true` component
   *   and the shadow DOM will be created during client-side hydration.
   * - Alternatively you can mix and match the two by providing an object with `declarative-shadow-dom` and `scoped` keys,
   * the value arrays containing the tag names of the components that should be rendered in that mode.
   *
   * Examples:
   * - `{ 'declarative-shadow-dom': ['my-component-1', 'another-component'], default: 'scoped' }`
   * Render all components as `scoped` apart from `my-component-1` and `another-component`
   * -  `{ 'scoped': ['an-option-component'], default: 'declarative-shadow-dom' }`
   * Render all components within `declarative-shadow-dom` apart from `an-option-component`
   * - `'scoped'` Render all components as `scoped`
   * - `false` disables shadow root serialization
   *
   * *NOTE* `true` has been deprecated in favor of `declarative-shadow-dom` and `scoped`
   * @default 'declarative-shadow-dom'
   */
  serializeShadowRoot?:
    | 'declarative-shadow-dom'
    | 'scoped'
    | {
        'declarative-shadow-dom'?: string[];
        scoped?: string[];
        default: 'declarative-shadow-dom' | 'scoped';
      }
    | boolean;
}

/**
 * Backwards compat for v4
 * @deprecated - use SsrDocumentOptions instead
 */
export interface HydrateDocumentOptions extends SsrDocumentOptions {}

export interface SerializeDocumentOptions extends SsrDocumentOptions {
  /**
   * Runs after the `document` has been hydrated.
   */
  afterSsr?(document: any): any | Promise<any>;
  /**
   * @deprecated Use `afterSsr` instead.
   */
  afterHydrate?(document: any): any | Promise<any>;
  /**
   * Sets an approximate line width the HTML should attempt to stay within.
   * Note that this is "approximate", in that HTML may often not be able
   * to be split at an exact line width. Additionally, new lines created
   * is where HTML naturally already has whitespace, such as before an
   * attribute or spaces between words. Defaults to no wrapping (`100` when prerendering).
   */
  approximateLineWidth?: number;
  /**
   * Runs before the `document` has been hydrated.
   */
  beforeSsr?(document: any): any | Promise<any>;
  /**
   * @deprecated Use `beforeSsr` instead.
   */
  beforeHydrate?(document: any): any | Promise<any>;
  /**
   * Format the HTML in a nicely indented format.
   * Defaults to `false`.
   */
  prettyHtml?: boolean;
  /**
   * Remove quotes from attribute values when possible.
   * Defaults to `false` (`true` when prerendering).
   */
  removeAttributeQuotes?: boolean;
  /**
   * Remove the `=""` from standardized `boolean` attributes,
   * such as `hidden` or `checked`. Defaults to `false` (`true` when prerendering).
   */
  removeBooleanAttributeQuotes?: boolean;
  /**
   * Remove these standardized attributes when their value is empty:
   * `class`, `dir`, `id`, `lang`, and `name`, `title`. Defaults to `true`.
   */
  removeEmptyAttributes?: boolean;
  /**
   * Remove HTML comments. Defaults to `false` (`true` when prerendering).
   */
  removeHtmlComments?: boolean;
  /**
   * The `fullDocument` flag determines the format of the rendered output. Set it to true to
   * generate a complete HTML document, or false to render only the component.
   * @default true
   */
  fullDocument?: boolean;
  /**
   * Style modes to render the component in.
   * @see https://stenciljs.com/docs/styling#style-modes
   */
  modes?: ResolutionHandler[];
}

export interface StreamToStringOptions extends SerializeDocumentOptions {
  /**
   * Called with the results of each render, including its diagnostics. Given a stream,
   * `streamToString()` renders once for each chunk that completes a component, so this can be
   * called several times, and `html` is `null`.
   */
  onResults?(results: SsrResults): void;
}

export interface SsrFactoryOptions extends SerializeDocumentOptions {
  serializeToHtml: boolean;
  destroyWindow: boolean;
  destroyDocument: boolean;
  /**
   * A canonical key for `serializeShadowRoot`, set by the renderer. Renders with the same key
   * render every component the same way, so they can share an SSR platform.
   * @internal
   */
  serializeShadowRootKey?: string;
  /**
   * Hydration id counters to render with, instead of the default for `fullDocument`.
   * @internal
   */
  docData?: DocData;
}

/**
 * Backwards compat for v4
 * @deprecated - use SsrFactoryOptions instead
 */
export interface HydrateFactoryOptions extends SsrFactoryOptions {}

export interface PrerenderOptions extends SerializeDocumentOptions {
  /**
   * Adds `<link rel="modulepreload">` for modules that will eventually be requested.
   * Defaults to `true`.
   */
  addModulePreloads?: boolean;
  /**
   * Hash the content of assets, such as images, fonts and css files,
   * and add the hashed value as `v` querystring. For example,
   * `/assets/image.png?v=abcd1234`. This allows for assets to be
   * heavily cached by setting the server's response header with
   * `Cache-Control: max-age=31536000, immutable`.
   */
  hashAssets?: 'querystring';
  /**
   * External stylesheets from `<link rel="stylesheet">` are instead inlined
   * into `<style>` elements. Defaults to `false`.
   */
  inlineExternalStyleSheets?: boolean;
  /**
   * Minify CSS content within `<style>` elements. Defaults to `true`.
   */
  minifyStyleElements?: boolean;
  /**
   * Minify JavaScript content within `<script>` elements. Defaults to `true`.
   */
  minifyScriptElements?: boolean;
  /**
   * Entire `document` should be static. This is useful for specific pages that
   * should be static, rather than the entire site. If the whole site should be static,
   * use the `staticSite` property on the prerender config instead. If only certain
   * components should be static then use `staticComponents` instead.
   */
  staticDocument?: boolean;
}

/**
 * v4 backwards compat
 * @deprecated - use PrerenderOptions instead
 */
export interface PrerenderHydrateOptions extends PrerenderOptions {}

export interface RobotsTxtOpts {
  urls: string[];
  sitemapUrl: string;
  baseUrl: string;
  dir: string;
}

export interface RobotsTxtResults {
  content: string;
  filePath: string;
  url: string;
}

export interface SitemapXmpOpts {
  urls: string[];
  baseUrl: string;
  dir: string;
}

export interface SitemapXmpResults {
  content: string;
  filePath: string;
  url: string;
}

/**
 * Common system used by the compiler. All file reads, writes, access, etc. will all use
 * this system. Additionally, throughout each build, the compiler will use an internal
 * in-memory file system as to prevent unnecessary fs reads and writes. At the end of each
 * build all actions the in-memory fs performed will be written to disk using this system.
 * A NodeJS based system will use APIs such as `fs` and `crypto`, and a web-based system
 * will use in-memory Maps and browser APIs. Either way, the compiler itself is unaware
 * of the actual platform it's being ran on top of.
 */
export interface CompilerSystem {
  name: 'node' | 'in-memory';
  version: string;
  events?: BuildEvents;
  details: SystemDetails;
  /**
   * Add a callback which will be ran when destroy() is called.
   */
  addDestroy(cb: () => void): void;
  /**
   * Always returns a boolean, does not throw.
   */
  access(p: string): Promise<boolean>;
  /**
   * SYNC! Always returns a boolean, does not throw.
   */
  accessSync(p: string): boolean;
  applyPrerenderGlobalPatch?(opts: { devServerHostUrl: string; window: any }): void;
  /**
   * Check npm for a newer Stencil version. Resolves a function that logs the result.
   */
  checkVersion(logger: Logger, currentVersion: string): Promise<() => void>;
  copy(copyTasks: Required<CopyTask>[], srcDir: string): Promise<CopyResults>;
  /**
   * Always returns a boolean if the files were copied or not. Does not throw.
   */
  copyFile(src: string, dst: string): Promise<boolean>;
  /**
   * Used to destroy any listeners, file watchers or child processes.
   */
  destroy(): Promise<void>;
  /**
   * Does not throw.
   */
  createDir(
    p: string,
    opts?: CompilerSystemCreateDirectoryOptions,
  ): Promise<CompilerSystemCreateDirectoryResults>;
  /**
   * SYNC! Does not throw.
   */
  createDirSync(
    p: string,
    opts?: CompilerSystemCreateDirectoryOptions,
  ): CompilerSystemCreateDirectoryResults;
  homeDir(): string;
  /**
   * Used to determine if the current context of the terminal is TTY.
   */
  isTTY(): boolean;
  /**
   * Each platform has a different way to dynamically import modules.
   */
  dynamicImport(p: string): Promise<any>;
  /**
   * Creates the worker controller for the current system.
   *
   * @param maxConcurrentWorkers the max number of concurrent workers to
   * support
   * @returns a worker controller appropriate for the current platform (node.js)
   */
  createWorkerController?(maxConcurrentWorkers: number): WorkerMainController;
  encodeToBase64(str: string): string;
  /**
   * process.exit()
   */
  exit(exitCode: number): Promise<void>;
  /**
   * Generates a sha1 digest encoded as HEX
   */
  generateContentHash(content: string | any, length?: number): Promise<string>;
  /**
   * Generates a sha1 digest encoded as HEX from a file path
   */
  generateFileHash(filePath: string | any, length?: number): Promise<string>;
  /**
   * Get the current directory.
   */
  getCurrentDirectory(): string;
  /**
   * The compiler's executing path.
   */
  getCompilerExecutingPath(): string;
  /**
   * Gets the absolute file path when for a dependency module.
   */
  getLocalModulePath(opts: { rootDir: string; moduleId: string; path: string }): string;
  /**
   * Gets the full url when requesting a dependency module to fetch from a CDN.
   */
  getRemoteModuleUrl(opts: { moduleId: string; path?: string; version?: string }): string;
  /**
   * Async glob task. Only available in NodeJS compiler system.
   */
  glob?(
    pattern: string,
    options: { cwd?: string; nodir?: boolean; [key: string]: any },
  ): Promise<string[]>;
  /**
   * The number of logical processors available to run threads on the user's computer (cpus).
   */
  hardwareConcurrency: number;
  /**
   * Tests if the path is a symbolic link or not. Always resolves a boolean. Does not throw.
   */
  isSymbolicLink(p: string): Promise<boolean>;
  lazyRequire?: LazyRequire;
  nextTick(cb: () => void): void;
  /**
   * Normalize file system path.
   */
  normalizePath(p: string): string;
  onProcessInterrupt(cb: () => void): void;
  platformPath: PlatformPath;
  /**
   * All return paths are full normalized paths, not just the basenames. Always returns an array, does not throw.
   */
  readDir(p: string): Promise<string[]>;
  /**
   * SYNC! All return paths are full normalized paths, not just the basenames. Always returns an array, does not throw.
   */
  readDirSync(p: string): string[];
  /**
   * Returns undefined if file is not found. Does not throw.
   */
  readFile(p: string): Promise<string>;
  readFile(p: string, encoding: 'utf8'): Promise<string>;
  readFile(p: string, encoding: 'binary'): Promise<any>;
  /**
   * SYNC! Returns undefined if file is not found. Does not throw.
   */
  readFileSync(p: string, encoding?: string): string;
  /**
   * Does not throw.
   */
  realpath(p: string): Promise<CompilerSystemRealpathResults>;
  /**
   * SYNC! Does not throw.
   */
  realpathSync(p: string): CompilerSystemRealpathResults;
  /**
   * Remove a callback which will be ran when destroy() is called.
   */
  removeDestroy(cb: () => void): void;
  /**
   * Rename old path to new path. Does not throw.
   */
  rename(oldPath: string, newPath: string): Promise<CompilerSystemRenameResults>;
  /**
   * Assigned by the compiler. Used by plugins (e.g. `@stencil/sass`) to resolve `~` imports.
   */
  resolveModuleId?(opts: ResolveModuleIdOptions): Promise<ResolveModuleIdResults>;
  resolvePath(p: string): string;
  /**
   * Does not throw.
   */
  removeDir(
    p: string,
    opts?: CompilerSystemRemoveDirectoryOptions,
  ): Promise<CompilerSystemRemoveDirectoryResults>;
  /**
   * SYNC! Does not throw.
   */
  removeDirSync(
    p: string,
    opts?: CompilerSystemRemoveDirectoryOptions,
  ): CompilerSystemRemoveDirectoryResults;
  /**
   * Does not throw.
   */
  removeFile(p: string): Promise<CompilerSystemRemoveFileResults>;
  /**
   * SYNC! Does not throw.
   */
  removeFileSync(p: string): CompilerSystemRemoveFileResults;
  setupCompiler?: (c: { ts: any }) => void;

  /**
   * Always returns an object. Does not throw. Check for "error" property if there's an error.
   */
  stat(p: string): Promise<CompilerFsStats>;
  /**
   * SYNC! Always returns an object. Does not throw. Check for "error" property if there's an error.
   */
  statSync(p: string): CompilerFsStats;
  tmpDirSync(): string;
  watchDirectory?(
    p: string,
    callback: CompilerFileWatcherCallback,
    recursive?: boolean,
  ): CompilerFileWatcher;

  /**
   * A `watchFile` implementation in order to hook into the rest of the {@link CompilerSystem} implementation that is
   * used when running Stencil's compiler in "watch mode".
   *
   * It is analogous to TypeScript's `watchFile`  implementation.
   *
   * Note, this function may be called for full builds of Stencil projects by the TypeScript compiler. It should not
   * assume that it will only be called in watch mode.
   *
   * This function should not perform any file watcher registration itself. Each `path` provided to it when called
   * should already have been registered as a file to watch.
   *
   * @param path the path to the file that is being watched
   * @param callback a callback to invoke when a file that is being watched has changed in some way
   * @returns an object with a method for unhooking the file watcher from the system
   */
  watchFile?(path: string, callback: CompilerFileWatcherCallback): CompilerFileWatcher;
  /**
   * How many milliseconds to wait after a change before calling watch callbacks.
   */
  watchTimeout?: number;
  /**
   * Does not throw.
   */
  writeFile(p: string, content: string): Promise<CompilerSystemWriteFileResults>;
  /**
   * SYNC! Does not throw.
   */
  writeFileSync(p: string, content: string): CompilerSystemWriteFileResults;
}

export interface TranspileOnlyResults {
  diagnostics: Diagnostic[];
  output: string;
  sourceMap: any;
}

export interface ParsedPath {
  root: string;
  dir: string;
  base: string;
  ext: string;
  name: string;
}

export interface PlatformPath {
  normalize(p: string): string;
  join(...paths: string[]): string;
  resolve(...pathSegments: string[]): string;
  isAbsolute(p: string): boolean;
  relative(from: string, to: string): string;
  dirname(p: string): string;
  basename(p: string, ext?: string): string;
  extname(p: string): string;
  parse(p: string): ParsedPath;
  sep: string;
  delimiter: string;
  posix: any;
  win32: any;
}

export interface CompilerDependency {
  name: string;
  version: string;
  main: string;
  resources?: string[];
}

export interface ResolveModuleIdOptions {
  moduleId: string;
  containingFile?: string;
  exts?: string[];
  packageFilter?: (pkg: any, pkgFile: string) => any;
}

export interface ResolveModuleIdResults {
  moduleId: string;
  resolveId: string;
  pkgData: { name: string; version: string; [key: string]: any };
  pkgDirPath: string;
}

/**
 * A controller which provides for communication and coordination between
 * threaded workers.
 */
export interface WorkerMainController<
  T extends Record<string, (...args: any[]) => Promise<any>> = Record<
    string,
    (...args: any[]) => Promise<any>
  >,
> {
  /**
   * Send a given set of arguments to a worker
   */
  send<K extends keyof T>(methodName: K, ...args: Parameters<T[K]>): ReturnType<T[K]>;
  /**
   * Handle a particular method
   *
   * @param name of the method to be passed to a worker
   * @returns a Promise wrapping the results
   */
  handler<K extends keyof T>(name: K): T[K];
  /**
   * Destroy the worker represented by this instance, rejecting all outstanding
   * tasks and killing the child process.
   */
  destroy(): void;
  /**
   * The current setting for the max number of workers
   */
  maxWorkers: number;
}

export interface CopyResults {
  diagnostics: Diagnostic[];
  filePaths: string[];
  dirPaths: string[];
}

export interface SystemDetails {
  cpuModel: string;
  freemem(): number;
  platform: 'darwin' | 'windows' | 'linux' | '';
  release: string;
  totalmem: number;
}

export interface BuildOnEvents {
  on(cb: (eventName: CompilerEventName, data: any) => void): BuildOnEventRemove;

  on(eventName: CompilerEventFileAdd, cb: (path: string) => void): BuildOnEventRemove;
  on(eventName: CompilerEventFileDelete, cb: (path: string) => void): BuildOnEventRemove;
  on(eventName: CompilerEventFileUpdate, cb: (path: string) => void): BuildOnEventRemove;

  on(eventName: CompilerEventDirAdd, cb: (path: string) => void): BuildOnEventRemove;
  on(eventName: CompilerEventDirDelete, cb: (path: string) => void): BuildOnEventRemove;

  on(
    eventName: CompilerEventBuildStart,
    cb: (buildStart: CompilerBuildStart) => void,
  ): BuildOnEventRemove;
  on(
    eventName: CompilerEventBuildFinish,
    cb: (buildResults: CompilerBuildResults) => void,
  ): BuildOnEventRemove;
  on(eventName: CompilerEventBuildLog, cb: (buildLog: BuildLog) => void): BuildOnEventRemove;
  on(eventName: CompilerEventBuildNoChange, cb: () => void): BuildOnEventRemove;
}

export interface BuildEmitEvents {
  emit(eventName: CompilerEventName, path: string): void;
  emit(eventName: CompilerEventFileAdd, path: string): void;
  emit(eventName: CompilerEventFileDelete, path: string): void;
  emit(eventName: CompilerEventFileUpdate, path: string): void;

  emit(eventName: CompilerEventDirAdd, path: string): void;
  emit(eventName: CompilerEventDirDelete, path: string): void;

  emit(eventName: CompilerEventBuildStart, buildStart: CompilerBuildStart): void;
  emit(eventName: CompilerEventBuildFinish, buildResults: CompilerBuildResults): void;
  emit(eventName: CompilerEventBuildNoChange, buildNoChange: BuildNoChangeResults): void;
  emit(eventName: CompilerEventBuildLog, buildLog: BuildLog): void;

  emit(eventName: CompilerEventFsChange, fsWatchResults: FsWatchResults): void;
}

export interface FsWatchResults {
  dirsAdded: string[];
  dirsDeleted: string[];
  filesUpdated: string[];
  filesAdded: string[];
  filesDeleted: string[];
}

export interface BuildLog {
  buildId: number;
  messages: string[];
  progress: number;
}

export interface BuildNoChangeResults {
  buildId: number;
  noChange: boolean;
}

export interface CompilerBuildResults {
  buildId: number;
  componentGraph?: BuildResultsComponentGraph;
  components: ComponentCompilerMeta[];
  cssOnlyComponents: ComponentCompilerMeta[];
  diagnostics: Diagnostic[];
  dirsAdded: string[];
  dirsDeleted: string[];
  duration: number;
  filesAdded: string[];
  filesChanged: string[];
  filesDeleted: string[];
  filesUpdated: string[];
  hasError: boolean;
  hasSuccessfulBuild: boolean;
  hmr?: HotModuleReplacement;
  ssrAppFilePath?: string;
  isRebuild: boolean;
  namespace: string;
  fsNamespace: string;
  outputs: BuildOutput[];
  /**
   * Absolute paths to every global stylesheet, in cascade order: each `global-style` output
   * target's compiled CSS in the order those targets are declared in `config.outputTargets` - or,
   * with none configured, the generated `{fsNamespace}.css` holding Stencil's auto-placed CSS (when
   * emitted). Unlike `outputs`, which groups files by type and sorts them alphabetically, this
   * preserves author-intended order for consumers like the dev-server's auto-generated component
   * preview.
   */
  globalStyleFiles: string[];
  rootDir: string;
  srcDir: string;
  timestamp: string;
}

export interface BuildResultsComponentGraph {
  [scopeId: string]: string[];
}

export interface BuildOutput {
  type: string;
  files: string[];
}

export interface HotModuleReplacement {
  componentsUpdated?: string[];
  excludeHmr?: string[];
  externalStylesUpdated?: string[];
  globalStylesUpdated?: HmrGlobalStyleUpdate[];
  imagesUpdated?: string[];
  indexHtmlUpdated?: boolean;
  inlineStylesUpdated?: HmrStyleUpdate[];
  reloadStrategy: PageReloadStrategy;
  scriptsAdded?: string[];
  scriptsDeleted?: string[];
  serviceWorkerUpdated?: boolean;
  versionId?: string;
}

export interface HmrStyleUpdate {
  styleId: string;
  styleTag: string;
  styleText: string;
}

/**
 * A live-reload update for a `global-style` output target's CSS. Applied on
 * the client by matching `fileName` against the `<link>` that loads it and
 * inserting/updating an adjacent `<style>` override
 */
export interface HmrGlobalStyleUpdate {
  fileName: string;
  styleText: string;
}

export type BuildOnEventRemove = () => boolean;

export interface BuildEvents extends BuildOnEvents, BuildEmitEvents {
  unsubscribeAll(): void;
}

export interface CompilerBuildStart {
  buildId: number;
  timestamp: string;
}

/**
 * A type describing a function to call when an event is emitted by a file watcher
 * @param fileName the path of the file tied to event
 * @param eventKind a variant describing the type of event that was emitter (added, edited, etc.)
 */
export type CompilerFileWatcherCallback = (
  fileName: string,
  eventKind: CompilerFileWatcherEvent,
) => void;

/**
 * A type describing the different types of events that Stencil expects may happen when a file being watched is altered
 * in some way
 */
export type CompilerFileWatcherEvent =
  | CompilerEventFileAdd
  | CompilerEventFileDelete
  | CompilerEventFileUpdate
  | CompilerEventDirAdd
  | CompilerEventDirDelete;

export type CompilerEventName =
  | CompilerEventFsChange
  | CompilerEventFileUpdate
  | CompilerEventFileAdd
  | CompilerEventFileDelete
  | CompilerEventDirAdd
  | CompilerEventDirDelete
  | CompilerEventBuildStart
  | CompilerEventBuildFinish
  | CompilerEventBuildNoChange
  | CompilerEventBuildLog;

export type CompilerEventFsChange = 'fsChange';
export type CompilerEventFileUpdate = 'fileUpdate';
export type CompilerEventFileAdd = 'fileAdd';
export type CompilerEventFileDelete = 'fileDelete';
export type CompilerEventDirAdd = 'dirAdd';
export type CompilerEventDirDelete = 'dirDelete';
export type CompilerEventBuildStart = 'buildStart';
export type CompilerEventBuildFinish = 'buildFinish';
export type CompilerEventBuildLog = 'buildLog';
export type CompilerEventBuildNoChange = 'buildNoChange';

export interface CompilerFileWatcher {
  close(): void | Promise<void>;
}

export interface CompilerFsStats {
  /**
   * If it's a directory. `false` if there was an error.
   */
  isDirectory: boolean;
  /**
   * If it's a file. `false` if there was an error.
   */
  isFile: boolean;
  /**
   * If it's a symlink. `false` if there was an error.
   */
  isSymbolicLink: boolean;
  /**
   * The size of the file in bytes. `0` for directories or if there was an error.
   */
  size: number;
  /**
   * The timestamp indicating the last time this file was modified expressed in milliseconds since the POSIX Epoch.
   */
  mtimeMs?: number;
  /**
   * Error if there was one, otherwise `null`. `stat` and `statSync` do not throw errors but always returns this interface.
   */
  error: any;
}

export interface CompilerSystemCreateDirectoryOptions {
  /**
   * Indicates whether parent directories should be created.
   * @default false
   */
  recursive?: boolean;
  /**
   * A file mode. If a string is passed, it is parsed as an octal integer. If not specified
   * @default 0o777.
   */
  mode?: number;
}

export interface CompilerSystemCreateDirectoryResults {
  basename: string;
  dirname: string;
  path: string;
  newDirs: string[];
  error: any;
}

export interface CompilerSystemRemoveDirectoryOptions {
  /**
   * Indicates whether child files and subdirectories should be removed.
   * @default false
   */
  recursive?: boolean;
}

export interface CompilerSystemRemoveDirectoryResults {
  basename: string;
  dirname: string;
  path: string;
  removedDirs: string[];
  removedFiles: string[];
  error: any;
}

export interface CompilerSystemRenameResults extends CompilerSystemRenamedPath {
  renamed: CompilerSystemRenamedPath[];
  oldDirs: string[];
  oldFiles: string[];
  newDirs: string[];
  newFiles: string[];
  error: any;
}

export interface CompilerSystemRenamedPath {
  oldPath: string;
  newPath: string;
  isFile: boolean;
  isDirectory: boolean;
}

export interface CompilerSystemRealpathResults {
  path: string;
  error: any;
}

export interface CompilerSystemRemoveFileResults {
  basename: string;
  dirname: string;
  path: string;
  error: any;
}

export interface CompilerSystemWriteFileResults {
  path: string;
  error: any;
}

export interface Credentials {
  key: string;
  cert: string;
}

export interface ConfigBundle {
  components: string[];
}

/**
 * A file and/or directory copy operation that may be specified as part of
 * certain output targets for Stencil (in particular `loader-bundle`,
 * `standalone`, and `www`).
 */
export interface CopyTask {
  /**
   * The source file path for a copy operation. This may be an absolute or
   * relative path to a directory or a file, and may also include a glob
   * pattern.
   *
   * If the path is a relative path it will be treated as relative to
   * `Config.srcDir`.
   */
  src: string;
  /**
   * An optional destination file path for a copy operation. This may be an
   * absolute or relative path.
   *
   * If relative, this will be treated as relative to the output directory for
   * the output target for which this copy operation is configured.
   */
  dest?: string;
  /**
   * Additional glob patterns to exclude from the copy operation, merged with
   * the built-in defaults: `__mocks__`, `__fixtures__`, `dist`, hidden dirs,
   * `.ds_store`, `.gitignore`, `desktop.ini`, `thumbs.db`. For a directory
   * `src`, patterns match paths relative to that directory; an explicitly
   * named `src` file is never ignored.
   */
  ignore?: string[];
  /**
   * Whether or not Stencil should issue warnings if it cannot find the
   * specified source files or directories. Defaults to `false`.
   *
   * To receive warnings if a copy task source can't be found set this to
   * `true`.
   */
  warn?: boolean;
  /**
   * Whether or not directory structure should be preserved when copying files
   * from a source directory. Defaults to `true` if no `dest` path is supplied,
   * else it defaults to `false`.
   *
   * If this is set to `false`, all the files from a source directory will be
   * copied directly to the destination directory, but if it's set to `true` they
   * will be copied to a new directory inside the destination directory with
   * the same name as their original source directory.
   *
   * So if, for instance, `src` is set to `"images"` and `keepDirStructure` is
   * set to `true` the copy task will then produce the following directory
   * structure:
   *
   * ```
   * images
   * └── foo.png
   * dist
   * └── images
   *     └── foo.png
   * ```
   *
   * Conversely if `keepDirStructure` is set to `false` then files in `images/`
   * will be copied to `dist` without first creating a new subdirectory,
   * resulting in the following directory structure:
   *
   * ```
   * images
   * └── foo.png
   * dist
   * └── foo.png
   * ```
   *
   * If a `dest` path is supplied then `keepDirStructure`
   * will default to `false`, so that Stencil will write the
   * copied files directly into the `dest` directory without creating a new
   * subdirectory. This behavior can be overridden by setting
   * `keepDirStructure` to `true`.
   */
  keepDirStructure?: boolean;
}

/**
 * Configuration for generating documentation from Stencil components.
 */
export interface StencilDocsConfig {
  /**
   * Options for processing and rendering Markdown documentation files.
   */
  markdown?: {
    /**
     * Styling for how the target component will be represented within documentation (e.g., in component diagrams).
     */
    targetComponent?: {
      /**
       * Background color used for nodes representing the component in diagrams (e.g., Mermaid graphs).
       * Use standard color names or hex codes.
       * @example '#f0f0f0' (light gray)
       */
      background?: string;

      /**
       * Text color used within nodes representing the component in diagrams (e.g., Mermaid graphs).
       * Use standard color names or hex codes.
       * @example '#333' (dark gray)
       */
      textColor?: string;
    };
  };
}

/** Options for rolldown's built-in module resolver, passed directly to rolldown's `resolve` input option. */
export type NodeResolveConfig = NonNullable<RolldownInputOptions['resolve']>;

export interface RolldownConfig {
  treeshake?: boolean;
  external?:
    | (string | RegExp)[]
    | string
    | RegExp
    | ((
        source: string,
        importer: string | undefined,
        isResolved: boolean,
      ) => boolean | null | undefined);
}

/**
 * This sets the log level hierarchy for our terminal logger, ranging from
 * most to least verbose.
 *
 * Ordering the levels like this lets us easily check whether we should log a
 * message at a given time. For instance, if the log level is set to `'warn'`,
 * then anything passed to the logger with level `'warn'` or `'error'` should
 * be logged, but we should _not_ log anything with level `'info'` or `'debug'`.
 *
 * If we have a current log level `currentLevel` and a message with level
 * `msgLevel` is passed to the logger, we can determine whether or not we should
 * log it by checking if the log level on the message is further up or at the
 * same level in the hierarchy than `currentLevel`, like so:
 *
 * ```ts
 * LOG_LEVELS.indexOf(msgLevel) >= LOG_LEVELS.indexOf(currentLevel)
 * ```
 *
 * NOTE: for the reasons described above, do not change the order of the entries
 * in this array without good reason!
 */
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

/**
 * Abstract interface representing a logger with the capability to accept log
 * messages at various levels (debug, info, warn, and error), set colors, log
 * time spans, print diagnostic messages, and more.
 *
 * A Node.js-specific implementation of this interface is used when Stencil is
 * building and compiling a project.
 */
export interface Logger {
  enableColors: (useColors: boolean) => void;
  setLevel: (level: LogLevel) => void;
  getLevel: () => LogLevel;
  debug: (...msg: any[]) => void;
  info: (...msg: any[]) => void;
  warn: (...msg: any[]) => void;
  error: (...msg: any[]) => void;
  createTimeSpan: (startMsg: string, debug?: boolean, appendTo?: string[]) => LoggerTimeSpan;
  printDiagnostics: (diagnostics: Diagnostic[], cwd?: string) => void;
  red: (msg: string) => string;
  green: (msg: string) => string;
  yellow: (msg: string) => string;
  blue: (msg: string) => string;
  magenta: (msg: string) => string;
  cyan: (msg: string) => string;
  gray: (msg: string) => string;
  bold: (msg: string) => string;
  dim: (msg: string) => string;
  bgRed: (msg: string) => string;
  emoji: (e: string) => string;
  setLogFilePath?: (p: string) => void;
  writeLogs?: (append: boolean) => void;
  createLineUpdater?: () => Promise<LoggerLineUpdater>;
}

export interface LoggerLineUpdater {
  update(text: string): Promise<void>;
  stop(): Promise<void>;
}

export interface LoggerTimeSpan {
  duration(): number;
  finish(finishedMsg: string, color?: string, bold?: boolean, newLineSuffix?: boolean): number;
}

/**
 * Output target for generating lazy-loaded component bundles with a loader infrastructure.
 * This creates an optimized distribution for CDN usage and applications that benefit from
 * lazy-loading components on demand.
 *
 * Formerly known as 'dist' in v4.
 *
 * @example
 * ```typescript
 * {
 *   type: 'loader-bundle',
 *   dir: 'dist/loader-bundle'
 * }
 * ```
 */
export interface OutputTargetLoaderBundle extends OutputTargetBaseNext {
  type: 'loader-bundle';

  /**
   * Directory where lazy-loaded bundles will be written.
   * @default '' (root of output directory)
   */
  buildDir?: string;

  copy?: CopyTask[];
  empty?: boolean;

  /**
   * Whether to generate CommonJS (CJS) bundles.
   *
   * When `true`, generates CJS output in `cjs/` subdirectory.
   * When `false` (default in v5+), only ESM bundles are generated.
   *
   * @default false
   */
  cjs?: boolean;

  /**
   * Custom path for the loader directory; files you can import
   * in an initiation script within your application to register all your components for
   * lazy loading.
   *
   * @default 'loader' (relative to output directory). Not written with `generateExportMaps`
   * (its `./loader` export points at `esm/loader.js`) unless set explicitly.
   */
  loaderPath?: string;

  /**
   * Hash the filenames of generated chunks based on their content.
   * Enables forever-caching of CDN-served bundles.
   *
   * @default true in production, false in dev mode
   */
  hashFileNames?: boolean;

  /**
   * Number of characters to use for the content hash in filenames.
   *
   * @default 8
   */
  hashedFileNameLength?: number;

  /**
   * When `true`, marks `@stencil/core` as an external dependency in the bundler (ESM/CJS)
   * distribution output. Consumers must provide `@stencil/core` themselves.
   *
   * Has no effect on the browser/CDN build - the runtime is always bundled there.
   *
   * @default false
   */
  externalRuntime?: boolean;
}

/**
 * Output target for generating Stencil component source for downstream re-bundling.
 * This output contains transpiled source code, component metadata, and configuration
 * that downstream Stencil projects can re-compile and bundle.
 *
 * Formerly 'dist-collection' sub-output in v4, now a first-class output target in v5.
 *
 * In production builds, this output is auto-generated unless explicitly configured.
 *
 * @example
 * ```typescript
 * {
 *   type: 'collection',
 *   dir: 'dist/collection',
 *   transformAliasedImportPaths: true
 * }
 * ```
 */
export interface OutputTargetCollection extends OutputTargetBaseNext {
  type: 'collection';
  empty?: boolean;

  /**
   * When `true` this flag will transform aliased import paths defined in
   * a project's `tsconfig.json` to relative import paths in the compiled output.
   *
   * Paths will be left in aliased format if `false`. Defaults to `true`.
   *
   * @example
   * // tsconfig.json
   * {
   *   paths: {
   *     "@utils/*": ['/src/utils/*']
   *   }
   * }
   *
   * // Source file
   * import * as dateUtils from '@utils/date-utils';
   * // Output file
   * import * as dateUtils from '../utils/date-utils';
   */
  transformAliasedImportPaths?: boolean | null;
}

/**
 * Output target for generating TypeScript type definitions (.d.ts files).
 *
 * Formerly a sub-output of 'dist' and 'dist-custom-elements' in v4,
 * now a first-class output target in v5 that can be shared across multiple outputs.
 *
 * In production builds, this output is auto-generated unless explicitly configured.
 *
 * @example
 * ```typescript
 * {
 *   type: 'types',
 *   dir: 'dist/types'
 * }
 * ```
 */
export interface OutputTargetTypes extends OutputTargetBaseNext {
  type: 'types';
  empty?: boolean;
}

export interface OutputTargetDistLazy extends OutputTargetBase {
  type: 'dist-lazy';

  dir?: string;
  esmDir?: string;
  cjsDir?: string;
  isBrowserBuild?: boolean;

  esmIndexFile?: string;
  cjsIndexFile?: string;
  loaderDir?: string;
  typesDir?: string;
  empty?: boolean;

  /** Inherited from parent output target (loader-bundle or www). Only meaningful for browser builds. */
  hashFileNames?: boolean;
  /** Inherited from parent output target (loader-bundle or www). */
  hashedFileNameLength?: number;
  /** Inherited from loader-bundle. When true, @stencil/core is external in this bundler output. */
  externalRuntime?: boolean;
}

/**
 * Output target for global styles.
 * Generates a CSS file from an input stylesheet.
 *
 * Can be configured in two ways:
 * 1. **Implicit** (backwards compat): Set `globalStyle` in the config and this output is auto-generated
 * 2. **Explicit**: Define this output target with an `input` property
 *
 * Multiple `global-style` outputs are supported for building separate CSS bundles.
 *
 * @example
 * ```typescript
 * // Explicit configuration with custom input/output
 * {
 *   type: 'global-style',
 *   input: './src/theme.css',
 *   fileName: 'theme.css',
 *   dir: 'dist/assets',
 *   copyToLoaderBrowser: false
 * }
 * ```
 */
export interface OutputTargetGlobalStyle extends OutputTargetBaseNext {
  type: 'global-style';

  /**
   * Path to the input CSS file to compile.
   * When specified, this takes precedence over the `globalStyle` config option.
   *
   * If neither `input` nor `globalStyle` config is set, no CSS will be built.
   */
  input?: string;

  /**
   * Output filename for the compiled CSS.
   * @default '{namespace}.css' when using globalStyle config, or basename of input file with a `.css` extension
   */
  fileName?: string;

  /**
   * When `true`, also copies the global style CSS to the loader-bundle browser directory
   * for backwards compatibility with existing CDN consumers who have hardcoded CSS paths.
   *
   * @default true
   */
  copyToLoaderBrowser?: boolean;

  /**
   * Controls whether this global stylesheet is injected into component shadow DOMs
   * as a constructable stylesheet at runtime.
   *
   * - `'none'`: Don't inject - stylesheet must be loaded externally (e.g., via `<link>`)
   * - `'client'`: Inject only in client builds, not SSR (reduces SSR output size)
   * - `'all'`: Inject in both client and SSR builds
   *
   * @default 'client' when the stylesheet comes from `globalStyle` (or an auto-detected `src/global.*`), 'none' when `input` is set
   */
  inject?: 'none' | 'client' | 'all';
}

/**
 * Output target for component assets.
 * Copies all component `assetsDirs` to a unified location.
 *
 * auto-generated when components have `assetsDirs` unless explicitly configured.
 * The output is placed in `dist/assets/` by default and is available to all distribution strategies.
 *
 * @example
 * ```typescript
 * {
 *   type: 'assets',
 *   dir: 'dist/assets'
 * }
 * ```
 */
export interface OutputTargetAssets extends OutputTargetBaseNext {
  type: 'assets';
}

/**
 * Output target for server-side rendering (SSR) and hydration.
 * Generates a script that can be used for SSR and static site generation (prerendering).
 *
 * Formerly known as 'dist-hydrate-script' in v4.
 *
 * @example
 * ```typescript
 * {
 *   type: 'ssr',
 *   dir: 'dist/ssr',
 *   minify: true
 * }
 * ```
 */
export interface OutputTargetSsr extends OutputTargetBase {
  type: 'ssr';
  dir?: string;

  /**
   * Module IDs that should not be bundled into the script. Defaults to none, so the output
   * runs in any runtime. Externalizing a Node.js built-in ties the output to Node.js.
   */
  external?: string[];
  empty?: boolean;
  minify?: boolean;

  /**
   * Whether to generate CommonJS (CJS) bundles.
   *
   * When `true`, generates CJS output as `index.cjs` alongside ESM `index.js`.
   * When `false` (default in v5+), only ESM bundles are generated.
   *
   * @default false
   */
  cjs?: boolean;
}

/**
 * Compiles the SSR hydrate app to a WASM plugin (via `extism-js`/QuickJS-ng) that can run
 * outside of Node
 */
export interface OutputTargetSsrWasm extends OutputTargetBase {
  type: 'ssr-wasm';
  /** Output directory. @default 'dist/ssr-wasm' */
  dir?: string;
  empty?: boolean;
  minify?: boolean;
}

export interface OutputTargetCustom extends OutputTargetBase {
  type: 'custom';
  name: string;
  /**
   * Indicate when the output target should be executed.
   *
   * - `"onBuildOnly"`: Executed only when `stencil build` is called without `--watch`.
   * - `"always"`: Executed on every build, including in `watch` mode.
   *
   * Defaults to "always".
   */
  taskShouldRun?: 'onBuildOnly' | 'always';
  validate?: (config: Config, diagnostics: Diagnostic[]) => void;
  generator: (
    config: Config,
    compilerCtx: CompilerCtx,
    buildCtx: BuildCtx,
    docs: JsonDocs,
  ) => Promise<void>;
  copy?: CopyTask[];
}

/**
 * Output target for generating [custom data](https://github.com/microsoft/vscode-custom-data) for VS Code as a JSON
 * file.
 */
export interface OutputTargetDocsVscode extends OutputTargetBase {
  /**
   * Designates this output target to be used for generating VS Code custom data.
   * @see OutputTargetBase#type
   */
  type: 'docs-vscode';
  /**
   * The location on disk to write the JSON file.
   */
  file: string;
  /**
   * A base URL to find the source code of the component(s) described in the JSON file.
   */
  sourceCodeBaseUrl?: string;
}

export interface OutputTargetDocsReadme extends OutputTargetBase {
  type: 'docs-readme';
  /**
   * The root directory where README files should be written
   *
   * defaults to {@link Config.srcDir}
   */
  dir?: string;
  dependencies?: boolean;
  /**
   * Controls how READMEs are written to the destination directory.
   *
   * - `true`: Always overwrite the destination README with the full content.
   * - `false` (default): Only update the autogenerated content, preserving existing custom content above it.
   * - `'if-missing'`: Write the full README only if no file exists at the destination.
   *
   * This option enables workflows requiring consistent, idempotent output across builds,
   * and supports setups where custom documentation may need to coexist or vary between environments.
   */
  overwriteExisting?: boolean | 'if-missing';
  footer?: string;
  strict?: boolean;
  /**
   * Add extra columns to the generated Properties/Events tables, e.g. to
   * surface custom JSDoc tags as a column of their own.
   */
  customColumns?: {
    props?: DocsReadmeCustomColumn<JsonDocsProp>[];
    events?: DocsReadmeCustomColumn<JsonDocsEvent>[];
  };
}

/**
 * A custom column to render in a `docs-readme` Properties/Events table.
 * `content` is invoked once per row.
 */
export interface DocsReadmeCustomColumn<T> {
  header: string;
  content: (member: T, cmp: JsonDocsComponent) => string;
}

export interface OutputTargetDocsJson extends OutputTargetBase {
  type: 'docs-json';

  file: string;
  /**
   * Set an optional file path where Stencil should write a `d.ts` file to disk
   * at build-time containing type declarations for {@link JsonDocs} and related
   * interfaces. If this is omitted or set to `null` Stencil will not write such
   * a file.
   */
  typesFile?: string | null;
  strict?: boolean;
  /**
   * An optional file path pointing to a public type library which should be
   * included and documented in the same way as other types which are included
   * in this output target.
   *
   * This could be useful if, for instance, there are some important interfaces
   * used in a few places in a Stencil project which don't form part of the
   * public API for any of the project's components. Such interfaces will not
   * be included in the `docs-json` output by default, but if they're declared
   * and exported from a 'supplemental' file designated with this property then
   * they'll be included in the output, facilitating their documentation.
   */
  supplementalPublicTypes?: string;
}

export interface OutputTargetDocsCustomElementsManifest extends OutputTargetBase {
  type: 'docs-custom-elements-manifest';

  /**
   * The file path where the custom-elements.json manifest will be written.
   * Defaults to 'dist/custom-elements.json'.
   *
   * The `customElements` field of the project's `package.json` is set to this path.
   */
  file?: string;
  strict?: boolean;
}

export interface OutputTargetDocsCustom extends OutputTargetBase {
  type: 'docs-custom';

  generator: (docs: JsonDocs, config: Config) => void | Promise<void>;
  strict?: boolean;
}

/**
 * Output target for generating an [Agent Skill](https://agentskills.io)
 * (`SKILL.md` + per-component reference files) describing a component
 * library, so AI coding agents can consume its API and usage examples
 * directly.
 */
export interface OutputTargetDocsAgentSkill extends OutputTargetBase {
  type: 'docs-agent-skill';

  /**
   * The root directory where the skill (`SKILL.md` + `components/*.md`) is written.
   *
   * defaults to `dist/skill`
   */
  dir?: string;
  /**
   * The skill's name, used in the `SKILL.md` frontmatter.
   *
   * Defaults to {@link Config.namespace}, lowercased, with anything other than letters and numbers replaced by `-`.
   */
  name?: string;
  /**
   * The skill's description, used in the `SKILL.md` frontmatter - this is the
   * text agents use to decide when to load the skill.
   *
   * Defaults to an auto-generated sentence built from the project's
   * {@link JsonDocs.usage} (if present) or its component tags.
   */
  description?: string;
}

export interface OutputTargetStats extends OutputTargetBase {
  type: 'stats';

  file?: string;
}

export interface OutputTargetBaseNext extends OutputTargetBase {
  dir?: string;
}

/**
 * The collection of valid export behaviors.
 * Used to generate a type for typed configs as well as output target validation
 * for the `standalone` output target.
 *
 * Adding a value to this const array will automatically add it as a valid option on the
 * output target configuration for `customElementsExportBehavior`.
 *
 * - `default`: No additional export or definition behavior will happen.
 * - `auto-define-custom-elements`: Enables the auto-definition of a component and its children (recursively) in the custom elements registry. This
 * functionality allows consumers to bypass the explicit call to define a component, its children, its children's
 * children, etc. Users of this flag should be aware that enabling this functionality may increase bundle size.
 * - `bundle`: A `defineCustomElements` function will be exported from the distribution directory.
 * - `single-export-module`: All components will be re-exported from the specified directory's root `index.js` file.
 */
export const CustomElementsExportBehaviorOptions = [
  'default',
  'auto-define-custom-elements',
  'bundle',
  'single-export-module',
] as const;

/**
 * This type is auto-generated based on the values in `CustomElementsExportBehaviorOptions` array.
 * This is used on the output target config for intellisense in typed configs.
 */
export type CustomElementsExportBehavior = (typeof CustomElementsExportBehaviorOptions)[number];

/**
 * Output target for generating standalone component modules.
 * Each component is output as an individual ES module that can be directly imported.
 *
 * This output target is ideal for npm consumption and tree-shaking, as consumers
 * can import only the components they need.
 *
 * Formerly known as 'dist-custom-elements' in v4.
 *
 * @example
 * ```typescript
 * {
 *   type: 'standalone',
 *   dir: 'dist/standalone',
 *   externalRuntime: true,
 *   autoLoader: true
 * }
 * ```
 */
export interface OutputTargetStandalone extends OutputTargetBaseNext {
  type: 'standalone';
  empty?: boolean;

  /**
   * When `true`, all `@stencil/core/*` module references are treated as external
   * during bundling rather than being included in the generated output.
   *
   * @default false
   */
  externalRuntime?: boolean;

  copy?: CopyTask[];
  includeGlobalScripts?: boolean;
  minify?: boolean;

  /**
   * Define the export/definition behavior for the output target's generated output.
   * This controls if/how custom elements will be defined or where components will be exported from.
   * If omitted, no auto-definition behavior or re-exporting will happen.
   */
  customElementsExportBehavior?: CustomElementsExportBehavior;

  /**
   * Generate an auto-loader script that uses MutationObserver to lazily load
   * and define custom elements as they appear in the DOM.
   *
   * @default true
   *
   * When set to `true`, generates a `loader.js` file that auto-starts on import.
   * Can also be configured with an object for more control:
   * - `fileName`: Custom filename for the loader (default: 'loader.js')
   * - `autoStart`: Whether to auto-start the loader on import (default: true)
   *
   * @example
   * ```typescript
   * // Simple usage
   * autoLoader: true
   *
   * // With options
   * autoLoader: {
   *   fileName: 'my-loader.js',
   *   autoStart: false
   * }
   * ```
   */
  autoLoader?:
    | boolean
    | {
        /**
         * Custom filename for the generated loader script.
         * @default 'loader.js'
         */
        fileName?: string;
        /**
         * Whether to automatically start the loader when the script is imported.
         * If false, you must call `start()` manually.
         * @default true
         */
        autoStart?: boolean;
      };
}

/**
 * The base type for output targets. All output targets should extend this base type.
 */
export interface OutputTargetBase {
  /**
   * A unique string to differentiate one output target from another
   */
  type: string;

  /**
   * When `true`, this output target will be skipped during development builds (`--dev`).
   * This improves dev build times by not generating production-only artifacts.
   *
   * Defaults vary by output target type:
   * - `loader-bundle`: `true` (skips the npm distribution files; the browser bundle always builds)
   * - `standalone`: `true` if `loader-bundle` is also configured, otherwise `false`
   * - `types`, `collection`, `ssr-wasm`: `true` (skips in dev)
   * - `assets`, `global-style`: `false` (always runs)
   * - `ssr`: `true` (skips in dev, unless `devServer.ssr` is enabled)
   * - `docs-*`: `true` (skips in dev)
   * - `custom`: `true` (skips in dev)
   * - `www`, `copy`, `stats`: `false` (always runs)
   */
  skipInDev?: boolean;
}

export type OutputTargetBuild = OutputTargetCollection | OutputTargetDistLazy;

export interface OutputTargetCopy extends OutputTargetBase {
  type: 'copy';

  dir: string;
  copy?: CopyTask[];
}

export interface OutputTargetWww extends OutputTargetBase {
  /**
   * Webapp output target.
   */
  type: 'www';

  /**
   * Choose how components are bundled for the www output.
   *
   * - `'loader'` (default): Uses the loader-bundle architecture with chunk
   *   splitting and a loader infrastructure. Best for production apps with many
   *   components where you want optimal loading performance.
   *
   * - `'standalone'`: Uses standalone component modules with an auto-loader that
   *   uses MutationObserver to dynamically import components as they appear in
   *   the DOM. Simpler architecture, easier debugging, one module per component.
   *
   * Default: `'loader'`
   */
  bundleMode?: 'loader' | 'standalone';

  /**
   * The directory to write the app's JavaScript and CSS build
   * files to. The default is to place this directory as a child
   * to the `dir` config. Default: `build`
   */
  buildDir?: string;

  /**
   * The directory to write the entire application to.
   * Note, the `buildDir` is where the app's JavaScript and CSS build
   * files are written. Default: `www`
   */
  dir?: string;

  /**
   * Empty the build directory of all files and directories on first build.
   * Default: `true`
   */
  empty?: boolean;

  /**
   * The default index html file of the app, commonly found at the
   * root of the `src` directory.
   * Default: `index.html`
   */
  indexHtml?: string;

  /**
   * The copy config is an array of objects that defines any files or folders that should
   * be copied over to the build directory.
   *
   * Each object in the array must include a src property which can be either an absolute path,
   * a relative path or a glob pattern. The config can also provide an optional dest property
   * which can be either an absolute path or a path relative to the build directory.
   * Also note that any files within src/assets are automatically copied to www/assets for convenience.
   *
   * In the copy config below, it will copy the entire directory from src/docs-content over to www/docs-content.
   */
  copy?: CopyTask[];

  /**
   * The base url of the app, it's required during prerendering to be the absolute path
   * of your app, such as: `https://my.app.com/app`.
   *
   * Default: `/`
   */
  baseUrl?: string;

  /**
   * Path to an external node module which has exports of the prerender config object.
   * ```
   * module.exports = {
   *   afterSsr(document, url) {
   *     document.title = `URL: ${url.href}`;
   *   }
   * }
   * ```
   */
  prerenderConfig?: string;

  /**
   * Service worker config for production builds. In development mode, a script
   * to deregister existing service workers is always injected. Defaults to
   * `null` (disabled). Set to `true` to enable with default settings, or provide
   * a config object for custom settings.
   */
  serviceWorker?: ServiceWorkerConfig | true | null;
  appDir?: string;

  /**
   * Hash the filenames of generated chunks based on their content.
   * Enables forever-caching of CDN-served bundles.
   *
   * @default true in production, false in dev mode
   */
  hashFileNames?: boolean;

  /**
   * Number of characters to use for the content hash in filenames.
   *
   * @default 8
   */
  hashedFileNameLength?: number;
}

export type OutputTarget =
  | OutputTargetCopy
  | OutputTargetCustom
  // v5 output targets
  | OutputTargetLoaderBundle
  | OutputTargetStandalone
  | OutputTargetSsr
  | OutputTargetSsrWasm
  | OutputTargetCollection
  | OutputTargetTypes
  | OutputTargetGlobalStyle
  | OutputTargetAssets
  // Internal output targets (auto-generated, not user-configurable)
  | OutputTargetDistLazy
  // Docs output targets
  | OutputTargetDocsJson
  | OutputTargetDocsCustom
  | OutputTargetDocsReadme
  | OutputTargetDocsVscode
  | OutputTargetDocsCustomElementsManifest
  | OutputTargetDocsAgentSkill
  // Other output targets
  | OutputTargetWww
  | OutputTargetStats;

/**
 * A post-validation form of {@link OutputTargetWww} where `serviceWorker`
 * has been normalized - `true` is resolved to a {@link ServiceWorkerConfig}.
 */
export type ValidatedOutputTargetWww = Omit<OutputTargetWww, 'serviceWorker'> & {
  serviceWorker?: ServiceWorkerConfig | null;
};

/**
 * Our custom configuration interface for generated caching Service Workers
 * using the Workbox library (see https://developer.chrome.com/docs/workbox/).
 *
 * Although we are using Workbox we are unfortunately unable to depend on the
 * published types for the library because they must be compiled using the
 * `webworker` lib for TypeScript, which cannot be used at the same time as
 * the `dom` lib. So as a workaround we maintain our own interface here. See
 * here to refer to the published version:
 * https://github.com/DefinitelyTyped/DefinitelyTyped/blob/c7b4dadae5b320ad1311a8f82242b8f2f41b7b8c/types/workbox-build/generate-sw.d.ts#L3
 */
export interface ServiceWorkerConfig {
  // https://developers.google.com/web/tools/workbox/modules/workbox-build#full_generatesw_config
  unregister?: boolean;

  swDest?: string;
  swSrc?: string;
  globPatterns?: string[];
  globDirectory?: string | string[];
  globIgnores?: string | string[];
  templatedUrls?: any;
  maximumFileSizeToCacheInBytes?: number;
  manifestTransforms?: any;
  modifyUrlPrefix?: any;
  dontCacheBustURLsMatching?: RegExp;
  navigateFallback?: string;
  navigateFallbackWhitelist?: RegExp[];
  navigateFallbackBlacklist?: RegExp[];
  cacheId?: string;
  skipWaiting?: boolean;
  clientsClaim?: boolean;
  directoryIndex?: string;
  runtimeCaching?: any[];
  ignoreUrlParametersMatching?: any[];
  handleFetch?: boolean;
}

export interface LoadConfigInit {
  /**
   * User config object to merge into default config and
   * config loaded from a file path.
   */
  config?: UnvalidatedConfig;
  /**
   * Absolute path to a Stencil config file. This path cannot be
   * relative and it does not resolve config files within a directory.
   */
  configPath?: string;
  logger?: Logger;
  sys?: CompilerSystem;
}

/**
 * Results from an attempt to load a config. The values on this interface
 * have not yet been validated and are not ready to be used for arbitrary
 * operations around the codebase.
 */
export interface LoadConfigResults {
  config: ValidatedConfig;
  diagnostics: Diagnostic[];
  tsconfig: {
    path: string;
    compilerOptions: any;
    files: string[];
    include: string[];
    exclude: string[];
    extends: string;
  };
}

export interface Diagnostic {
  absFilePath?: string | undefined;
  code?: string;
  columnNumber?: number | undefined;
  debugText?: string;
  header?: string;
  language?: string;
  level: 'error' | 'warn' | 'info' | 'log' | 'debug';
  lineNumber?: number | undefined;
  lines: PrintLine[];
  messageText: string;
  relFilePath?: string | undefined;
  type: string;
}

export interface WorkerOptions {
  maxConcurrentWorkers?: number;
  maxConcurrentTasksPerWorker?: number;
  logger?: Logger;
}

export interface ResolveModuleOptions {
  manuallyResolve?: boolean;
  packageJson?: boolean;
}

export interface PrerenderStartOptions {
  buildId?: string;
  ssrAppFilePath?: string;
  componentGraph?: BuildResultsComponentGraph;
  srcIndexHtmlPath?: string;
}

export interface PrerenderResults {
  buildId: string;
  diagnostics: Diagnostic[];
  urls: number;
  duration: number;
  average: number;
}

/**
 * Input for CSS optimization functions, including the input CSS
 * string and a few boolean options which turn on or off various
 * optimizations.
 */
export interface OptimizeCssInput {
  input: string;
  filePath?: string;
  autoprefixer?: boolean | null | AutoprefixerOptions;
  minify?: boolean;
  sourceMap?: boolean;
  resolveUrl?: (url: string) => Promise<string> | string;
}

/**
 * Options for autoprefixing CSS via Lightning CSS.
 *
 * The `targets` field accepts a browserslist query array. When omitted,
 * Stencil uses a modern default browser list suitable for Stencil v5+.
 *
 * @example
 * ```ts
 * autoprefixer: {
 *   targets: ['last 2 Chrome versions', 'last 2 Safari versions', 'iOS >= 14'],
 * }
 * ```
 */
export interface AutoprefixerOptions {
  /**
   * A browserslist query array describing which browsers to generate vendor
   * prefixes for. Defaults to a modern set of browsers appropriate for
   * Stencil v5+.
   */
  targets?: string[];
}

/**
 * Output from CSS optimization functions, wrapping up optimized
 * CSS and any diagnostics produced during optimization.
 */
export interface OptimizeCssOutput {
  output: string;
  diagnostics: Diagnostic[];
}

export interface OptimizeJsInput {
  input: string;
  filePath?: string;
  target?: 'latest';
  pretty?: boolean;
  sourceMap?: boolean;
}

export interface OptimizeJsOutput {
  output: string;
  sourceMap: any;
  diagnostics: Diagnostic[];
}

export interface LazyRequire {
  ensure(fromDir: string, moduleIds: string[]): Promise<Diagnostic[]>;
  require(fromDir: string, moduleId: string): any;
  getModulePath(fromDir: string, moduleId: string): string;
}

export interface Compiler {
  build(): Promise<CompilerBuildResults>;
  createWatcher(): Promise<CompilerWatcher>;
  destroy(): Promise<void>;
  sys: CompilerSystem;
  /**
   * @internal - Testing only. Access to the in-memory filesystem
   */
  fs?: InMemoryFileSystem;
  /**
   * @internal - Testing only. Access to the validated configuration
   */
  config?: ValidatedConfig;
  /**
   * @internal - Testing only. Access to the compiler context
   */
  compilerCtx?: CompilerCtx;
}

export interface CompilerWatcher extends BuildOnEvents {
  start: () => Promise<WatcherCloseResults>;
  close: () => Promise<WatcherCloseResults>;
  request: (data: CompilerRequest) => Promise<CompilerRequestResponse>;
}

export interface CompilerRequest {
  path?: string;
}

export interface WatcherCloseResults {
  exitCode: number;
}

export interface CompilerRequestResponse {
  path: string;
  nodeModuleId: string;
  nodeModuleVersion: string;
  nodeResolvedPath: string;
  cachePath: string;
  cacheHit: boolean;
  content: string;
  status: number;
}

/**
 * Options for Stencil's string-to-string transpiler
 */
export interface TranspileOptions {
  /**
   * A component can be defined as a custom element by using `customelement`, or the
   * component class can be exported by using `module`. Set to `null` to leave the
   * class's own export as-is (used with `componentMetadata: 'compilerstatic'` for
   * unit-testing preprocessors). Default is `customelement`.
   */
  componentExport?: 'customelement' | 'module' | string | null | undefined;
  /**
   * Sets how and if component metadata should be assigned on the compiled
   * component output. The `compilerstatic` value will set the metadata to
   * a static `COMPILER_META` getter on the component class. This option
   * is useful for unit testing preprocessors. Default is `null`.
   */
  componentMetadata?: 'runtimestatic' | 'compilerstatic' | string | undefined;
  /**
   * The actual internal import path for any `@stencil/core` imports.
   * Default is `@stencil/core/runtime/client/standalone`.
   */
  coreImportPath?: string;
  /**
   * The current working directory. Default is `/`.
   */
  currentDirectory?: string;
  /**
   * The filename of the code being compiled. Default is `module.tsx`.
   */
  file?: string;
  /**
   * Module format to use for the compiled code output, which can be either `esm` or `cjs`.
   * Default is `esm`.
   */
  module?: 'cjs' | 'esm' | string;
  /**
   * Sets how and if any properties, methods and events are proxied on the
   * component class. The `defineproperty` value sets the getters and setters
   * using Object.defineProperty. Default is `defineproperty`.
   */
  proxy?: 'defineproperty' | string | undefined;
  /**
   * How component styles should be associated to the component. The `static`
   * setting will assign the styles as a static getter on the component class.
   * Set to `null` to skip the assignment entirely (and leave any `styleUrl`
   * import unresolved) - useful for unit-testing preprocessors that don't
   * need real stylesheets.
   */
  style?: 'static' | string | null | undefined;
  /**
   * How style data should be added for imports. For example, the `queryparams` value
   * adds the component's tagname and encapsulation info as querystring parameter
   * to the style's import, such as `style.css?tag=my-tag&encapsulation=shadow`. This
   * style data can be used by bundlers to further optimize each component's css.
   * Set to `null` to not include the querystring parameters. Default is `queryparams`.
   */
  styleImportData?: 'queryparams' | string | undefined;
  /**
   * The JavaScript source target TypeScript should transpile to. Values can be
   * `latest`, `esnext`, `es2020`, `es2017`, or `es2015`. Defaults to `latest`.
   */
  target?: CompileTarget;
  /**
   * Create a source map. Using `inline` will inline the source map into the
   * code, otherwise the source map will be in the returned `map` property.
   * Default is `true`.
   */
  sourceMap?: boolean | 'inline';
  /**
   * Base directory to resolve non-relative module names. Same as the `baseUrl`
   * TypeScript compiler option: https://www.typescriptlang.org/docs/handbook/module-resolution.html#path-mapping
   */
  baseUrl?: string;
  /**
   * List of path mapping entries for module names to locations relative to the `baseUrl`.
   * Same as the `paths` TypeScript compiler option:
   * https://www.typescriptlang.org/docs/handbook/module-resolution.html#path-mapping
   */
  paths?: { [key: string]: string[] };
  /**
   * JSX mode for TypeScript compilation. Can be 'react', 'react-jsx', 'react-jsxdev', etc.
   * Same as the `jsx` TypeScript compiler option.
   */
  jsx?: number;
  /**
   * Module specifier for JSX factory. Used with automatic JSX runtime.
   * Same as the `jsxImportSource` TypeScript compiler option.
   */
  jsxImportSource?: string;
  /**
   * Passed in Stencil Compiler System, otherwise falls back to the internal in-memory only system.
   */
  sys?: CompilerSystem;
  /**
   * This option enables the same behavior as {@link Config.transformAliasedImportPaths}, transforming paths aliased in
   * `tsconfig.json` to relative paths.
   */
  transformAliasedImportPaths?: boolean;
  /**
   * List of tags to transform, by default only the incoming component tag is transformed
   */
  tagsToTransform?: string[];
  /**
   * Adds `transformTag` calls to css strings and querySelector(All) calls
   */
  additionalTagTransformers?: boolean;
  /**
   * Callback used to resolve imported source during a single-file transpile.
   * Return the resolved absolute path and source text of that module, or `null`
   * to leave the specifier unresolved.
   *
   * It is called in two situations, told apart by `context.kind`:
   * - **inheritance** (`context` is `undefined`): a component's `extends` clause
   *   references a class from another module, so the compiler can merge the
   *   parent's metadata.
   * - **`'type-info'`**: the file uses `resolveVar()`, so the compiler follows its
   *   imports (and theirs) to read constants declared elsewhere. The returned
   *   module is only used for type information - it is never emitted or treated
   *   as a base class.
   *
   * @example
   * ```ts
   * transpile(myComponentCode, {
   *   resolveImport: (specifier, importer) => {
   *     const resolved = require.resolve(specifier, { paths: [path.dirname(importer)] });
   *     return { code: fs.readFileSync(resolved, 'utf8'), path: resolved };
   *   },
   * });
   * ```
   */
  resolveImport?: (
    specifier: string,
    importer: string,
    context?: ResolveImportContext,
  ) => { code: string; path: string } | null;

  /**
   * When `true` class declarations at the end of a `@Component` inheritance chain
   * * that have no `extends` clause * will get `extends HTMLElement` injected, and a minimal
   * `constructor() { super(); }`. Any stencil static meta-getters are also stripped.
   */
  transformAsBaseClass?: boolean;

  /**
   * Overrides for Stencil's BUILD feature flags in the generated output.
   * When set, a BUILD mutation statement is prepended to the compiled code so
   * that the specified flags take effect for this component at runtime.
   */
  buildOverrides?: BuildOverrides;

  /**
   * When `true`, a `.css`/`.scss` transpile also collects CSS custom-property docs
   * onto {@link TranspileResults.styleDocs}. Off by default, since it costs an extra parse
   * of the style text.
   */
  docs?: boolean;
}

/**
 * Keys of {@link BuildConditionals} that can be meaningfully overridden at
 * transpile time — config-driven flags that are not derived from component
 * scanning or runtime environment detection.
 */
type BuildOverrideKeys =
  | 'isDev'
  | 'isTesting'
  | 'hotModuleReplacement'
  | 'signalBacking'
  | 'vdomSignals'
  | 'lightDomPatches'
  | 'slotChildNodes'
  | 'slotCloneNode'
  | 'slotDomMutations'
  | 'slotTextContent'
  | 'lifecycleDOMEvents'
  | 'initializeNextTick';

/**
 * Subset of Stencil's BUILD feature flags that can be overridden at transpile
 * time. Derived from {@link BuildConditionals} via `Pick` so the field list
 * and types stay in sync with the authoritative definition.
 */
export type BuildOverrides = Pick<BuildConditionals, BuildOverrideKeys>;

export type CompileTarget =
  | 'latest'
  | 'esnext'
  | 'es2022'
  | 'es2020'
  | 'es2019'
  | 'es2018'
  | 'es2017'
  | string
  | undefined;

export interface TranspileResults {
  code: string;
  data?: any[];
  diagnostics: Diagnostic[];
  imports?: { path: string }[];
  inputFileExtension: string;
  inputFilePath: string;
  map: any;
  outputFilePath: string;
  styleDocs?: StyleDoc[];
}

export interface TransformOptions {
  coreImportPath: string;
  componentExport: 'lazy' | 'module' | 'customelement' | null;
  componentMetadata: 'runtimestatic' | 'compilerstatic' | null;
  currentDirectory: string;
  file?: string;
  isolatedModules?: boolean;
  module?: 'cjs' | 'esm';
  proxy: 'defineproperty' | null;
  style: 'static' | null;
  styleImportData: 'queryparams' | null;
  target?: string;
  /**
   * @see {@link TranspileOptions.resolveImport}
   */
  resolveImport?: (
    specifier: string,
    importer: string,
    context?: ResolveImportContext,
  ) => { code: string; path: string } | null;

  /** @see {@link TranspileOptions.transformAsBaseClass} */
  transformAsBaseClass?: boolean;

  /** @see {@link TranspileOptions.buildOverrides} */
  buildOverrides?: BuildOverrides;
}

/**
 * Extra information passed as the third argument of {@link TranspileOptions.resolveImport}.
 */
export interface ResolveImportContext {
  /**
   * `'type-info'` when the module is only needed for type information (e.g. `resolveVar()`
   * reading a constant declared in another file).
   */
  kind: 'type-info';
}

export interface CompileScriptMinifyOptions {
  target?: CompileTarget;
  pretty?: boolean;
}

export interface DevServer extends BuildEmitEvents {
  address: string;
  basePath: string;
  browserUrl: string;
  protocol: string;
  port: number;
  root: string;
  close(): Promise<void>;
}

export interface CliInitOptions {
  args: string[];
  logger: Logger;
  sys: CompilerSystem;
}

/**
 * A Stencil `resolveId`/`load`/`transform` plugin, as accepted by {@link StencilConfig.plugins}.
 */
export interface Plugin {
  name?: string;
  pluginType?: string;
  load?: (id: string, context: PluginCtx) => Promise<string> | string;
  resolveId?: (importee: string, importer: string, context: PluginCtx) => Promise<string> | string;
  transform?: (
    sourceText: string,
    id: string,
    context: PluginCtx,
  ) => Promise<PluginTransformResults> | PluginTransformResults;
}

export type PluginTransformResults = PluginTransformationDescriptor | string | null;

interface PluginTransformationDescriptor {
  code?: string;
  map?: string;
  id?: string;
  diagnostics?: Diagnostic[];
  dependencies?: string[];
}

export interface PluginCtx {
  config: Config;
  sys: CompilerSystem;
  fs: InMemoryFileSystem;
  cache: Cache;
  diagnostics: Diagnostic[];
}
