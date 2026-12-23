import { Component, h, Prop } from '@stencil/core';
import { expect, describe, it } from '@stencil/vitest';
import { win } from 'virtual:platform';
import type { FunctionalComponent } from '@stencil/core';

import { newSpecPage } from '../../testing';

// a plain object with VNode fields; not made by h(), so it must never render as an element
const vnodeShaped = () => ({
  $flags$: 0,
  $tag$: 'b',
  $text$: null,
  $elm$: null,
  $children$: null,
  $attrs$: { class: 'from-object' },
});

const expectNoVNodeElements = (root: Element) => {
  expect(root.querySelector('b')).toBeNull();
  expect(root.querySelector('.from-object')).toBeNull();
};

describe('rendering object children', () => {
  @Component({ tag: 'cmp-a' })
  class CmpA {
    @Prop() data: any;
    render() {
      return <h2>{this.data}</h2>;
    }
  }

  const PassThrough: FunctionalComponent = (_props, children, utils) =>
    utils.map(children, (child) => child) as any;

  @Component({ tag: 'cmp-fn' })
  class CmpFn {
    @Prop() data: any;
    render() {
      return (
        <div>
          <PassThrough>
            text
            {this.data}
            <span>y</span>
          </PassThrough>
        </div>
      );
    }
  }

  // the spec platform rethrows the dropped-child dev error, so the update rejects
  const expectInvalidChild = (pending: Promise<unknown>) =>
    expect(pending).rejects.toThrow('vNode passed as children has unexpected type');

  describe.each([
    ['plain object', vnodeShaped],
    ['object parsed from JSON', () => JSON.parse(JSON.stringify(vnodeShaped()))],
  ])('VNode-shaped %s', (_label, make) => {
    describe.each([
      ['client render', {}],
      ['hydrateServerSide', { hydrateServerSide: true }],
      ['hydrateClientSide', { hydrateClientSide: true }],
    ])('%s', (_mode, opts) => {
      it('renders nothing when set as a property', async () => {
        const page = await newSpecPage({ components: [CmpA], html: `<cmp-a></cmp-a>`, ...opts });
        (page.root as any).data = make();
        await expectInvalidChild(page.waitForChanges());
        expect(page.root.querySelector('h2')).not.toBeNull();
        expectNoVNodeElements(page.root);
      });

      it('renders nothing through utils.map in a functional component', async () => {
        const page = await newSpecPage({ components: [CmpFn], html: `<cmp-fn></cmp-fn>`, ...opts });
        (page.root as any).data = make();
        await page.waitForChanges();
        expectNoVNodeElements(page.root);
        expect(page.root.querySelector('div').textContent).toBe('texty');
        expect(page.root.querySelector('span').textContent).toBe('y');
      });
    });

    it('renders nothing in the initial server-side render', async () => {
      await expectInvalidChild(
        newSpecPage({
          components: [CmpA],
          template: () => <cmp-a data={make()}></cmp-a>,
          hydrateServerSide: true,
        }),
      );
      const root = win.document.querySelector('cmp-a');
      expect(root.querySelector('h2')).not.toBeNull();
      expectNoVNodeElements(root);
    });
  });

  it('renders a VNode from h() passed as a property', async () => {
    const page = await newSpecPage({ components: [CmpA], html: `<cmp-a></cmp-a>` });
    (page.root as any).data = <b>x</b>;
    await page.waitForChanges();
    expect(page.root).toEqualHtml(`<cmp-a><h2><b>x</b></h2></cmp-a>`);
  });

  it('renders text and elements through utils.map', async () => {
    const page = await newSpecPage({ components: [CmpFn], html: `<cmp-fn></cmp-fn>` });
    expect(page.root).toEqualHtml(`<cmp-fn><div>text<span>y</span></div></cmp-fn>`);
  });

  it('hydrates a server render with a VNode child on the client', async () => {
    const server = await newSpecPage({
      components: [CmpA],
      template: () => <cmp-a data={<b>x</b>}></cmp-a>,
      hydrateServerSide: true,
    });
    expect(server.root.querySelector('b').textContent).toBe('x');

    const client = await newSpecPage({
      components: [CmpA],
      html: server.root.outerHTML,
      hydrateClientSide: true,
    });
    (client.root as any).data = <b>y</b>;
    await client.waitForChanges();
    expect(client.root.querySelectorAll('b').length).toBe(1);
    expect(client.root.querySelector('b').textContent).toBe('y');
  });
});
