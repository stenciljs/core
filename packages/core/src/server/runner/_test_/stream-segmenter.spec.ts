import { describe, expect, it } from 'vitest';

import { createStreamSegmenter, fragmentDocument, type StreamSegment } from '../stream-segmenter';

const TAGS = new Set(['my-a', 'my-b']);

/** Segments for `chunks`, with adjacent markup merged so results don't depend on chunking. */
const segment = (chunks: string[]) => {
  const segmenter = createStreamSegmenter(TAGS);
  const all: StreamSegment[] = [];
  for (const chunk of chunks) all.push(...segmenter.write(chunk));
  all.push(...segmenter.end());
  return all.reduce<Array<{ html: string } | { cmp: string; ancestors: string[] }>>((out, s) => {
    const last = out[out.length - 1];
    if (s.type === 'html') {
      if (last && 'html' in last) last.html += s.html;
      else out.push({ html: s.html });
    } else {
      out.push({ cmp: s.html, ancestors: s.ancestors.map((a) => a.name) });
    }
    return out;
  }, []);
};

/** Every way of splitting `html` in two gives the same segments as the whole. */
const expectChunkingIndependent = (html: string) => {
  const whole = segment([html]);
  for (let i = 1; i < html.length; i++) {
    expect(segment([html.slice(0, i), html.slice(i)]), `split at ${i}`).toEqual(whole);
  }
  return whole;
};

describe('createStreamSegmenter', () => {
  it('passes markup without components through unchanged', () => {
    const html =
      '<!doctype html><html><head><title>a &amp; b</title></head><body><p>hi</p></body></html>';
    expect(expectChunkingIndependent(html)).toEqual([{ html }]);
  });

  it('splits out a top-level component with the elements open around it', () => {
    const html =
      '<html><body><main class="x"><my-a foo="1">text <b>bold</b></my-a></main></body></html>';
    expect(expectChunkingIndependent(html)).toEqual([
      { html: '<html><body><main class="x">' },
      { cmp: '<my-a foo="1">text <b>bold</b></my-a>', ancestors: ['html', 'body', 'main'] },
      { html: '</main></body></html>' },
    ]);
  });

  it('keeps nested components, including the same tag, inside the top-level one', () => {
    const html = '<my-a><my-a><my-b></my-b></my-a></my-a><my-b></my-b>';
    expect(expectChunkingIndependent(html)).toEqual([
      { cmp: '<my-a><my-a><my-b></my-b></my-a></my-a>', ancestors: [] },
      { cmp: '<my-b></my-b>', ancestors: [] },
    ]);
  });

  it('ignores component tags in text-only content, comments, templates and SVG', () => {
    const html =
      '<script>if (a<b) x("<my-a></my-a>")</script>' +
      '<style>my-a > p { color: red }</style>' +
      '<textarea><my-a></my-a></textarea>' +
      '<title><my-a></title>' +
      '<!-- <my-a></my-a> -->' +
      '<template><my-a></my-a></template>' +
      '<svg><my-a></my-a><path d="M0"/></svg>' +
      '<div title="<my-a>"></div>';
    expect(expectChunkingIndependent(html)).toEqual([{ html }]);
  });

  it('renders components inside an SVG foreignObject', () => {
    const html = '<svg><foreignObject><my-a></my-a></foreignObject></svg>';
    expect(segment([html])).toEqual([
      { html: '<svg><foreignObject>' },
      { cmp: '<my-a></my-a>', ancestors: ['svg', 'foreignobject'] },
      { html: '</foreignObject></svg>' },
    ]);
  });

  it('ends a component when an ancestor closes', () => {
    expect(expectChunkingIndependent('<div><my-a>x</div>tail')).toEqual([
      { html: '<div>' },
      { cmp: '<my-a>x', ancestors: ['div'] },
      { html: '</div>tail' },
    ]);
  });

  it('ends an unclosed component at the end of the stream', () => {
    expect(segment(['<p><my-a>x'])).toEqual([
      { html: '<p>' },
      { cmp: '<my-a>x', ancestors: ['p'] },
    ]);
  });

  it('closes elements that omit their end tag', () => {
    expect(segment(['<ul><li>a<li><my-a></my-a></ul><p>a<div><my-b></my-b></div>'])).toEqual([
      { html: '<ul><li>a<li>' },
      { cmp: '<my-a></my-a>', ancestors: ['ul', 'li'] },
      { html: '</ul><p>a<div>' },
      { cmp: '<my-b></my-b>', ancestors: ['div'] },
      { html: '</div>' },
    ]);
  });

  it('emits markup before a component as soon as it is complete', () => {
    const segmenter = createStreamSegmenter(TAGS);
    expect(segmenter.write('<div><span>hi</span><my-')).toEqual([
      { type: 'html', html: '<div><span>hi</span>' },
    ]);
    expect(segmenter.write('a>x')).toEqual([]);
    expect(segmenter.write('</my-a>')).toEqual([
      { type: 'component', html: '<my-a>x</my-a>', ancestors: [{ name: 'div', attrs: [] }] },
    ]);
  });
});

describe('fragmentDocument', () => {
  it('nests each component in copies of its ancestors, between marker comments', () => {
    const html = { name: 'html', attrs: [{ name: 'lang', value: 'fr' }] };
    const body = { name: 'body', attrs: [] };
    expect(
      fragmentDocument([
        {
          html: '<my-a></my-a>',
          ancestors: [
            html,
            body,
            { name: 'div', attrs: [{ name: 'data-x', value: 'a "b" & c' }] },
            { name: 'section', attrs: [] },
          ],
        },
        { html: '<my-b></my-b>', ancestors: [html, body] },
      ]),
    ).toBe(
      '<!doctype html><html lang="fr"><head></head><body>' +
        '<div data-x="a &quot;b&quot; &amp; c"><section><!--s-stream--><my-a></my-a><!--/s-stream--></section></div>' +
        '<!--s-stream--><my-b></my-b><!--/s-stream-->' +
        '</body></html>',
    );
  });
});
