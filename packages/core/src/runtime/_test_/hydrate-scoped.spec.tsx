import { Component, h, Host } from '@stencil/core';
import { expect, describe, it } from '@stencil/vitest';

import { newSpecPage } from '../../testing';

describe('hydrate scoped', () => {
  it('converts shadow and slots to light dom via serializeShadowRoot', async () => {
    @Component({ tag: 'cmp-a', encapsulation: { type: 'shadow' } })
    class CmpA {
      render() {
        return (
          <Host>
            <article>
              <slot />
            </article>
          </Host>
        );
      }
    }

    const serverHydrated = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a>88mph</cmp-a>`,
      hydrateServerSide: true,
      serializeShadowRoot: 'scoped',
    });
    expect(serverHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated" s-id="1">
        <!--r.1-->
        <!--o.0.1.-->
        <article c-id="1.0.0.0">
          <slot_s c-id="1.1.1.0">
            <!--t.0.1-->
            88mph
          </slot_s>
        </article>
        <!--e.1-->
      </cmp-a>
    `);

    // @ts-ignore
    const clientHydrated = await newSpecPage({
      components: [CmpA],
      html: serverHydrated.root.outerHTML,
      hydrateClientSide: true,
    });

    expect(clientHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated">
        <mock:shadow-root>
          <article>
            <slot></slot>
          </article>
        </mock:shadow-root>
        88mph
      </cmp-a>
    `);
  });

  it('scoped, slot, light dom', async () => {
    @Component({ tag: 'cmp-a', encapsulation: { type: 'scoped' } })
    class CmpA {
      render() {
        return (
          <Host>
            <article>
              <slot />
            </article>
          </Host>
        );
      }
    }
    // @ts-ignore
    const serverHydrated = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a>88mph</cmp-a>`,
      hydrateServerSide: true,
    });
    expect(serverHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated" s-id="1">
        <!--r.1-->
        <!--o.0.1.c-->
        <article c-id="1.0.0.0">
          <slot_s c-id="1.1.1.0">
            <!--t.0.1-->
            88mph
          </slot_s>
        </article>
        <!--e.1-->
      </cmp-a>
    `);

    // @ts-ignore
    const clientHydrated = await newSpecPage({
      components: [CmpA],
      html: serverHydrated.root.outerHTML,
      hydrateClientSide: true,
    });
    expect(clientHydrated.root['s-id']).toBe('1');
    expect(clientHydrated.root['s-cr'].nodeType).toBe(8);
    expect(clientHydrated.root['s-cr']['s-cn']).toBe(true);

    expect(clientHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated sc-cmp-a-h">
        <!--r.1-->
        <article class="sc-cmp-a">
          <slot_s class="sc-cmp-a-s sc-cmp-a">
            88mph
          </slot_s>
        </article>
      </cmp-a>
    `);
  });

  it('root element, no slot', async () => {
    @Component({ tag: 'cmp-a', encapsulation: { type: 'scoped' } })
    class CmpA {
      render() {
        return (
          <Host>
            <p class='hi'>Hello</p>
          </Host>
        );
      }
    }
    // @ts-ignore
    const serverHydrated = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
      hydrateServerSide: true,
      serializeShadowRoot: 'scoped',
    });
    expect(serverHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated" s-id="1">
        <!--r.1-->
        <p class="hi" c-id="1.0.0.0">
          <!--t.1.1.1.0-->
          Hello
        </p>
        <!--e.1-->
      </cmp-a>
    `);

    const clientHydrated = await newSpecPage({
      components: [CmpA],
      html: serverHydrated.root.outerHTML,
      hydrateClientSide: true,
    });
    expect(clientHydrated.root['s-id']).toBe('1');
    expect(clientHydrated.root['s-cr'].nodeType).toBe(8);
    expect(clientHydrated.root['s-cr']['s-cn']).toBe(true);

    expect(clientHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated sc-cmp-a-h">
        <!--r.1-->
        <p class="hi sc-cmp-a">
          Hello
        </p>
      </cmp-a>
    `);
  });

  it('adds a scoped-slot class to the slot parent element', async () => {
    @Component({ tag: 'cmp-a', encapsulation: { type: 'scoped' } })
    class CmpA {
      render() {
        return (
          <Host>
            <div class='wrapper'>
              <p class='hi'>
                <slot />
              </p>
            </div>
          </Host>
        );
      }
    }
    // @ts-ignore
    const serverHydrated = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
      hydrateServerSide: true,
    });
    expect(serverHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated" s-id="1">
        <!--r.1-->
        <div class="wrapper" c-id="1.0.0.0">
          <p class="hi" c-id="1.1.1.0">
            <slot_s c-id="1.2.2.0"></slot_s>
          </p>
        </div>
        <!--e.1-->
      </cmp-a>
    `);

    const clientHydrated = await newSpecPage({
      components: [CmpA],
      html: serverHydrated.root.outerHTML,
      hydrateClientSide: true,
    });
    expect(clientHydrated.root.querySelector('p').className).toBe('hi sc-cmp-a');

    expect(clientHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated sc-cmp-a-h">
        <!--r.1-->
        <div class="wrapper sc-cmp-a">
          <p class="hi sc-cmp-a">
            <slot_s class="sc-cmp-a-s sc-cmp-a"></slot_s>
          </p>
        </div>
      </cmp-a>
    `);
  });

  it('adds scope classes to a styled shadow component serialized as scoped', async () => {
    @Component({
      tag: 'cmp-a',
      styles: '.inner { color: red; }',
      encapsulation: { type: 'shadow' },
    })
    class CmpA {
      render() {
        return (
          <div class='inner'>
            <slot />
          </div>
        );
      }
    }

    const serverHydrated = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a>Hello</cmp-a>`,
      hydrateServerSide: true,
      serializeShadowRoot: 'scoped',
    });

    expect(serverHydrated.root).toHaveClass('sc-cmp-a-h');
    expect(serverHydrated.root.querySelector('.inner')).toHaveClass('sc-cmp-a');
  });
});
