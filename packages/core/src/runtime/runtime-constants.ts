import type * as d from '@stencil/core';

/**
 * Bit flags for recording various properties of VDom nodes
 */
export const VNODE_FLAGS = {
  /**
   * Whether or not an element is a host element
   */
  isHost: 1 << 2,
} as const;

export const PROXY_FLAGS = {
  isElementConstructor: 1 << 0,
  proxyState: 1 << 1,
} as const;

// PLATFORM_FLAGS base values
const PF_appLoaded = 1 << 1;
const PF_queueSync = 1 << 2;

export const PLATFORM_FLAGS = {
  /**
   * designates a node in the DOM as being actively moved by the runtime
   */
  isTmpDisconnected: 1 << 0,
  appLoaded: PF_appLoaded,
  queueSync: PF_queueSync,

  queueMask: PF_appLoaded | PF_queueSync,
} as const;

/**
 * A (subset) of node types which are relevant for the Stencil runtime. These
 * values are based on the values which can possibly be returned by the
 * `.nodeType` property of a DOM node. See here for details:
 *
 * {@link https://dom.spec.whatwg.org/#ref-for-dom-node-nodetype%E2%91%A0}
 */
export const NODE_TYPE = {
  ElementNode: 1,
  TextNode: 3,
  CommentNode: 8,
  DocumentNode: 9,
  DocumentTypeNode: 10,
  DocumentFragment: 11,
} as const;

export const CONTENT_REF_ID = 'r';
export const ORG_LOCATION_ID = 'o';
export const TEXT_NODE_ID = 't';
export const COMMENT_NODE_ID = 'c';
/** Last child of an SSR host: the parser has finished the host once it's there. */
export const HOST_END_ID = 'e';

export const HYDRATE_ID = 's-id';
/**
 * Set on an SSR host by client code that knows its markup is complete (e.g. a framework wrapper
 * that rebuilt the host's children, losing its `HOST_END_ID` comment). The parse gate releases it.
 */
export const HOST_END_ATTR = 's-end';
export const HYDRATED_STYLE_ID = 'sty-id';
export const HYDRATE_CHILD_ID = 'c-id';
/**
 * Starts an attribute value written by the `ssr` output's `ssrProp()` on a server: a reference to
 * a value it put in the registry below, for the SSR runtime to take out and set as the prop.
 */
export const SSR_PROP_REF_PREFIX = '__stencil_ssr_ref:';
/** `Symbol.for()` key of the `ssrProp()` registry on the server's real global object. */
export const SSR_PROPS_REGISTRY_KEY = 'stencil.ssrProps';
export const HYDRATED_CSS = '{visibility:hidden}.hydrated{visibility:inherit}';

export const STENCIL_DOC_DATA = '_stencilDocData';
export const DEFAULT_DOC_DATA = {
  hostIds: 0,
  rootLevelIds: 0,
  staticComponents: new Set<string>(),
};

/**
 * Tag of the element a `scoped` / `none` component renders for `<slot>`. Not a real `<slot>`: one
 * inside a shadow tree would be assigned that shadow host's light DOM.
 */
export const SLOT_TAG = 'slot_s';

/**
 * CSS for the light DOM slot polyfill. `<slot_s>` gets `display:contents`, and `[hidden]` has to be
 * restated because an author `display` beats the UA's `[hidden]{display:none}`. `<slot_fb>` shows
 * unless its preceding `<slot_s>` has content: an element other than an empty forwarded `<slot_s>`
 * (`:has()` can't see text nodes), or only text (`:not(:empty):not(:has(*))`).
 */
export const SLOT_FB_CSS =
  'slot_s,slot_fb{display:contents}slot_s[hidden],slot_fb[hidden]{display:none}slot_s:has(:not(slot_s:empty))+slot_fb,slot_s:not(:empty):not(:has(*))+slot_fb{display:none}';

export const XLINK_NS = 'http://www.w3.org/1999/xlink';

/**
 * The maximum number of times a lazy component's failed dynamic `import()`
 * will be retried (on host reconnect) before giving up permanently.
 */
export const MAX_LAZY_LOAD_RETRIES = 3;

/**
 * Minimum delay, in milliseconds, before retrying a failed lazy component load.
 */
export const LAZY_LOAD_RETRY_INTERVAL_MS = 1000;

export const FORM_ASSOCIATED_CUSTOM_ELEMENT_CALLBACKS = [
  'formAssociatedCallback',
  'formResetCallback',
  'formDisabledCallback',
  'formStateRestoreCallback',
] as const;

/**
 * `Build` values fixed per platform. Shared by each runtime's `Build` export and the compiler's
 * `Build.*` folding (`compiler/bundle/build-flags-plugin.ts`), so the two can't disagree.
 */
export const CLIENT_BUILD_FLAGS = {
  isBrowser: true,
  isServer: false,
} as const satisfies Partial<d.UserBuildConditionals>;

export const SERVER_BUILD_FLAGS = {
  isBrowser: false,
  isServer: true,
  isDev: false,
  isTesting: false,
} as const satisfies d.UserBuildConditionals;
