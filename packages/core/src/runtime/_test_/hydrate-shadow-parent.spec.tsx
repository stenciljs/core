import { Component, h, Host } from '@stencil/core';
import { expect, describe, it } from '@stencil/vitest';

import { newSpecPage } from '../../testing';

describe('hydrate, shadow parent', () => {
  it('slot depth 1, text w/out vdom', async () => {
    @Component({
      tag: 'cmp-a',
      encapsulation: { type: 'shadow' },
    })
    class CmpA {
      render() {
        return (
          <Host>
            <div>
              <slot></slot>
            </div>
          </Host>
        );
      }
    }

    // @ts-ignore
    const serverHydrated = await newSpecPage({
      components: [CmpA],
      html: `
        <cmp-a>middle</cmp-a>
      `,
      hydrateServerSide: true,
      serializeShadowRoot: 'scoped',
    });
    expect(serverHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated" s-id="1">
        <!--r.1-->
        <!--o.0.1.-->
        <div c-id="1.0.0.0">
          <slot_s c-id="1.1.1.0">
            <!--t.0.1-->
            middle
          </slot_s>
        </div>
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

    expect(clientHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated">
        <mock:shadow-root>
          <div>
            <slot></slot>
          </div>
        </mock:shadow-root>
        middle
      </cmp-a>
    `);
  });

  it('slot, text w/out vdom', async () => {
    @Component({
      tag: 'cmp-a',
      encapsulation: { type: 'shadow' },
    })
    class CmpA {
      render() {
        return (
          <Host>
            top
            <slot></slot>
            bottom
          </Host>
        );
      }
    }

    // @ts-ignore
    const serverHydrated = await newSpecPage({
      components: [CmpA],
      html: `
        <cmp-a>middle</cmp-a>
      `,
      hydrateServerSide: true,
      serializeShadowRoot: 'scoped',
    });
    expect(serverHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated" s-id="1">
        <!--r.1-->
        <!--o.0.1.-->
        <!--t.1.0.0.0-->
        top
        <slot_s c-id="1.1.0.1">
          <!--t.0.1-->
          middle
        </slot_s>
        <!--t.1.2.0.2-->
        bottom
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

    expect(clientHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated">
        <mock:shadow-root>
          top
          <slot></slot>
          bottom
        </mock:shadow-root>
        middle
      </cmp-a>
    `);
  });

  it('no slot, child shadow text', async () => {
    @Component({
      tag: 'cmp-a',
      encapsulation: { type: 'shadow' },
    })
    class CmpA {
      render() {
        return <Host>shadow-text</Host>;
      }
    }

    // @ts-ignore
    const serverHydrated = await newSpecPage({
      components: [CmpA],
      html: `
        <cmp-a></cmp-a>
      `,
      hydrateServerSide: true,
      serializeShadowRoot: 'scoped',
    });
    expect(serverHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated" s-id="1">
        <!--r.1-->
        <!--t.1.0.0.0-->
        shadow-text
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

    expect(clientHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated">
        <mock:shadow-root>
          shadow-text
        </mock:shadow-root>
      </cmp-a>
    `);
  });

  it('named slot and slot depth 1', async () => {
    @Component({
      tag: 'cmp-a',
      encapsulation: { type: 'shadow' },
    })
    class CmpA {
      render() {
        return (
          <Host>
            <div>
              <slot></slot>
            </div>
            <slot name='fixed'></slot>
          </Host>
        );
      }
    }

    // @ts-ignore
    const serverHydrated = await newSpecPage({
      components: [CmpA],
      html: `
        <cmp-a></cmp-a>
      `,
      hydrateServerSide: true,
      serializeShadowRoot: 'scoped',
    });
    expect(serverHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated" s-id="1">
        <!--r.1-->
        <div c-id="1.0.0.0">
          <slot_s c-id="1.1.1.0"></slot_s>
        </div>
        <slot_s name="fixed" c-id="1.2.0.1"></slot_s>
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

    expect(clientHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated">
        <mock:shadow-root>
          <div>
            <slot></slot>
          </div>
          <slot name="fixed"></slot>
        </mock:shadow-root>
      </cmp-a>
    `);
  });

  it('nested cmp-b, parent text light-dom slot', async () => {
    @Component({ tag: 'cmp-a', encapsulation: { type: 'shadow' } })
    class CmpA {
      render() {
        return (
          <Host>
            <cmp-b>cmp-a-light-dom</cmp-b>
          </Host>
        );
      }
    }
    @Component({ tag: 'cmp-b' })
    class CmpB {
      render() {
        return (
          <Host>
            <slot></slot>
          </Host>
        );
      }
    }
    // @ts-ignore
    const serverHydrated = await newSpecPage({
      components: [CmpA, CmpB],
      html: `<cmp-a></cmp-a>`,
      hydrateServerSide: true,
      serializeShadowRoot: 'scoped',
    });
    expect(serverHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated" s-id="1">
        <!--r.1-->
        <cmp-b class="hydrated" c-id="1.0.0.0" s-id="2">
          <!--r.2-->
          <!--o.1.1-->
          <slot_s c-id="2.0.0.0">
            <!--t.1.1.1.0-->
            cmp-a-light-dom
          </slot_s>
          <!--e.2-->
        </cmp-b>
        <!--e.1-->
      </cmp-a>
    `);

    // @ts-ignore
    const clientHydrated = await newSpecPage({
      components: [CmpA, CmpB],
      html: serverHydrated.root.outerHTML,
      hydrateClientSide: true,
    });

    expect(clientHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated">
        <mock:shadow-root>
          <cmp-b class="hydrated">
            <!--r.2-->
            <slot_s>
              cmp-a-light-dom
            </slot_s>
          </cmp-b>
        </mock:shadow-root>
      </cmp-a>
    `);
    expect(clientHydrated.root).toEqualLightHtml(`
      <cmp-a class="hydrated"></cmp-a>
    `);
  });

  it('nested text, complicated slots', async () => {
    @Component({ tag: 'cmp-a', encapsulation: { type: 'shadow' } })
    class CmpA {
      render() {
        return (
          <Host>
            <section>
              <slot name='start'></slot>
              <slot name='secondary'></slot>
              <div>
                <slot></slot>
              </div>
              <slot name='primary'></slot>
              <slot name='end'></slot>
            </section>
          </Host>
        );
      }
    }
    // @ts-ignore
    const serverHydrated = await newSpecPage({
      components: [CmpA],
      html: `
        <cmp-a>
          Title
        </cmp-a>
      `,
      hydrateServerSide: true,
      serializeShadowRoot: 'scoped',
    });
    expect(serverHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated" s-id="1">
        <!--r.1-->
        <!--o.0.1.-->
        <section c-id="1.0.0.0">
          <slot_s name="start" c-id="1.1.1.0"></slot_s>
          <slot_s name="secondary" c-id="1.2.1.1"></slot_s>
          <div c-id="1.3.1.2">
            <slot_s c-id="1.4.2.0">
              <!--t.0.1-->
              Title
            </slot_s>
          </div>
          <slot_s name="primary" c-id="1.5.1.3"></slot_s>
          <slot_s name="end" c-id="1.6.1.4"></slot_s>
        </section>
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
          <section>
            <slot name="start"></slot>
            <slot name="secondary"></slot>
            <div>
              <slot></slot>
            </div>
            <slot name="primary"></slot>
            <slot name="end"></slot>
          </section>
        </mock:shadow-root>
        Title
      </cmp-a>
    `);
    expect(clientHydrated.root).toEqualLightHtml(`
    <cmp-a class="hydrated">
      Title
    </cmp-a>
  `);
  });

  it('root level component, nested shadow slot', async () => {
    @Component({ tag: 'ion-tab-button', encapsulation: { type: 'shadow' } })
    class TabButton {
      render() {
        return (
          <Host>
            <a>
              <slot></slot>
              <ion-ripple-effect></ion-ripple-effect>
            </a>
          </Host>
        );
      }
    }
    @Component({ tag: 'ion-badge', encapsulation: { type: 'shadow' } })
    class Badge {
      render() {
        return (
          <Host>
            <slot></slot>
          </Host>
        );
      }
    }
    @Component({ tag: 'ion-ripple-effect', encapsulation: { type: 'shadow' } })
    class RippleEffect {
      render() {
        return <Host></Host>;
      }
    }
    // @ts-ignore
    const serverHydrated = await newSpecPage({
      components: [Badge, RippleEffect, TabButton],
      html: `
        <ion-tab-button>
          <ion-badge>root-text</ion-badge>
        </ion-tab-button>
      `,
      hydrateServerSide: true,
      serializeShadowRoot: 'scoped',
    });
    expect(serverHydrated.root).toEqualHtml(`
      <ion-tab-button class="hydrated" s-id="1">
        <!--r.1-->
        <!--o.0.2.-->
        <a c-id="1.0.0.0">
          <slot_s c-id="1.1.1.0">
            <ion-badge class="hydrated" s-id="2" c-id="0.2">
              <!--r.2-->
              <!--o.0.4.-->
              <slot_s c-id="2.0.0.0">
                <!--t.0.4-->
                root-text
              </slot_s>
              <!--e.2-->
            </ion-badge>
          </slot_s>
          <ion-ripple-effect class="hydrated" c-id="1.2.1.1" s-id="3">
            <!--r.3-->
            <!--e.3-->
          </ion-ripple-effect>
        </a>
        <!--e.1-->
      </ion-tab-button>
    `);

    // @ts-ignore
    const clientHydrated = await newSpecPage({
      components: [Badge, RippleEffect, TabButton],
      html: serverHydrated.root.outerHTML,
      hydrateClientSide: true,
    });

    expect(clientHydrated.root).toEqualHtml(`
      <ion-tab-button class="hydrated">
        <mock:shadow-root>
          <a>
            <slot></slot>
            <ion-ripple-effect class="hydrated">
              <mock:shadow-root>
              </mock:shadow-root>
            </ion-ripple-effect>
          </a>
        </mock:shadow-root>
        <ion-badge class="hydrated">
          <mock:shadow-root>
            <slot></slot>
          </mock:shadow-root>
          root-text
        </ion-badge>
      </ion-tab-button>
    `);
  });

  it('nested cmp-b, parent slot', async () => {
    @Component({ tag: 'cmp-a', encapsulation: { type: 'shadow' } })
    class CmpA {
      render() {
        return <slot></slot>;
      }
    }
    @Component({ tag: 'cmp-b' })
    class CmpB {
      render() {
        return (
          <Host>
            <slot></slot>
          </Host>
        );
      }
    }
    // @ts-ignore
    const serverHydrated = await newSpecPage({
      components: [CmpA, CmpB],
      html: `<cmp-a><cmp-b>cmp-a-light-dom</cmp-b></cmp-a>`,
      hydrateServerSide: true,
      serializeShadowRoot: 'scoped',
    });

    expect(serverHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated" s-id="1">
        <!--r.1-->
        <!--o.0.1.-->
        <slot_s c-id="1.0.0.0">
          <cmp-b class="hydrated" s-id="2" c-id="0.1">
            <!--r.2-->
            <!--o.0.2-->
            <slot_s c-id="2.0.0.0">
              <!--t.0.2-->
              cmp-a-light-dom
            </slot_s>
            <!--e.2-->
          </cmp-b>
        </slot_s>
        <!--e.1-->
      </cmp-a>
    `);

    // @ts-ignore
    const clientHydrated = await newSpecPage({
      components: [CmpA, CmpB],
      html: serverHydrated.root.outerHTML,
      hydrateClientSide: true,
    });

    expect(clientHydrated.root).toEqualHtml(`
      <cmp-a class="hydrated">
        <mock:shadow-root>
          <slot></slot>
        </mock:shadow-root>
        <cmp-b class="hydrated">
          <!--r.2-->
          <slot_s>
            cmp-a-light-dom
          </slot_s>
        </cmp-b>
      </cmp-a>
    `);

    expect(clientHydrated.root).toEqualLightHtml(`
      <cmp-a class="hydrated">
        <cmp-b class="hydrated">
          <!--r.2-->
          <slot_s>
            cmp-a-light-dom
          </slot_s>
        </cmp-b>
      </cmp-a>
    `);
  });
});
