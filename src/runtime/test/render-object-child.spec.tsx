import { Component, h, Prop } from '@stencil/core';
import { newSpecPage } from '@stencil/core/testing';

import { SERIALIZED_PREFIX } from '../../utils/constants';
import { serializeProperty } from '../../utils/serialize';

// a plain object with VNode fields; not made by h(), so it must not render as an element
const objectChild = () => ({
  $flags$: 0,
  $tag$: 'b',
  $text$: null as string,
  $elm$: null as any,
  $children$: null as any,
  $attrs$: { class: 'from-object' },
});
const OBJECT_VALUE = serializeProperty(objectChild()) as string;
const attr = (value: unknown) => (serializeProperty(value) as string).replace(/"/g, '&quot;');

@Component({ tag: 'cmp-str' })
class CmpStr {
  @Prop() heading: string;
  render() {
    return <h2>{this.heading}</h2>;
  }
}

@Component({ tag: 'cmp-any' })
class CmpAny {
  @Prop() data: any;
  render() {
    return <h2>{this.data}</h2>;
  }
}

@Component({ tag: 'cmp-union' })
class CmpUnion {
  @Prop() range: number | { lower: number; upper: number };
  render() {
    return <h2>{this.range as any}</h2>;
  }
}

@Component({ tag: 'cmp-complex' })
class CmpComplex {
  @Prop() data: any;
  render() {
    const d = this.data;
    const kind = d instanceof Map ? 'map' : d instanceof Set ? 'set' : typeof d;
    const size = d instanceof Map || d instanceof Set ? d.size : Object.keys(d ?? {}).length;
    return (
      <p>
        {kind}-{size}
      </p>
    );
  }
}

@Component({ tag: 'cmp-typed' })
class CmpTyped {
  @Prop() num: number;
  @Prop() str: string;
  @Prop() bool: boolean;
  @Prop() label: string;
  @Prop() count: number;
  @Prop() map: Map<string, number>;
  @Prop() range: number | { lower: number; upper: number };
  render() {
    return (
      <p>
        {String(this.num)}-{String(this.str)}
      </p>
    );
  }
}

const expectNoVNodeElements = (root: Element) => {
  expect(root.querySelector('b')).toBeNull();
  expect(root.querySelector('.from-object')).toBeNull();
};

const hydrateModes = [
  { name: 'hydrateServerSide', opts: { hydrateServerSide: true } },
  { name: 'hydrateClientSide', opts: { hydrateClientSide: true } },
];

describe('rendering object children', () => {
  it('builds the fixture value', () => {
    expect(OBJECT_VALUE.startsWith(SERIALIZED_PREFIX)).toBe(true);
  });

  describe.each(hydrateModes)('object children ($name)', ({ opts }) => {
    // the testing platform turns the dev error for a dropped child into a rejected update
    const expectInvalidChild = (pending: Promise<unknown>) =>
      expect(pending).rejects.toThrow('vNode passed as children has unexpected type');

    describe.each([
      ['string', CmpStr, 'cmp-str', 'heading'],
      ['any', CmpAny, 'cmp-any', 'data'],
      ['union', CmpUnion, 'cmp-union', 'range'],
    ])('%s prop', (_type, cmp, tag, prop) => {
      it('renders nothing for an object prop value', async () => {
        const page = await newSpecPage({ components: [cmp], html: `<${tag}></${tag}>`, ...opts });
        page.root.setAttribute(prop, OBJECT_VALUE);
        await expectInvalidChild(page.waitForChanges());
        expect(page.root.querySelector('h2')).not.toBeNull();
        expectNoVNodeElements(page.root);
      });

      it('renders nothing for an object prop value set as a property', async () => {
        const page = await newSpecPage({ components: [cmp], html: `<${tag}></${tag}>`, ...opts });
        (page.root as any)[prop] = OBJECT_VALUE;
        await expectInvalidChild(page.waitForChanges());
        expect(page.root.querySelector('h2')).not.toBeNull();
        expectNoVNodeElements(page.root);
      });

      it('renders nothing for an object child set as a property', async () => {
        const page = await newSpecPage({ components: [cmp], html: `<${tag}></${tag}>`, ...opts });
        (page.root as any)[prop] = objectChild();
        await expectInvalidChild(page.waitForChanges());
        expect(page.root.querySelector('h2')).not.toBeNull();
        expectNoVNodeElements(page.root);
      });

      it('renders nothing in the initial render', async () => {
        await expectInvalidChild(
          newSpecPage({ components: [cmp], html: `<${tag} ${prop}="${attr(objectChild())}"></${tag}>`, ...opts }),
        );
      });
    });
  });

  it('renders nothing through SSR and client hydration', async () => {
    const serverHydrated = await newSpecPage({
      components: [CmpStr],
      html: `<cmp-str></cmp-str>`,
      hydrateServerSide: true,
    });
    serverHydrated.root.setAttribute('heading', OBJECT_VALUE);
    await expect(serverHydrated.waitForChanges()).rejects.toThrow('vNode passed as children has unexpected type');
    expectNoVNodeElements(serverHydrated.root);

    await expect(
      newSpecPage({ components: [CmpStr], html: serverHydrated.root.outerHTML, hydrateClientSide: true }),
    ).rejects.toThrow('vNode passed as children has unexpected type');
  });

  describe.each(hydrateModes)('complex values ($name)', ({ opts }) => {
    it.each([
      ['map', new Map([['a', 1]]), 'map-1'],
      ['set', new Set([1, 2]), 'set-2'],
      ['object', { a: 1, b: 2, c: 3 }, 'object-3'],
    ])('converts %s prop values as before', async (_label, value, expected) => {
      const page = await newSpecPage({
        components: [CmpComplex],
        html: `<cmp-complex data="${attr(value)}"></cmp-complex>`,
        ...opts,
      });
      expect(page.root.querySelector('p').textContent).toBe(expected);
    });

    it('converts values on typed props as before', async () => {
      const page = await newSpecPage({
        components: [CmpTyped],
        html: `<cmp-typed num="${attr(Infinity)}" str="${attr(null)}" bool="${attr(objectChild())}" label="${attr(Infinity)}" count="${attr(BigInt(10))}" map="${attr(new Map([['a', 1]]))}" range="${attr({ lower: 1, upper: 5 })}"></cmp-typed>`,
        ...opts,
      });
      expect((page.root as any).num).toBe(Infinity);
      expect((page.root as any).str).toBeNull();
      expect((page.root as any).bool).toBe(true);
      expect((page.root as any).label).toBe(Infinity);
      expect((page.root as any).count).toBe(BigInt(10));
      expect((page.root as any).map).toEqual(new Map([['a', 1]]));
      expect((page.root as any).range).toEqual({ lower: 1, upper: 5 });
      expect(page.root.querySelector('p').textContent).toBe('Infinity-null');
    });
  });
});
