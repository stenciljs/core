import { describe, it, expect, beforeEach } from '@stencil/vitest';

import { MockDocument } from '../document';
import { EMPTY_ELEMENTS, serializeNodeToHtml } from '../serialize-node';

describe('serializeNodeToHtml', () => {
  let doc: MockDocument;
  beforeEach(() => {
    doc = new MockDocument();
  });

  it('remove most whitespace between elements, but not all of it when not in pretty print', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<div>\n\n\n   <span></span>\t\t  \n<b></b><code>  \t<b>var</b>    <span>88 </span>  </code>  </div>`;

    const html = serializeNodeToHtml(elm);
    expect(html).toBe(
      `<div> <span></span> <b></b><code>  \t<b>var</b>    <span>88 </span>  </code> </div>`,
    );
  });

  it('remove most whitespace in text nodes, but not all of it when not in pretty print', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<div><span>var \n \t </span><b>\n\n\n\t     value\n\n\n\n\n    \t</b><span>    =</span><code>     88     </code>;</div>`;

    const html = serializeNodeToHtml(elm);
    expect(html).toBe(
      `<div><span>var </span><b> value </b><span> =</span><code>     88     </code>;</div>`,
    );
  });

  it('keep a no-break space at the edge of a text node and in a text node of its own', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<p>&nbsp;Hi&nbsp;</p><span>&nbsp;</span><p>Price:&nbsp;<b>5</b></p><p> &nbsp; a &nbsp; </p>`;

    const html = serializeNodeToHtml(elm);
    expect(html).toBe(
      `<p>&nbsp;Hi&nbsp;</p><span>&nbsp;</span><p>Price:&nbsp;<b>5</b></p><p> &nbsp; a &nbsp; </p>`,
    );
    expect(elm.innerHTML).toBe(html);
  });

  it('keep a no-break space at the edge of a text node and in a text node of its own, pretty', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<p>&nbsp;Hi&nbsp;</p><span>&nbsp;</span>`;

    const html = serializeNodeToHtml(elm, { prettyHtml: true });
    expect(html).toBe(`<p>\n  &nbsp;Hi&nbsp;\n</p>\n<span>\n  &nbsp;\n</span>`);
  });

  it('keep the Unicode spaces that are not HTML whitespace at the edge of a text node', () => {
    const elm = doc.createElement('div');

    elm.appendChild(doc.createElement('p')).appendChild(doc.createTextNode('\u3000a\u2003'));
    elm.appendChild(doc.createElement('p')).appendChild(doc.createTextNode('\ufeff'));

    const html = serializeNodeToHtml(elm);
    expect(html).toBe(`<p>\u3000a\u2003</p><p>\ufeff</p>`);
  });

  it('keep a Unicode space that is not HTML whitespace at the edge of the whole output', () => {
    const elm = doc.createElement('div');
    elm.appendChild(doc.createTextNode('\u3000a\u2003'));
    expect(serializeNodeToHtml(elm)).toBe(`\u3000a\u2003`);

    const padded = doc.createElement('div');
    padded.appendChild(doc.createTextNode(' \n a \t'));
    expect(serializeNodeToHtml(padded)).toBe('a');
  });

  it('do not add extra indentation when pretty print <pre><code>', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<section><article><pre><code><span>88</span></code></pre></article></section>`;

    const html = serializeNodeToHtml(elm, { prettyHtml: true });
    expect(html).toBe(
      `<section>\n  <article><pre><code><span>88</span></code></pre>\n  </article>\n</section>`,
    );
  });

  it('do not pretty print <pre><code>', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<pre><code><span>88</span></code></pre>`;

    const html = serializeNodeToHtml(elm, { prettyHtml: true });
    expect(html).toBe(`<pre><code><span>88</span></code></pre>`);
  });

  it('do not pretty print <pre><code> w/ highlights and new', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<pre><code><span>install</span> cordova-plugin-purchase\nnpx cap update</code></pre>`;

    const html = serializeNodeToHtml(elm, { prettyHtml: true });
    expect(html).toBe(
      `<pre><code><span>install</span> cordova-plugin-purchase\nnpx cap update</code></pre>`,
    );
  });

  it('do not pretty print <pre><code> w/ html comments', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<pre><code><span><!--a-->88</span>c<!--b--></code></pre>`;

    const html = serializeNodeToHtml(elm, { prettyHtml: true });
    expect(html).toBe(`<pre><code><span><!--a-->88</span>c<!--b--></code></pre>`);
  });

  it('do not pretty print <script>', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<script>value = '';</script>`;

    const html = serializeNodeToHtml(elm, { prettyHtml: true });
    expect(html).toBe(`<script>value = '';</script>`);
  });

  it('do not remove whitespace within <code>', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `
      <p>
        <code>
          <span>var</span>
          <b>value</b>
          <strong>=</strong>
          <em>88</em><i>;</i>
        </code>
      </p>
    `;

    const html = serializeNodeToHtml(elm);
    expect(html).toBe(`<p> <code>
          <span>var</span>
          <b>value</b>
          <strong>=</strong>
          <em>88</em><i>;</i>
        </code> </p>`);
  });

  it('pretty print with comments', () => {
    const elm = doc.createElement('div');
    elm.innerHTML = `
      <p>
        <!--comment1-->
        <!--comment2-->
        <span>
          Hello
        </span>
        <!--comment3-->
        <!--comment4-->
      </p>
    `;

    expect(elm).toEqualHtml(`
      <div>
        <p>
          <!--comment1-->
          <!--comment2-->
          <span>
            Hello
          </span>
          <!--comment3-->
          <!--comment4-->
        </p>
      </div>
    `);
  });

  it('shadow root to template', () => {
    const elm = doc.createElement('cmp-a');
    expect(elm.shadowRoot).toEqual(null);

    const shadowRoot = elm.attachShadow({ mode: 'open' });
    expect(shadowRoot.nodeType).toEqual(11);
    expect(elm.shadowRoot.nodeType).toEqual(11);

    expect(shadowRoot.host).toEqual(elm);

    const shadowTop = doc.createElement('article');
    shadowTop.innerHTML = 'shadow top';
    shadowRoot.appendChild(shadowTop);

    const slot = doc.createElement('slot');
    shadowRoot.appendChild(slot);

    const shadowBottom = doc.createElement('section');
    shadowBottom.innerHTML = 'shadow bottom';
    shadowRoot.appendChild(shadowBottom);

    elm.innerHTML = '<div>light dom</div>';

    expect(elm).toEqualHtml(`
      <cmp-a>
        <mock:shadow-root>
          <article>
            shadow top
          </article>
          <slot></slot>
          <section>
            shadow bottom
          </section>
        </mock:shadow-root>
        <div>
          light dom
        </div>
      </cmp-a>
    `);
  });

  it('shadow root to template with focus delegation', () => {
    const elm = doc.createElement('cmp-a');
    expect(elm.shadowRoot).toEqual(null);

    const shadowRoot = elm.attachShadow({ mode: 'open', delegatesFocus: true });
    expect(shadowRoot.nodeType).toEqual(11);
    expect(elm.shadowRoot.nodeType).toEqual(11);

    expect(shadowRoot.host).toEqual(elm);
    expect(elm.outerHTML).toContain('<template shadowrootmode="open" shadowrootdelegatesfocus');
  });

  it('shadow root with focus delegation matches toEqualHtml', () => {
    const elm = doc.createElement('my-tag');
    elm.setAttribute('tabindex', '0');
    const shadowRoot = elm.attachShadow({ mode: 'open', delegatesFocus: true });

    const div = doc.createElement('div');
    div.innerHTML = 'test content';
    shadowRoot.appendChild(div);

    // Test that the serialized output matches the expected format
    // This ensures shadowrootdelegatesfocus appears without ="" when compared
    expect(elm).toEqualHtml(`
      <my-tag tabindex="0">
        <mock:shadow-root shadowrootdelegatesfocus>
          <div>
            test content
          </div>
        </mock:shadow-root>
      </my-tag>
    `);
  });

  it('shadow root to template with clonable', () => {
    const elm = doc.createElement('cmp-a');
    const shadowRoot = elm.attachShadow({ mode: 'open', clonable: true });
    expect(shadowRoot.host).toEqual(elm);
    expect(elm.outerHTML).toContain('<template shadowrootmode="open" shadowrootclonable');
  });

  it('shadow root to template with serializable', () => {
    const elm = doc.createElement('cmp-a');
    const shadowRoot = elm.attachShadow({ mode: 'open', serializable: true });
    expect(shadowRoot.host).toEqual(elm);
    expect(elm.outerHTML).toContain('<template shadowrootmode="open" shadowrootserializable');
  });

  it('shadow root with delegatesFocus, clonable and serializable combined', () => {
    const elm = doc.createElement('cmp-a');
    elm.attachShadow({ mode: 'open', delegatesFocus: true, clonable: true, serializable: true });
    expect(elm.outerHTML).toContain(
      '<template shadowrootmode="open" shadowrootdelegatesfocus shadowrootclonable shadowrootserializable',
    );
  });

  it('shadow root to template with referenceTarget', () => {
    const elm = doc.createElement('cmp-a');
    const shadowRoot = elm.attachShadow({ mode: 'open', referenceTarget: 'a"b' });
    expect(shadowRoot.referenceTarget).toBe('a"b');
    expect(elm.outerHTML).toContain(
      '<template shadowrootmode="open" shadowrootreferencetarget="a&quot;b"',
    );
  });

  it('shadow root without referenceTarget omits the attribute', () => {
    const elm = doc.createElement('cmp-a');
    elm.attachShadow({ mode: 'open' });
    expect(elm.outerHTML).not.toContain('shadowrootreferencetarget');
  });

  it("skips a hydrated host's declarative shadow root but keeps its other templates", () => {
    const elm = doc.createElement('div');

    elm.innerHTML =
      `<my-cmp s-id="1"><template shadowrootmode="open"><b>old</b></template>` +
      `<template id="a"></template><template id="b"><i>c</i></template></my-cmp>`;

    expect(serializeNodeToHtml(elm)).toBe(
      `<my-cmp s-id="1"><template id="a"></template><template id="b"><i>c</i></template></my-cmp>`,
    );
  });

  it('treat an element with only removed comments as empty, pretty', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<section><!--a--></section>`;

    const html = serializeNodeToHtml(elm, { prettyHtml: true, removeHtmlComments: true });
    expect(html).toBe(`<section></section>`);
  });

  it('treat an element with only removed comments and whitespace as empty, pretty', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<section>\n  <!--a-->\n</section>`;

    const html = serializeNodeToHtml(elm, { prettyHtml: true, removeHtmlComments: true });
    expect(html).toBe(`<section></section>`);
  });

  it('treat an element with only removed comments as empty', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<section><!--a--><!--b--></section>`;

    const html = serializeNodeToHtml(elm, { removeHtmlComments: true });
    expect(html).toBe(`<section></section>`);
  });

  it('keep content next to removed comments, pretty', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<section><!--a-->88</section>`;

    const html = serializeNodeToHtml(elm, { prettyHtml: true, removeHtmlComments: true });
    expect(html).toBe(`<section>\n  88\n</section>`);
  });

  it('keep comments when they are not removed, pretty', () => {
    const elm = doc.createElement('div');

    elm.innerHTML = `<section><!--a--></section>`;

    const html = serializeNodeToHtml(elm, { prettyHtml: true });
    expect(html).toBe(`<section>\n  <!--a-->\n</section>`);
  });

  it('shadow root with only removed comments in the light dom, pretty', () => {
    const elm = doc.createElement('cmp-a');
    const shadowRoot = elm.attachShadow({ mode: 'open' });
    shadowRoot.appendChild(doc.createElement('article'));
    elm.appendChild(doc.createComment('a'));

    const html = serializeNodeToHtml(elm, {
      prettyHtml: true,
      removeHtmlComments: true,
      outerHtml: true,
    });
    expect(html).toBe(
      `<cmp-a>\n  <template shadowrootmode="open">\n    <article></article>\n  </template>\n</cmp-a>`,
    );
  });

  it('style', () => {
    const input = `<style>     \n    text   \n\n</style>`;
    doc.body.innerHTML = input;

    const output = serializeNodeToHtml(doc.body);
    expect(output).toBe(`<style>text</style>`);
  });

  it('template', () => {
    const input = `<template>text</template>`;
    doc.body.innerHTML = input;

    const output = serializeNodeToHtml(doc.body);
    expect(output).toBe(`<template>text</template>`);
  });

  it('svg', () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"></svg>`;
    doc.body.innerHTML = input;

    const output = serializeNodeToHtml(doc.body);
    expect(input).toBe(output);
  });

  it('remove boolean attributes', () => {
    const input = `<input type="checkbox" checked="">`;
    doc.body.innerHTML = input;

    const output = serializeNodeToHtml(doc.body, { removeBooleanAttributeQuotes: true });
    expect(output).toBe(`<input type="checkbox" checked>`);
  });

  it('do not collapse boolean attributes', () => {
    const input = `<input type="checkbox" checked="">`;
    doc.body.innerHTML = input;

    const output = serializeNodeToHtml(doc.body);
    expect(input).toBe(output);
  });

  it('do not remove empty attrs', () => {
    const elm = doc.createElement('button');

    elm.setAttribute('class', '');
    elm.setAttribute('dir', '');
    elm.setAttribute('my-attr', '');
    elm.setAttribute('id', '');
    elm.setAttribute('data-custom', '');
    elm.setAttribute('lang', '');
    elm.setAttribute('name', '');
    elm.setAttribute('title', '');

    const html = serializeNodeToHtml(elm, { outerHtml: true, removeEmptyAttributes: false });
    expect(html).toBe(
      `<button class="" dir="" my-attr="" id="" data-custom="" lang="" name="" title=""></button>`,
    );
  });

  it('remove empty attrs', () => {
    const elm = doc.createElement('button');

    elm.setAttribute('class', '');
    elm.setAttribute('dir', '');
    elm.setAttribute('my-attr', '');
    elm.setAttribute('id', '');
    elm.setAttribute('data-custom', '');
    elm.setAttribute('lang', '');
    elm.setAttribute('name', '');
    elm.setAttribute('title', '');

    const html = serializeNodeToHtml(elm, { outerHtml: true });
    expect(html).toBe(`<button my-attr="" data-custom></button>`);
  });

  it('set attributes, pretty', () => {
    const elm = doc.createElement('button');
    elm.setAttribute('type', 'submit');
    elm.setAttribute('id', 'btn');
    elm.textContent = `Text`;
    const html = serializeNodeToHtml(elm, { outerHtml: true, prettyHtml: true });
    expect(html).toBe(`<button id="btn" type="submit">
  Text
</button>`);
  });

  it('set attributes', () => {
    const elm = doc.createElement('button');
    elm.setAttribute('type', 'submit');
    elm.setAttribute('id', 'btn');
    elm.textContent = `Text`;
    const html = serializeNodeToHtml(elm, { outerHtml: true });
    expect(html).toBe(`<button type="submit" id="btn">Text</button>`);
  });

  it('do not entity-escape script text', () => {
    const elm = doc.createElement('script');
    elm.innerHTML = `if (true && false) { console.log('hi); }`;
    const html = serializeNodeToHtml(elm, { outerHtml: true });
    expect(html).toBe(`<script>if (true && false) { console.log('hi); }</script>`);
  });

  it('empty document', () => {
    const html = serializeNodeToHtml(doc);
    expect(html).toBe(`<!doctype html><html><head></head><body></body></html>`);
  });

  it('empty document, pretty', () => {
    const html = serializeNodeToHtml(doc, { prettyHtml: true });
    expect(html).toBe(`<!doctype html>
<html>
  <head></head>
  <body></body>
</html>`);
  });

  it('script innerHTML', () => {
    const input = `x<y && a>b`;
    const scriptElm = doc.createElement('script');
    scriptElm.innerHTML = input;
    expect(scriptElm.innerHTML).toBe(input);
  });

  it.each([...EMPTY_ELEMENTS])("does not add a closing tag for '%s'", (voidElm) => {
    if (voidElm === 'frame') {
      // 'frame' is a non-HTML5 compatible/deprecated element.
      // Stencil technically still supports it, but it doesn't get rendered as a child element, so let's just skip it
      return;
    }

    const elm = doc.createElement('div');

    elm.innerHTML = `<${voidElm}>`;

    const html = serializeNodeToHtml(elm, { prettyHtml: true });
    expect(html).toBe(`<${voidElm}>`);
  });

  describe('style attribute', () => {
    it('escapes double quotes in a style value', () => {
      const elm = doc.createElement('div');
      const p = doc.createElement('p');
      p.style.fontFamily = '"Open Sans", sans-serif';
      elm.appendChild(p);

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<p style="font-family: &quot;Open Sans&quot;, sans-serif;"></p>`);
    });

    it('escapes double quotes in a style value that wraps onto its own line', () => {
      const elm = doc.createElement('div');
      const p = doc.createElement('p');
      p.style.fontFamily = '"Open Sans", sans-serif';
      elm.appendChild(p);

      const html = serializeNodeToHtml(elm, { approximateLineWidth: 10 });
      expect(html).toBe(`<p\nstyle="font-family: &quot;Open Sans&quot;, sans-serif;"></p>`);
    });

    it('keeps escaped quotes from parsed HTML inside the style attribute', () => {
      const elm = doc.createElement('div');
      elm.innerHTML = `<p style="font-family: x&quot;&gt;&lt;img src=x onerror=alert(1)&gt;">text</p>`;

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<p style="font-family: x&quot;><img src=x onerror=alert(1)>;">text</p>`);
      expect(elm.querySelector('img')).toBeNull();
    });

    it('escapes ampersands in a style value', () => {
      const elm = doc.createElement('div');
      const p = doc.createElement('p');
      p.style.backgroundImage = 'url("a.png?x=1&y=2")';
      elm.appendChild(p);

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<p style="background-image: url(&quot;a.png?x=1&amp;y=2&quot;);"></p>`);
    });
  });

  describe('attribute names', () => {
    it('drops a name starting with `=` after an attribute written without a value', () => {
      const div = doc.createElement('div');
      div.setAttribute('allowfullscreen', '');
      div.setAttribute('data-a', '');
      const attr = doc.createAttribute('=x');
      attr.value = '" data-y="1';
      div.attributes.setNamedItem(attr);

      const html = serializeNodeToHtml(div, {
        outerHtml: true,
        removeBooleanAttributeQuotes: true,
        removeEmptyAttributes: true,
      });
      expect(html).not.toContain('data-y');

      const container = doc.createElement('div');
      container.innerHTML = html;
      expect(container.firstElementChild.hasAttribute('data-y')).toBe(false);
    });

    it('drops a parsed attribute whose name starts with `=`', () => {
      const container = doc.createElement('div');
      container.innerHTML = '<div =x data-a="1"></div>';

      const div = container.firstElementChild;
      expect(div.attributes.length).toBe(1);
      expect(serializeNodeToHtml(container)).toBe('<div data-a="1"></div>');
    });

    it('serializes a custom namespace attribute by its qualified name', () => {
      const div = doc.createElement('div');
      div.setAttributeNS('urn:x" data-y="1', 'p:a', 'v');

      const html = serializeNodeToHtml(div, { outerHtml: true });
      expect(html).toBe('<div p:a="v"></div>');
    });

    it('serializes an unprefixed custom namespace attribute by its local name', () => {
      const div = doc.createElement('div');
      div.setAttributeNS('urn:x', 'a', 'v');

      expect(serializeNodeToHtml(div, { outerHtml: true })).toBe('<div a="v"></div>');
    });

    it('skips an invalid name added through the attribute map when serializing', () => {
      const div = doc.createElement('div');
      const attr = doc.createAttribute('a"b c>');
      attr.value = 'v';
      div.attributes.setNamedItem(attr);
      div.setAttribute('data-x', '1');

      expect(serializeNodeToHtml(div, { outerHtml: true })).toBe('<div data-x="1"></div>');
    });
  });

  describe('raw text elements', () => {
    const reparse = (html: string) => {
      const container = doc.createElement('div');
      container.innerHTML = html;
      return container;
    };

    it('escapes a closing script tag inside script text', () => {
      const data = { a: '</script><b>x</b>' };
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.setAttribute('type', 'application/ld+json');
      script.textContent = JSON.stringify(data);
      elm.appendChild(script);

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<script type="application/ld+json">{"a":"<\\/script><b>x</b>"}</script>`);

      const reparsed = reparse(html);
      expect(reparsed.querySelectorAll('script')).toHaveLength(1);
      expect(reparsed.querySelector('b')).toBeNull();
      expect(JSON.parse(reparsed.querySelector('script').textContent)).toEqual(data);
    });

    it('escapes every closing script tag in any letter case', () => {
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.textContent = `var s = "</script>", t = "</ScRiPt><b>x</b>";`;
      elm.appendChild(script);

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<script>var s = "<\\/script>", t = "<\\/ScRiPt><b>x</b>";</script>`);
      expect(reparse(html).querySelectorAll('script')).toHaveLength(1);
      expect(reparse(html).querySelector('b')).toBeNull();
    });

    it('escapes a closing style tag in trimmed style text', () => {
      const elm = doc.createElement('div');
      const style = doc.createElement('style');
      style.textContent = `  p::after { content: "</style><b>x</b>"; }  `;
      elm.appendChild(style);

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<style>p::after { content: "<\\/style><b>x</b>"; }</style>`);

      const reparsed = reparse(html);
      expect(reparsed.querySelectorAll('style')).toHaveLength(1);
      expect(reparsed.querySelector('b')).toBeNull();
    });

    it('escapes closing tags in raw text with pretty html', () => {
      const elm = doc.createElement('div');
      const style = doc.createElement('style');
      style.textContent = 'p::after { content: "</style><b>x</b>"; }';
      const script = doc.createElement('script');
      script.appendChild(doc.createTextNode('var s = "</scr'));
      script.appendChild(doc.createTextNode('ipt><b>x</b>";'));
      elm.appendChild(style);
      elm.appendChild(script);
      elm.appendChild(doc.createElement('p'));

      const html = serializeNodeToHtml(elm, { prettyHtml: true });
      expect(html).toContain('p::after { content: "<\\/style><b>x</b>"; }');
      expect(html).toContain('var s = "<\\/script><b>x</b>";');

      const reparsed = reparse(html);
      expect(reparsed.querySelectorAll('style')).toHaveLength(1);
      expect(reparsed.querySelectorAll('script')).toHaveLength(1);
      expect(reparsed.querySelector('b')).toBeNull();
      expect(reparsed.querySelector('p')).not.toBeNull();
    });

    it('escapes a closing script tag split across text nodes', () => {
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.appendChild(doc.createTextNode('var s = "</scr'));
      script.appendChild(doc.createTextNode('ipt><b>x</b>";'));
      elm.appendChild(script);

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<script>var s = "<\\/script><b>x</b>";</script>`);

      const reparsed = reparse(html);
      expect(reparsed.querySelectorAll('script')).toHaveLength(1);
      expect(reparsed.querySelector('b')).toBeNull();
    });

    it('escapes a closing style tag split across text nodes', () => {
      const elm = doc.createElement('div');
      const style = doc.createElement('style');
      style.appendChild(doc.createTextNode('p::after { content: "</st'));
      style.appendChild(doc.createTextNode('yle><b>x</b>"; }'));
      elm.appendChild(style);

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<style>p::after { content: "<\\/style><b>x</b>"; }</style>`);

      const reparsed = reparse(html);
      expect(reparsed.querySelectorAll('style')).toHaveLength(1);
      expect(reparsed.querySelector('b')).toBeNull();
    });

    it('escapes a script tag after a comment opener in script text', () => {
      const data = { a: '<!--<script>' };
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.setAttribute('type', 'application/json');
      script.textContent = JSON.stringify(data);
      elm.appendChild(script);
      elm.appendChild(doc.createElement('p'));

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(
        `<script type="application/json">{"a":"<!--\\u003Cscript>"}</script><p></p>`,
      );

      const reparsed = reparse(html);
      expect(reparsed.querySelector('p')).not.toBeNull();
      expect(JSON.parse(reparsed.querySelector('script').textContent)).toEqual(data);
    });

    it('escapes a closing script tag written by a child element of a script', () => {
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.appendChild(doc.createElement('script'));
      elm.appendChild(script);
      elm.appendChild(doc.createElement('p'));

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<script><script><\\/script></script><p></p>`);

      const reparsed = reparse(html);
      expect(reparsed.querySelectorAll('script')).toHaveLength(1);
      expect(reparsed.querySelector('p')).not.toBeNull();
    });

    it.each([
      ['two comment openers', { a: '<!--', b: '<!--<script>' }],
      ['a comment opener after a script tag', { a: '<!--<script> x <!-- y' }],
    ])('escapes a script tag after the first unclosed comment opener with %s', (_, data) => {
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.setAttribute('type', 'application/json');
      script.textContent = JSON.stringify(data);
      elm.appendChild(script);
      elm.appendChild(doc.createElement('p'));

      const html = serializeNodeToHtml(elm);
      expect(html).not.toMatch(/<!--.*<script/);

      const reparsed = reparse(html);
      expect(reparsed.querySelectorAll('script')).toHaveLength(1);
      expect(reparsed.querySelector('p')).not.toBeNull();
      expect(JSON.parse(reparsed.querySelector('script').textContent)).toEqual(data);
    });

    it('escapes only the script tags after the last closed comment in script text', () => {
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.textContent = `<!-- a -->\nvar s = "<!--<script>";`;
      elm.appendChild(script);
      elm.appendChild(doc.createElement('p'));

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<script><!-- a -->\nvar s = "<!--\\u003Cscript>";</script><p></p>`);

      const reparsed = reparse(html);
      expect(reparsed.querySelectorAll('script')).toHaveLength(1);
      expect(reparsed.querySelector('p')).not.toBeNull();
    });

    it('escapes every script tag after an unclosed comment opener', () => {
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.textContent = `<!--\nvar s = "<script src=a.js>", t = "<script src=b.js>";`;
      elm.appendChild(script);
      elm.appendChild(doc.createElement('p'));

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(
        `<script><!--\nvar s = "\\u003Cscript src=a.js>", t = "\\u003Cscript src=b.js>";</script><p></p>`,
      );
      expect(reparse(html).querySelector('p')).not.toBeNull();
    });

    it.each([
      ['a tab', '\t'],
      ['a line feed', '\n'],
      ['a form feed', '\f'],
      ['a carriage return', '\r'],
      ['a slash', '/'],
    ])('escapes a script tag followed by %s after a comment opener', (_, delimiter) => {
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.textContent = `<!--\nvar s = "<script${delimiter}>";`;
      elm.appendChild(script);

      expect(serializeNodeToHtml(elm)).toBe(
        `<script><!--\nvar s = "\\u003Cscript${delimiter}>";</script>`,
      );
    });

    it('escapes a script tag after a comment opener in any letter case', () => {
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.textContent = `var s = "<!--<SCRIPT>";`;
      elm.appendChild(script);

      expect(serializeNodeToHtml(elm)).toBe(`<script>var s = "<!--\\u003CSCRIPT>";</script>`);
    });

    it('leaves a comment opener without a later script tag unchanged', () => {
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.textContent = `{"a":"<!--"}`;
      elm.appendChild(script);

      expect(serializeNodeToHtml(elm)).toBe(`<script>{"a":"<!--"}</script>`);
    });

    it('keeps a leading comment opener in a classic script', () => {
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.textContent = `<!--\ndocument.write('<script src="a.js"></script>');\n`;
      elm.appendChild(script);
      elm.appendChild(doc.createElement('p'));

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(
        `<script><!--\ndocument.write('\\u003Cscript src="a.js"><\\/script>');\n</script><p></p>`,
      );

      const reparsed = reparse(html);
      expect(reparsed.querySelectorAll('script')).toHaveLength(1);
      expect(reparsed.querySelector('p')).not.toBeNull();
    });

    it.each([
      ['a closed comment at the end', `<!-- a --> var s = "<!--<script>"; //-->`],
      ['a script tag before the comment opener', `var s = "<script>"; <!-- x`],
      ['a name that starts with script', `<!--\nif (i<scriptCount) {}`],
      ['a loop over a scripts list', `var s = "<!--"; for (var i = 0; i<scripts.length; i++) {}`],
    ])('leaves script text with %s unchanged', (_, text) => {
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.textContent = text;
      elm.appendChild(script);
      elm.appendChild(doc.createElement('p'));

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<script>${text}</script><p></p>`);
      expect(reparse(html).querySelector('p')).not.toBeNull();
    });

    it('leaves many comment openers in script text unchanged', () => {
      const text = '<!--'.repeat(50000);
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.textContent = text;
      elm.appendChild(script);

      const start = performance.now();
      const html = serializeNodeToHtml(elm);
      expect(performance.now() - start).toBeLessThan(1000);
      expect(html).toBe(`<script>${text}</script>`);
    });

    it('leaves a closed comment around script text unchanged', () => {
      const text = `<!--\nvar s = '<script><\\/script>';\n//-->`;
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.textContent = text;
      elm.appendChild(script);

      expect(serializeNodeToHtml(elm)).toBe(`<script>${text}</script>`);
    });

    it('leaves script innerHTML unescaped like browsers do', () => {
      const script = doc.createElement('script');
      script.textContent = 'var s = "</script>";';

      expect(script.innerHTML).toBe('var s = "</script>";');
    });

    it.each([
      ['noscript', 'noscript'],
      ['iframe', 'iframe'],
      ['noscript', 'NOSCRIPT'],
      ['iframe', 'IFRAME'],
    ])('escapes a closing %s tag written as %s inside its text', (tagName, closingTagName) => {
      const elm = doc.createElement('div');
      const rawTextElm = doc.createElement(tagName);
      rawTextElm.appendChild(doc.createTextNode(`</${closingTagName}><b>x</b>`));
      elm.appendChild(rawTextElm);

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<${tagName}>&lt;/${closingTagName}><b>x</b></${tagName}>`);

      const reparsed = reparse(html);
      expect(reparsed.querySelectorAll(tagName)).toHaveLength(1);
      expect(reparsed.querySelector('b')).toBeNull();
    });

    it('escapes an upper case closing style tag inside style text', () => {
      const elm = doc.createElement('div');
      const style = doc.createElement('style');
      style.textContent = `p::after { content: "</STYLE><b>x</b>"; }`;
      elm.appendChild(style);

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<style>p::after { content: "<\\/STYLE><b>x</b>"; }</style>`);
      expect(reparse(html).querySelector('b')).toBeNull();
    });

    it.each(['textarea', 'title', 'xmp', 'noembed', 'noframes'])(
      'escapes a closing %s tag in an attribute of a child element',
      (tagName) => {
        const elm = doc.createElement('div');
        const textOnlyElm = doc.createElement(tagName);
        const span = doc.createElement('span');
        span.setAttribute('title', `</${tagName}><b>x</b>`);
        textOnlyElm.appendChild(span);
        elm.appendChild(textOnlyElm);
        elm.appendChild(doc.createElement('p'));

        const html = serializeNodeToHtml(elm);
        expect(html).toBe(
          `<${tagName}><span title="&lt;/${tagName}><b>x</b>"></span></${tagName}><p></p>`,
        );

        const reparsed = reparse(html);
        expect(reparsed.querySelectorAll(tagName)).toHaveLength(1);
        expect(reparsed.querySelector('b')).toBeNull();
        expect(reparsed.querySelector('p')).not.toBeNull();
      },
    );

    it('leaves the children of an svg title unchanged', () => {
      const elm = doc.createElement('div');
      elm.innerHTML = '<svg><title><text data-x="</title>"></text></title></svg>';

      expect(serializeNodeToHtml(elm)).toBe(
        '<svg><title><text data-x="</title>"></text></title></svg>',
      );
    });

    it('escapes a closing script tag in a comment inside a script', () => {
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.appendChild(doc.createComment('</script><b>x</b>'));
      elm.appendChild(script);

      expect(serializeNodeToHtml(elm)).toBe(`<script><!--<\\/script><b>x</b>--></script>`);
    });

    it('escapes a closing title tag in a comment inside a title', () => {
      const elm = doc.createElement('div');
      const title = doc.createElement('title');
      title.appendChild(doc.createComment(' </TITLE><b>x</b> '));
      elm.appendChild(title);
      elm.appendChild(doc.createElement('p'));

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<title><!-- &lt;/TITLE><b>x</b> --></title><p></p>`);

      const reparsed = reparse(html);
      expect(reparsed.querySelectorAll('title')).toHaveLength(1);
      expect(reparsed.querySelector('b')).toBeNull();
      expect(reparsed.querySelector('p')).not.toBeNull();
    });

    it('leaves textarea text without element children unchanged', () => {
      const elm = doc.createElement('div');
      const textarea = doc.createElement('textarea');
      textarea.textContent = 'a < b && c > d </textarea>';
      elm.appendChild(textarea);

      expect(serializeNodeToHtml(elm)).toBe(
        `<textarea>a &lt; b &amp;&amp; c &gt; d &lt;/textarea&gt;</textarea>`,
      );
    });

    it('leaves raw text without its own closing tag unchanged', () => {
      const elm = doc.createElement('div');
      const script = doc.createElement('script');
      script.textContent = `if (a < b && c > d) { x = '</div></style>'; }`;
      elm.appendChild(script);

      const html = serializeNodeToHtml(elm);
      expect(html).toBe(`<script>if (a < b && c > d) { x = '</div></style>'; }</script>`);
    });
  });
});
