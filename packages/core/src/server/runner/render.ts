import { ssrFactory } from '@stencil/core/runtime/server/ssr-factory';
import { MockWindow, serializeNodeToHtml } from '@stencil/mock-doc';
import type {
  SsrDocumentOptions,
  SsrFactoryOptions,
  SsrResults,
  SerializeDocumentOptions,
} from '@stencil/core';

import { updateCanonicalLink } from '../../compiler/html/canonical-link';
import { relocateMetaCharset } from '../../compiler/html/relocate-meta-charset';
import { removeUnusedStyles } from '../../compiler/html/remove-unused-styles';
import { HYDRATED_STYLE_ID } from '../../runtime';
import { hasError } from '../../utils/message-utils';
import { inspectElement } from './inspect-element';
import { patchDomImplementation } from './patch-dom-implementation';
import {
  generateHydrateResults,
  normalizeHydrateOptions,
  renderBuildError,
  renderCatchError,
} from './render-utils';
import {
  discardReusableWindow,
  enqueueReusableRender,
  getReusableWindow,
  serializeShadowRootKey,
} from './reusable-window';
import { initializeWindow } from './window-initialize';

const NOOP = () => {};

const FULL_DOCUMENT_REGEX = /^\s*<(?:!doctype|html|head|body)[\s>]/i;

/**
 * Fragments (`fullDocument: false`) are wrapped in an explicit `<body>`. Parsed bare, leading
 * `<script>`, `<style>`, `<link>` etc. would be moved into `<head>`, which a fragment doesn't output.
 * Input that is itself a full document is parsed as is.
 *
 * The result must be parsed into a window before its custom elements are defined (e.g. by the
 * `MockWindow` constructor): html parsed into a window with a registry (e.g. via `innerHTML`)
 * creates custom elements as proxies, which breaks identity checks such as `elm.shadowRoot.host === elm`.
 * @param html the html to render
 * @param fullDocument whether the output is a full document
 * @returns the html to parse into a window
 */
function getDocumentHtml(html: string, fullDocument: boolean | undefined) {
  if (fullDocument !== false || FULL_DOCUMENT_REGEX.test(html)) {
    return html;
  }
  return `<html><head></head><body>${html}</body></html>`;
}

/**
 * Render into the long-lived window for this render's `serializeShadowRoot` mode, once any
 * earlier render using that window has finished. See the `reuseWindow` option.
 * @param html the HTML to render
 * @param opts the normalized render options
 * @param results the results object to fill in
 * @returns the render results
 */
function renderInReusableWindow(
  html: string,
  opts: SsrFactoryOptions,
  results: SsrResults,
): Promise<SsrResults> {
  opts.destroyWindow = false;
  opts.destroyDocument = false;
  const key = opts.serializeShadowRootKey;

  const run = async (): Promise<SsrResults> => {
    try {
      await render(getReusableWindow(getDocumentHtml(html, opts.fullDocument), key), opts, results);
    } catch (e) {
      // the window may be in an unknown state: start the next render with a new one
      discardReusableWindow(key);
      renderCatchError(results, e);
    }
    return results;
  };

  return enqueueReusableRender(key, run);
}

/**
 * Renders HTML to a string, returning the full hydration results.
 * This is the primary SSR function and is portable (no Node.js dependencies).
 * @param html - the HTML string or document to render
 * @param options - serialization options
 * @returns the hydration results
 */
export function renderToString(
  html: string | any,
  options?: SerializeDocumentOptions,
): Promise<SsrResults> {
  return ssrDocument(html, normalizeRenderToStringOptions(options));
}

/**
 * The defaults `renderToString()` applies on top of `ssrDocument()`'s.
 * @param options the caller's options
 * @returns the normalized options
 */
export function normalizeRenderToStringOptions(options?: SerializeDocumentOptions) {
  const opts = normalizeHydrateOptions(options);
  opts.serializeToHtml = true;
  opts.fullDocument = typeof opts.fullDocument === 'boolean' ? opts.fullDocument : true;
  opts.serializeShadowRoot =
    typeof opts.serializeShadowRoot === 'undefined'
      ? 'declarative-shadow-dom'
      : opts.serializeShadowRoot;
  // wait for components to finish rendering
  opts.constrainTimeouts = false;
  return opts;
}

/**
 * Server side renders a document or HTML string, returning the full render results.
 * This is portable (no Node.js dependencies).
 * @param doc - the document or HTML string to render
 * @param options - hydration options
 * @returns the render results
 */
export function ssrDocument(doc: any | string, options?: SsrDocumentOptions): Promise<SsrResults> {
  const opts = normalizeHydrateOptions(options);
  /**
   * Defines whether we render the shadow root as a declarative shadow root or as scoped shadow root.
   */
  opts.serializeShadowRoot =
    typeof opts.serializeShadowRoot === 'undefined'
      ? 'declarative-shadow-dom'
      : opts.serializeShadowRoot;
  // the SSR factory caches evaluated platforms by this, and reusable windows are kept by it
  opts.serializeShadowRootKey = serializeShadowRootKey(opts.serializeShadowRoot);

  let win: MockWindow | null = null;
  const results = generateHydrateResults(opts);

  if (hasError(results.diagnostics)) {
    return Promise.resolve(results);
  }

  if (typeof doc === 'string' && opts.reuseWindow) {
    return renderInReusableWindow(doc, opts, results);
  }

  if (typeof doc === 'string') {
    try {
      opts.destroyWindow = true;
      opts.destroyDocument = true;
      win = new MockWindow(getDocumentHtml(doc, opts.fullDocument));
      return render(win, opts, results).then(() => results);
    } catch (e) {
      if (win && win.close) {
        win.close();
      }
      win = null;
      renderCatchError(results, e);
      return Promise.resolve(results);
    }
  }

  if (isValidDocument(doc)) {
    try {
      opts.destroyDocument = false;
      win = patchDomImplementation(doc, opts);
      return render(win, opts, results).then(() => results);
    } catch (e) {
      if (win && win.close) {
        win.close();
      }
      win = null;
      renderCatchError(results, e);
      return Promise.resolve(results);
    }
  }

  renderBuildError(
    results,
    `Invalid html or document. Must be either a valid "html" string, or DOM "document".`,
  );
  return Promise.resolve(results);
}

/**
 * v4 Compat
 * @alias
 * @deprecated Use `ssrDocument()` instead
 */
export const hydrateDocument = ssrDocument;

export async function render(win: MockWindow, opts: SsrFactoryOptions, results: SsrResults) {
  if (
    'process' in globalThis &&
    typeof process.on === 'function' &&
    !(process as any).__stencilErrors
  ) {
    (process as any).__stencilErrors = true;
    process.on('unhandledRejection', (e) => {
      console.log('unhandledRejection', e);
    });
  }

  initializeWindow(win, win.document, opts, results);
  const beforeHydrateFn =
    typeof (opts.beforeSsr || opts.beforeHydrate) === 'function'
      ? opts.beforeSsr || opts.beforeHydrate
      : NOOP;
  try {
    await Promise.resolve(beforeHydrateFn(win.document));
    return new Promise<SsrResults>((resolve) => {
      return ssrFactory(win, opts, results, afterSsr, resolve);
    });
  } catch (e) {
    renderCatchError(results, e);
    return finalizeSsr(win, win.document, opts, results);
  }
}

async function afterSsr(
  win: MockWindow,
  opts: SsrFactoryOptions,
  results: SsrResults,
  resolve: (results: SsrResults) => void,
) {
  const afterSsrFn =
    typeof (opts.afterSsr || opts.afterHydrate) === 'function'
      ? opts.afterSsr || opts.afterHydrate
      : NOOP;
  try {
    await Promise.resolve(afterSsrFn(win.document));
    return resolve(finalizeSsr(win, win.document, opts, results));
  } catch (e) {
    renderCatchError(results, e);
    return resolve(finalizeSsr(win, win.document, opts, results));
  }
}

function finalizeSsr(win: MockWindow, doc: Document, opts: SsrFactoryOptions, results: SsrResults) {
  try {
    inspectElement(results, doc.documentElement, 0);

    if (opts.removeUnusedStyles !== false) {
      try {
        removeUnusedStyles(doc, results.diagnostics);
      } catch (e) {
        renderCatchError(results, e);
      }
    }

    if (typeof opts.title === 'string') {
      try {
        doc.title = opts.title;
      } catch (e) {
        renderCatchError(results, e);
      }
    }

    results.title = doc.title;

    if (opts.removeScripts) {
      removeScripts(doc.documentElement);
    }

    const styles = doc.querySelectorAll('head style');
    if (styles.length > 0) {
      results.styles.push(
        ...Array.from(styles).map((style) => ({
          href: style.getAttribute('href'),
          id: style.getAttribute(HYDRATED_STYLE_ID),
          content: style.textContent,
        })),
      );
    }

    try {
      updateCanonicalLink(doc, opts.canonicalUrl);
    } catch (e) {
      renderCatchError(results, e);
    }

    try {
      relocateMetaCharset(doc);
    } catch {}

    if (!hasError(results.diagnostics)) {
      results.httpStatus = 200;
    }

    try {
      const metaStatus = doc.head.querySelector('meta[http-equiv="status"]');
      if (metaStatus != null) {
        const metaStatusContent = metaStatus.getAttribute('content');
        if (metaStatusContent && metaStatusContent.length > 0) {
          results.httpStatus = parseInt(metaStatusContent, 10);
        }
      }
    } catch (e) {
      renderCatchError(results, e);
    }

    if (opts.clientSsrAnnotations) {
      doc.documentElement.classList.add('hydrated');
    }

    if (opts.serializeToHtml) {
      if (opts.fullDocument === false) {
        moveComponentStylesIntoBody(doc);
      }
      results.html = serializeDocumentToString(doc, opts);
    }
  } catch (e) {
    renderCatchError(results, e);
  }

  destroyWindow(win, doc, opts, results);
  return results;
}

function destroyWindow(
  win: MockWindow,
  doc: Document,
  opts: SsrFactoryOptions,
  results: SsrResults,
) {
  if (!opts.destroyWindow) {
    return;
  }

  try {
    if (!opts.destroyDocument) {
      (win as any).document = null;
      (doc as any).defaultView = null;
    }

    if (win.close) {
      win.close();
    }
  } catch (e) {
    renderCatchError(results, e);
  }
}

export function serializeDocumentToString(doc: Document, opts: SsrFactoryOptions) {
  return serializeNodeToHtml(doc, serializeOptions(opts));
}

export function serializeOptions(opts: SsrFactoryOptions) {
  return {
    approximateLineWidth: opts.approximateLineWidth,
    outerHtml: false,
    prettyHtml: opts.prettyHtml,
    removeAttributeQuotes: opts.removeAttributeQuotes,
    removeBooleanAttributeQuotes: opts.removeBooleanAttributeQuotes,
    removeEmptyAttributes: opts.removeEmptyAttributes,
    removeHtmlComments: opts.removeHtmlComments,
    serializeShadowRoot: opts.serializeShadowRoot,
    fullDocument: opts.fullDocument,
  };
}

/**
 * A fragment (`fullDocument: false`) serializes only the contents of `<body>`, but the styles of
 * scoped components - and of shadow components rendered with `serializeShadowRoot: 'scoped'` -
 * are written to `<head>`. Move them to the start of `<body>` so the fragment carries the styles
 * its components need, instead of rendering unstyled until the client loads.
 *
 * Stateless: every fragment includes all the styles it uses, so the same styles can appear in
 * several fragments on one page. On the client, a style found outside `<head>` isn't reused, so
 * the runtime adds its own copy to `<head>` when the component loads - harmless duplication.
 * @param doc the rendered document
 */
function moveComponentStylesIntoBody(doc: Document) {
  if (!doc.head || !doc.body) {
    return;
  }
  const styles = Array.from(doc.head.querySelectorAll(`style[${HYDRATED_STYLE_ID}]`));
  const firstChild = doc.body.firstChild;
  for (const style of styles) {
    doc.body.insertBefore(style, firstChild);
  }
}

function isValidDocument(doc: Document) {
  return (
    doc != null &&
    doc.nodeType === 9 &&
    doc.documentElement != null &&
    doc.documentElement.nodeType === 1 &&
    doc.body != null &&
    doc.body.nodeType === 1
  );
}

function removeScripts(elm: HTMLElement) {
  const children = elm.children;
  for (let i = children.length - 1; i >= 0; i--) {
    const child = children[i];
    removeScripts(child as any);

    if (
      child.nodeName === 'SCRIPT' ||
      (child.nodeName === 'LINK' && child.getAttribute('rel') === 'modulepreload')
    ) {
      child.remove();
    }
  }
}
