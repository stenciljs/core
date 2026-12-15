import { Tokenizer, TokenizerMode, type Token } from 'parse5';

export interface StreamElement {
  name: string;
  attrs: Token.Attribute[];
}

export type StreamSegment =
  /** markup outside any component, passed through unchanged */
  | { type: 'html'; html: string }
  /** a complete top-level component element, and the elements open around it */
  | { type: 'component'; html: string; ancestors: StreamElement[] };

const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'basefont',
  'bgsound',
  'br',
  'col',
  'embed',
  'frame',
  'hr',
  'img',
  'input',
  'keygen',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

/** HTML elements whose content the tokenizer must read as text, not markup */
const TEXT_CONTENT_MODES: Record<string, (typeof TokenizerMode)[keyof typeof TokenizerMode]> = {
  iframe: TokenizerMode.RAWTEXT,
  noembed: TokenizerMode.RAWTEXT,
  noframes: TokenizerMode.RAWTEXT,
  noscript: TokenizerMode.RAWTEXT,
  plaintext: TokenizerMode.PLAINTEXT,
  script: TokenizerMode.SCRIPT_DATA,
  style: TokenizerMode.RAWTEXT,
  textarea: TokenizerMode.RCDATA,
  title: TokenizerMode.RCDATA,
  xmp: TokenizerMode.RAWTEXT,
};

/** Start tags that close an open `<p>` */
const P_CLOSERS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'details',
  'dialog',
  'div',
  'dl',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hgroup',
  'hr',
  'main',
  'menu',
  'nav',
  'ol',
  'p',
  'pre',
  'search',
  'section',
  'table',
  'ul',
]);

/** Start tags that close these open elements */
const IMPLIED_CLOSES: Record<string, string[]> = {
  dd: ['dd', 'dt'],
  dt: ['dd', 'dt'],
  li: ['li'],
  optgroup: ['optgroup', 'option'],
  option: ['option'],
  td: ['td', 'th'],
  th: ['td', 'th'],
  tr: ['td', 'th', 'tr'],
};

/** Elements inside `<svg>` / `<math>` whose content is HTML again */
const HTML_INTEGRATION_POINTS = new Set([
  'annotation-xml',
  'desc',
  'foreignobject',
  'mi',
  'mn',
  'mo',
  'ms',
  'mtext',
  'title',
]);

/**
 * Splits streamed HTML into markup that passes through unchanged and the complete markup of each
 * top-level component, so components can be rendered as soon as their end tag arrives.
 *
 * Tracks open elements to know where each component ends and what it's nested in. Like a browser,
 * it closes elements that omit their end tag, but only for the common cases (`<p>`, `<li>`,
 * table cells...), and only when the element is the innermost one open.
 *
 * Components inside `<template>` or SVG / MathML content are left alone, as a full-document
 * render leaves them.
 * @param componentTags tag names to render
 * @returns `write()` for each chunk and `end()` after the last; each returns the segments completed
 */
export function createStreamSegmenter(componentTags: ReadonlySet<string>) {
  const stack: StreamElement[] = [];
  let segments: StreamSegment[] = [];
  // input not yet emitted, starting at absolute offset `bufferStart`
  let buffer = '';
  let bufferStart = 0;
  let emitted = 0;
  let consumed = 0;
  let capture: { start: number; depth: number; ancestors: StreamElement[] } | null = null;

  const slice = (from: number, to: number) => buffer.slice(from - bufferStart, to - bufferStart);

  const emitHtml = (to: number) => {
    if (to > emitted) {
      segments.push({ type: 'html', html: slice(emitted, to) });
      emitted = to;
    }
  };

  const endCapture = (to: number) => {
    segments.push({
      type: 'component',
      html: slice(capture!.start, to),
      ancestors: capture!.ancestors,
    });
    emitted = to;
    capture = null;
  };

  const inForeignContent = () => {
    for (let i = stack.length - 1; i >= 0; i--) {
      const name = stack[i].name;
      if (HTML_INTEGRATION_POINTS.has(name)) return false;
      if (name === 'svg' || name === 'math') return true;
    }
    return false;
  };

  const inTemplate = () => stack.some((el) => el.name === 'template');

  const tokenEnd = (token: { location: Token.Location | null }) => {
    if (token.location) {
      consumed = Math.max(consumed, token.location.endOffset);
    }
  };

  const tokenizer: Tokenizer = new Tokenizer(
    { sourceCodeLocationInfo: true },
    {
      onStartTag(token) {
        const name = token.tagName;
        const closes = IMPLIED_CLOSES[name];
        let top = stack[stack.length - 1]?.name;
        while (top && ((top === 'p' && P_CLOSERS.has(name)) || closes?.includes(top))) {
          stack.pop();
          top = stack[stack.length - 1]?.name;
        }

        const foreign = inForeignContent();
        if (!capture && componentTags.has(name) && !foreign && !inTemplate()) {
          emitHtml(token.location!.startOffset);
          capture = {
            start: token.location!.startOffset,
            depth: stack.length,
            ancestors: [...stack],
          };
        }

        if (!VOID_ELEMENTS.has(name) && !(foreign && token.selfClosing)) {
          stack.push({ name, attrs: token.attrs });
        }
        if (!foreign && TEXT_CONTENT_MODES[name] !== undefined) {
          tokenizer.state = TEXT_CONTENT_MODES[name];
        }
        tokenizer.inForeignNode = inForeignContent();
        tokenEnd(token);
      },
      onEndTag(token) {
        tokenEnd(token);
        let i = stack.length - 1;
        while (i >= 0 && stack[i].name !== token.tagName) i--;
        if (i < 0) {
          // nothing to close
          return;
        }
        if (capture && i < capture.depth) {
          // closing an ancestor closes the component too, before this end tag
          endCapture(token.location!.startOffset);
        }
        stack.length = i;
        if (capture && stack.length <= capture.depth) {
          endCapture(token.location!.endOffset);
        }
        tokenizer.inForeignNode = inForeignContent();
      },
      onComment: tokenEnd,
      onDoctype: tokenEnd,
      onCharacter: tokenEnd,
      onNullCharacter: tokenEnd,
      onWhitespaceCharacter: tokenEnd,
      onEof() {},
    },
  );

  const done = () => {
    if (!capture) {
      emitHtml(consumed);
    }
    buffer = buffer.slice(emitted - bufferStart);
    bufferStart = emitted;
    const completed = segments;
    segments = [];
    return completed;
  };

  return {
    write(chunk: string) {
      buffer += chunk;
      tokenizer.write(chunk, false);
      return done();
    },
    end() {
      tokenizer.write('', true);
      const length = bufferStart + buffer.length;
      if (capture) {
        endCapture(length);
      }
      consumed = length;
      return done();
    },
  };
}

export type ComponentSegment = Extract<StreamSegment, { type: 'component' }>;

/** Comments that bracket each component in a {@link fragmentDocument}. */
export const FRAGMENT_START = 's-stream';
export const FRAGMENT_END = '/s-stream';

/**
 * A document holding each component inside copies of the elements it was nested in, so it sees the
 * same ancestors (`closest()`, inherited `dir` / `lang` / mode...) as in the full page. Each is
 * bracketed by {@link FRAGMENT_START} / {@link FRAGMENT_END} comments.
 * @param components the components to render
 * @returns the document's markup
 */
export function fragmentDocument(components: Pick<ComponentSegment, 'html' | 'ancestors'>[]) {
  const attrs = (el?: StreamElement) =>
    el ? el.attrs.map((a) => ` ${a.name}="${escapeAttr(a.value)}"`).join('') : '';
  // `<html>` and `<body>` occur once, so every component shares them
  const ancestors = components[0]?.ancestors ?? [];
  const htmlEl = ancestors.find((el) => el.name === 'html');
  const bodyEl = ancestors.find((el) => el.name === 'body');

  const body = components
    .map(({ html, ancestors }) => {
      const wrappers = ancestors.filter(
        (el) => el.name !== 'html' && el.name !== 'head' && el.name !== 'body',
      );
      const opens = wrappers.map((el) => `<${el.name}${attrs(el)}>`).join('');
      const closes = wrappers
        .map((el) => `</${el.name}>`)
        .reverse()
        .join('');
      return `${opens}<!--${FRAGMENT_START}-->${html}<!--${FRAGMENT_END}-->${closes}`;
    })
    .join('');
  return `<!doctype html><html${attrs(htmlEl)}><head></head><body${attrs(bodyEl)}>${body}</body></html>`;
}

const escapeAttr = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
