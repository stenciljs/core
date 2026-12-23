import { Component, h } from '@stencil/core';
import { expect, describe, it } from '@stencil/vitest';

import { newSpecPage } from '../../testing';

describe('hydrate raw text element', () => {
  it('style element text', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      render() {
        return (h as any)('style', null, 'div { color: red; }');
      }
    }
    const serverHydrated = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
      hydrateServerSide: true,
    });
    expect(serverHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated" s-id="1">
        <!--r.1-->
        <style c-id="1.0.0.0">
          div { color: red; }
        </style>
        <!--e.1-->
      </cmp-a>
    `);

    const clientHydrated = await newSpecPage({
      components: [CmpA],
      html: serverHydrated.root.outerHTML,
      hydrateClientSide: true,
    });

    expect(clientHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated">
        <!--r.1-->
        <style>
          div { color: red; }
        </style>
      </cmp-a>
    `);
  });

  it('style element text with a closing style tag', async () => {
    const css = 'p::after { content: "</style><b>x</b>"; }';
    @Component({ tag: 'cmp-a' })
    class CmpA {
      render() {
        return (h as any)('style', null, css);
      }
    }
    const serverHydrated = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
      hydrateServerSide: true,
    });
    expect(serverHydrated.root.outerHTML).toContain('content: "<\\/style><b>x</b>";');

    const clientHydrated = await newSpecPage({
      components: [CmpA],
      html: serverHydrated.root.outerHTML,
      hydrateClientSide: true,
    });

    expect(clientHydrated.root.querySelectorAll('style')).toHaveLength(1);
    expect(clientHydrated.root.querySelector('b')).toBeNull();
  });

  it('json script element text with a closing script tag', async () => {
    const data = { a: '</script><b>x</b>' };
    @Component({ tag: 'cmp-a' })
    class CmpA {
      render() {
        return (h as any)('script', { type: 'application/json' }, JSON.stringify(data));
      }
    }
    const serverHydrated = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
      hydrateServerSide: true,
    });
    expect(serverHydrated.root.outerHTML).toContain('{"a":"<\\/script><b>x</b>"}');

    const clientHydrated = await newSpecPage({
      components: [CmpA],
      html: serverHydrated.root.outerHTML,
      hydrateClientSide: true,
    });

    expect(clientHydrated.root.querySelectorAll('script')).toHaveLength(1);
    expect(clientHydrated.root.querySelector('b')).toBeNull();
  });
});
