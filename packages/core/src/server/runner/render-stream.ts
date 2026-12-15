import { ssrComponentTags } from '@stencil/core/runtime/server/ssr-factory';
import { MockWindow, resetWindowForReuse, serializeNodeToHtml } from '@stencil/mock-doc';
import type { SsrResults, StreamToStringOptions } from '@stencil/core';

import { HYDRATED_STYLE_ID, transformTag } from '../../runtime';
import { hasError } from '../../utils/message-utils';
import { normalizeRenderToStringOptions, render, renderToString, serializeOptions } from './render';
import { generateHydrateResults, renderCatchError } from './render-utils';
import { serializeShadowRootKey } from './reusable-window';
import {
  type ComponentSegment,
  createStreamSegmenter,
  FRAGMENT_END,
  FRAGMENT_START,
  fragmentDocument,
  type StreamSegment,
} from './stream-segmenter';
import { createDocData } from './window-initialize';

/**
 * Renders HTML and returns a web-standard ReadableStream.
 * Works in Node 22+, Cloudflare Workers, Deno, Bun, and any WinterCG-compatible runtime.
 *
 * Given a stream, renders each top-level component as soon as its end tag arrives, passing the
 * markup around components through unchanged. Components are rendered inside copies of the
 * elements they're nested in, not the whole page, so options that act on the whole document (`title`,
 * `canonicalUrl`, `removeScripts`, `fullDocument`, `reuseWindow`) don't apply, and `beforeSsr` /
 * `afterSsr` run once per chunk of the stream that completes a component.
 *
 * Given a string or document, renders it whole, as `renderToString()`, and streams the result.
 * @param html - the HTML to render: a stream of text or UTF-8 bytes, a string, or a document
 * @param options - serialization options
 * @returns a ReadableStream
 */
export function streamToString(
  html: ReadableStream<string | Uint8Array>,
  options?: StreamToStringOptions,
): ReadableStream<string>;
export function streamToString(
  html: string | any,
  options?: StreamToStringOptions,
): ReadableStream<string>;
export function streamToString(
  html: string | any,
  options?: StreamToStringOptions,
): ReadableStream<string> {
  if (isReadableStream(html)) {
    return html.pipeThrough(createSsrTransform(options));
  }
  return new ReadableStream<string>({
    async start(controller) {
      const results = await renderToString(html, options);
      options?.onResults?.(results);
      controller.enqueue(results.html);
      controller.close();
    },
  });
}

const isReadableStream = (value: unknown): value is ReadableStream<string | Uint8Array> =>
  value != null &&
  typeof (value as ReadableStream).getReader === 'function' &&
  typeof (value as ReadableStream).pipeThrough === 'function';

function createSsrTransform(options?: StreamToStringOptions) {
  const renderer = createFragmentRenderer(options);
  const segmenter = createStreamSegmenter(renderer.tags);
  const decoder = new TextDecoder();

  const enqueueAll = async (
    segments: StreamSegment[],
    controller: TransformStreamDefaultController<string>,
  ) => {
    const components = segments.filter((s): s is ComponentSegment => s.type === 'component');
    const rendered = components.length ? await renderer.render(components) : [];
    let i = 0;
    for (const segment of segments) {
      const html = segment.type === 'html' ? segment.html : rendered[i++];
      if (html) {
        controller.enqueue(html);
      }
    }
  };

  return new TransformStream<string | Uint8Array, string>({
    async transform(chunk, controller) {
      try {
        const text = typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
        await enqueueAll(segmenter.write(text), controller);
      } catch (e) {
        renderer.close();
        throw e;
      }
    },
    async flush(controller) {
      try {
        await enqueueAll([...segmenter.write(decoder.decode()), ...segmenter.end()], controller);
      } finally {
        renderer.close();
      }
    },
  });
}

/**
 * Renders a stream's components into one window that's reset between renders, so the SSR platform
 * is evaluated once per stream. Components completed by the same chunk render together, so the cost
 * of a render is paid per chunk rather than per component.
 * @param options the caller's options
 * @returns the tags to render, `render()` for each batch of components, and `close()` when the
 * stream ends
 */
function createFragmentRenderer(options?: StreamToStringOptions) {
  const opts = normalizeRenderToStringOptions(options);
  opts.serializeToHtml = false;
  opts.fullDocument = false;
  opts.destroyWindow = false;
  opts.destroyDocument = false;
  opts.serializeShadowRootKey = serializeShadowRootKey(opts.serializeShadowRoot);
  // one page: hydration ids count across its components
  opts.docData = createDocData();

  const serializeOpts = { ...serializeOptions(opts), outerHtml: true, fullDocument: true };
  // a style is sent again only if it differs (`removeUnusedStyles` trims it per render)
  const sentStyles = new Set<string>();
  let win: MockWindow | null = null;

  const tags = new Set<string>();
  for (const tag of ssrComponentTags) {
    tags.add(tag);
    tags.add(transformTag(tag));
  }
  for (const tag of opts.excludeComponents ?? []) {
    tags.delete(tag);
  }

  const close = () => {
    try {
      win?.close();
    } catch {}
    win = null;
  };

  const serialize = (start: Node, end: Node) => {
    let out = '';
    for (let node = start.nextSibling; node && node !== end; node = node.nextSibling) {
      out += serializeNodeToHtml(node, serializeOpts);
    }
    return out;
  };

  const renderBatch = async (components: ComponentSegment[], results: SsrResults) => {
    try {
      const html = fragmentDocument(components);
      if (win) {
        resetWindowForReuse(win, html);
      } else {
        win = new MockWindow(html);
      }
      const doc = win.document;
      const markers = findMarkers(doc.body);

      await render(win, opts, results);

      const out = components.map((c, i) => {
        const start = markers[i * 2];
        const end = markers[i * 2 + 1];
        // e.g. a component inside `<tr>`, which the parser moves out of the table
        const intact =
          start?.nodeValue === FRAGMENT_START &&
          end?.nodeValue === FRAGMENT_END &&
          start.parentNode === end.parentNode &&
          start.nextSibling !== end;
        return intact ? serialize(start, end) : c.html;
      });

      let styles = '';
      for (const style of Array.from(doc.head.querySelectorAll(`style[${HYDRATED_STYLE_ID}]`))) {
        const css = serializeNodeToHtml(style, serializeOpts);
        if (!sentStyles.has(css)) {
          sentStyles.add(css);
          styles += css;
        }
      }
      out[0] = styles + out[0];
      return out;
    } catch (e) {
      renderCatchError(results, e);
      // the window may be in an unknown state: render the next batch in a new one
      close();
      return components.map((c) => c.html);
    }
  };

  return {
    tags,
    close,
    /**
     * @param components the components to render
     * @returns the rendered markup of each, the first preceded by any styles they need that
     * weren't sent yet. A component that couldn't be rendered is returned unchanged.
     */
    async render(components: ComponentSegment[]) {
      const results = generateHydrateResults(opts);
      const out = hasError(results.diagnostics)
        ? components.map((c) => c.html)
        : await renderBatch(components, results);
      options?.onResults?.(results);
      return out;
    },
  };
}

/**
 * The fragment marker comments under `node`, in document order.
 * @param node the node to search
 * @param found the markers found so far
 * @returns the markers
 */
function findMarkers(node: Node, found: Node[] = []): Node[] {
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.nodeType === 8) {
      if (child.nodeValue === FRAGMENT_START || child.nodeValue === FRAGMENT_END) {
        found.push(child);
      }
    } else if (child.nodeType === 1) {
      findMarkers(child, found);
    }
  }
  return found;
}
