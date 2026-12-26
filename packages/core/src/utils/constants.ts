// Flags are enums, not `as const` objects: the build inlines enum members, oxc doesn't inline object reads.
export enum MEMBER_FLAGS {
  String = 1 << 0,
  Number = 1 << 1,
  Boolean = 1 << 2,
  Any = 1 << 3,
  Unknown = 1 << 4,

  State = 1 << 5,
  Method = 1 << 6,
  Event = 1 << 7,
  Element = 1 << 8,

  ReflectAttr = 1 << 9,
  Mutable = 1 << 10,

  Getter = 1 << 11,
  Setter = 1 << 12,

  Prop = String | Number | Boolean | Any | Unknown,
  HasAttribute = String | Number | Boolean | Any | Unknown,
  PropLike = String | Number | Boolean | Any | Unknown | State,
}

export enum WATCH_FLAGS {
  Immediate = 1 << 0,
}

export enum EVENT_FLAGS {
  Cancellable = 1 << 0,
  Composed = 1 << 1,
  Bubbles = 1 << 2,
}

export enum LISTENER_FLAGS {
  Passive = 1 << 0,
  Capture = 1 << 1,

  TargetDocument = 1 << 2,
  TargetWindow = 1 << 3,
  TargetBody = 1 << 4,
}

export enum HOST_FLAGS {
  hasConnected = 1 << 0,
  hasRendered = 1 << 1,
  isWaitingForChildren = 1 << 2,
  isConstructingInstance = 1 << 3,
  isQueuedForUpdate = 1 << 4,
  hasInitializedComponent = 1 << 5,
  hasLoadedComponent = 1 << 6,
  isWatchReady = 1 << 7,
  isListenReady = 1 << 8,
  needsRerender = 1 << 9,
  /**
   * Set once this component's real (lazy-loaded) `connectedCallback` has fired for
   * the first time. Lets a descendant skip creating/awaiting a connect-promise for
   * an ancestor that's already connected. See {@link HostRef.$onFirstConnectResolve$}.
   */
  hasFiredConnected = 1 << 10,
  /**
   * Set when a lazy component's dynamic `import()` fails to resolve a
   * constructor. Distinct from `hasInitializedComponent` being unset, which
   * is true while an initialization attempt is merely queued/in-flight.
   */
  hasFailedLoad = 1 << 11,
  /**
   * Set while `renderVdom` patches the host, so writes of a serialized reflected value
   * coming from the runtime's own reflection aren't applied back to the prop.
   */
  isReflecting = 1 << 14,
  /**
   * Set by `forceUpdate()` so the next update renders even if `componentShouldUpdate` returns `false`.
   */
  isUpdateForced = 1 << 12,

  // DEV ONLY - kept on the highest bits so prod flags get the shorter literals
  devOnRender = 1 << 15,
  devOnDidLoad = 1 << 13,
}

/**
 * A set of flags used for bitwise calculations against {@link ComponentRuntimeMeta#$flags$}.
 *
 * These flags should only be used in conjunction with {@link ComponentRuntimeMeta#$flags$}.
 * They should _not_ be used for calculations against other fields/numbers
 */
export enum CMP_FLAGS {
  /**
   * Used to determine if a component is using the shadow DOM.
   * e.g. `shadow: true | {}` is set on the `@Component()` decorator
   */
  shadowDomEncapsulation = 1 << 0,
  /**
   * Used to determine if a component is using scoped stylesheets
   * e.g. `scoped: true` is set on the `@Component()` decorator
   */
  scopedCssEncapsulation = 1 << 1,
  /**
   * Used to determine if a component does not use the shadow DOM _and_ has `<slot/>` tags in its markup.
   */
  hasSlotRelocation = 1 << 2,
  // bit 3 (1 << 3) is reserved - was needsShadowDomShim, removed in v5
  /**
   * Determines if `delegatesFocus` is enabled for a component that uses the shadow DOM.
   * e.g. `shadow: { delegatesFocus: true }` is set on the `@Component()` decorator
   */
  shadowDelegatesFocus = 1 << 4,
  /**
   * Determines if `mode` is set on the `@Component()` decorator
   */
  hasMode = 1 << 5,
  /**
   * Determines if styles must be scoped - i.e. the component uses scoped stylesheets.
   */
  needsScopedEncapsulation = scopedCssEncapsulation,
  /**
   * Determines if a component is form-associated or not. This is set based on
   * options passed to the `@Component` decorator.
   */
  formAssociated = 1 << 6,

  /**
   * Determines if a `shadow: true` component needs
   * to have its styles scoped during SSR as opposed to using DSD.
   */
  shadowNeedsScopedCss = 1 << 7,

  /**
   * Determines if a component has a `<slot>` in its template.
   */
  hasSlot = 1 << 8,

  /**
   * Determines if a component uses modern class property declarations.
   */
  hasModernPropertyDecls = 1 << 9,

  /**
   * Determines if `slotAssignment` is set to `'manual'` for a component that uses the shadow DOM.
   * e.g. `shadow: { slotAssignment: 'manual' }` is set on the `@Component()` decorator
   */
  shadowSlotAssignmentManual = 1 << 10,

  /**
   * Determines if the shadow DOM mode is 'closed'.
   * e.g. `encapsulation: { type: 'shadow', mode: 'closed' }` is set on the `@Component()` decorator
   */
  shadowModeClosed = 1 << 11,

  /**
   * Determines if the component should patch child node accessors for slot handling.
   * e.g. `encapsulation: { type: 'none', patches: ['children'] }`
   */
  patchChildren = 1 << 12,

  /**
   * Determines if the component should patch cloneNode() for slot handling.
   * e.g. `encapsulation: { type: 'none', patches: ['clone'] }`
   */
  patchClone = 1 << 13,

  /**
   * Determines if the component should patch appendChild/insertBefore for slot handling.
   * e.g. `encapsulation: { type: 'none', patches: ['insert'] }`
   */
  patchInsert = 1 << 14,

  /**
   * Determines if the component should apply all slot patches.
   * e.g. `encapsulation: { type: 'none', patches: ['all'] }`
   * Equivalent to the global `experimentalSlotFixes` config option.
   */
  patchAll = 1 << 15,

  /**
   * Determines if `clonable` is enabled for a component that uses the shadow DOM.
   * e.g. `encapsulation: { type: 'shadow', clonable: true }` is set on the `@Component()` decorator
   */
  shadowClonable = 1 << 16,

  /**
   * Determines if `serializable` is enabled for a component that uses the shadow DOM.
   * e.g. `encapsulation: { type: 'shadow', serializable: true }` is set on the `@Component()` decorator
   */
  shadowSerializable = 1 << 17,
}

/**
 * Default style mode id
 */
export const DEFAULT_STYLE_MODE = '$';

/**
 * Namespaces
 */
export const SVG_NS = 'http://www.w3.org/2000/svg';
export const HTML_NS = 'http://www.w3.org/1999/xhtml';
export const XLINK_NS = 'http://www.w3.org/1999/xlink';

/**
 * File names and value
 */
export const COLLECTION_MANIFEST_FILE_NAME = 'collection-manifest.json';
export const COLLECTION_APP_DATA_FILE_NAME = 'app-data.js';

/**
 * Constant for the 'copy' output target
 */
export const COPY = 'copy';
/**
 * Constant for the 'custom' output target
 */
export const CUSTOM = 'custom';

// ==================== Output Target Constants (v5) ====================

/**
 * Constant for the 'loader-bundle' output target
 * (formerly 'dist' in v4)
 */
export const LOADER_BUNDLE = 'loader-bundle';

/**
 * Constant for the 'standalone' output target
 * (formerly 'dist-custom-elements' in v4)
 */
export const STANDALONE = 'standalone';

/**
 * Constant for the 'ssr' output target
 * (formerly 'dist-hydrate-script' in v4)
 */
export const SSR = 'ssr';

/**
 * Constant for the 'ssr-wasm' output target.
 * Compiles the SSR script to a WASM binary via javy for use in any WASM-capable host
 * (PHP, Java, Ruby, Go, etc.) without requiring a JavaScript runtime.
 */
export const SSR_WASM = 'ssr-wasm';

/**
 * Constant for the 'collection' output target
 * (formerly 'dist-collection' sub-output in v4)
 *
 * Contains transpiled source + metadata for downstream Stencil projects
 * to re-compile/bundle.
 */
export const COLLECTION = 'collection';

/**
 * Constant for the 'types' output target
 * (formerly 'dist-types' sub-output in v4)
 */
export const TYPES = 'types';

/**
 * Constant for the 'global-style' output target
 * Outputs global styles to a unified location available to all distributions.
 */
export const GLOBAL_STYLE = 'global-style';

/**
 * Constant for the 'assets' output target
 * Copies component assetsDirs to a unified location available to all distributions.
 */
export const ASSETS = 'assets';

// ==================== Internal Output Targets ====================

/**
 * Internal constant for the 'dist-lazy' output target
 * (used by loader-bundle and www)
 */
export const DIST_LAZY = 'dist-lazy';

/**
 * Constant for the 'docs-custom' output target
 */
export const DOCS_CUSTOM = 'docs-custom';
/**
 * Constant for the 'docs-json' output target
 */
export const DOCS_JSON = 'docs-json';
/**
 * Constant for the 'docs-readme' output target
 */
export const DOCS_README = 'docs-readme';
/**
 * Constant for the 'docs-vscode' output target
 */
export const DOCS_VSCODE = 'docs-vscode';
/**
 * Constant for the 'docs-custom-elements-manifest' output target
 */
export const DOCS_CUSTOM_ELEMENTS_MANIFEST = 'docs-custom-elements-manifest';
/**
 * Constant for the 'docs-agent-skill' output target
 */
export const DOCS_AGENT_SKILL = 'docs-agent-skill';
/**
 * Constant for the 'stats' output target
 */
export const STATS = 'stats';
/**
 * Constant for the 'www' output target
 */
export const WWW = 'www';

/**
 * Valid output targets to specify in a Stencil config.
 *
 * Note that some internal output targets (e.g. `DIST_LAZY`, `DIST_GLOBAL_STYLES`)
 * are programmatically created by the compiler and are not user-configurable.
 *
 * In v5, `TYPES` and `COLLECTION` are auto-generated in production builds unless explicitly configured.
 */
export const VALID_CONFIG_OUTPUT_TARGETS = [
  // DISTRIBUTION
  WWW,
  LOADER_BUNDLE,
  STANDALONE,
  SSR,
  SSR_WASM,
  COLLECTION,
  TYPES,
  GLOBAL_STYLE,
  ASSETS,
  // DEPRECATED DISTRIBUTION TARGETS (< v5)
  'dist',
  'dist-custom-elements',
  'dist-hydrate-script',
  'dist-collection',
  'dist-types',

  // DOCS
  DOCS_JSON,
  DOCS_README,
  DOCS_VSCODE,
  DOCS_CUSTOM,
  DOCS_CUSTOM_ELEMENTS_MANIFEST,
  DOCS_AGENT_SKILL,

  // MISC
  COPY,
  CUSTOM,
  STATS,
] as const;

export const GENERATED_DTS = 'components.d.ts';

export const STYLE_EXT = ['css', 'scss', 'sass', 'pcss', 'styl', 'stylus', 'less'];

/**
 * DOM Node types
 *
 * See https://developer.mozilla.org/en-US/docs/Web/API/Node/nodeType
 *
 * Note: this is a duplicate of the `NODE_TYPES` enum in mock-doc, it's
 * copied over here so that we do not need to introduce a dependency on the
 * mock-doc bundle in the runtime. See
 * https://github.com/stenciljs/core/pull/5705 for more details.
 */
export enum NODE_TYPES {
  ELEMENT_NODE = 1,
  ATTRIBUTE_NODE = 2,
  TEXT_NODE = 3,
  CDATA_SECTION_NODE = 4,
  ENTITY_REFERENCE_NODE = 5,
  ENTITY_NODE = 6,
  PROCESSING_INSTRUCTION_NODE = 7,
  COMMENT_NODE = 8,
  DOCUMENT_NODE = 9,
  DOCUMENT_TYPE_NODE = 10,
  DOCUMENT_FRAGMENT_NODE = 11,
  NOTATION_NODE = 12,
}
