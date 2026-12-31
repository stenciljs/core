import { AttrDeserialize, Component, Element, h, Host, Prop, Watch } from '@stencil/core';
import { expect, describe, it } from '@stencil/vitest';

import { newSpecPage } from '../../testing';
import { win } from '../../testing/platform';
import { withSilentWarn } from '../../testing/testing-utils';
import { MEMBER_FLAGS } from '../../utils/constants';
import { proxyCustomElement } from '../bootstrap-standalone';
import { setAccessor } from '../vdom/set-accessor';

describe('attribute', () => {
  it('multi-word attribute', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Prop() multiWord: string;
      render() {
        return `${this.multiWord}`;
      }
    }

    const { root } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a multi-word="multi-word"></cmp-a>`,
    });

    expect(root).toEqualHtml(`
      <cmp-a multi-word="multi-word">
        multi-word
      </cmp-a>
    `);

    expect(root.textContent).toBe('multi-word');
    expect(root.multiWord).toBe('multi-word');
  });

  it('custom attribute name', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Prop({ attribute: 'some-customName' }) customAttr: string;
      render() {
        return `${this.customAttr}`;
      }
    }

    const { root } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a some-customName="some-customName"></cmp-a>`,
    });

    expect(root).toEqualHtml(`
      <cmp-a some-customname="some-customName">
        some-customName
      </cmp-a>
    `);

    expect(root.textContent).toBe('some-customName');
    expect(root.customAttr).toBe('some-customName');
  });

  it('spread attribute with an invalid name', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      render() {
        const attrs = { 'a"b c>': 'v', 'data-x': '1', '@click': '2', ':p': '3' };
        return <div {...attrs}></div>;
      }
    }

    const { root } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
    });

    const div = root.querySelector('div');
    expect(div.attributes.length).toBe(3);
    expect(div.outerHTML).toBe('<div data-x="1" @click="2" :p="3"></div>');
  });

  describe('already set', () => {
    it('set boolean, "false" is true per HTML spec', async () => {
      @Component({ tag: 'cmp-a' })
      class CmpA {
        @Prop() bool: boolean;
        render() {
          return `${this.bool}`;
        }
      }

      await withSilentWarn(async (warn) => {
        const { root } = await newSpecPage({
          components: [CmpA],
          html: `<cmp-a bool="false"></cmp-a>`,
        });

        expect(root).toEqualHtml(`
          <cmp-a bool="false">
            true
          </cmp-a>
        `);
        expect(root.bool).toBe(true);
        expect(warn).toHaveBeenCalledWith(
          expect.stringContaining('<cmp-a bool="false">: boolean attributes are true when present'),
        );

        root.removeAttribute('bool');
        expect(root.bool).toBe(false);

        root.setAttribute('bool', 'false');
        expect(root.bool).toBe(true);
      });
    });

    it('set boolean, undefined when missing attribute', async () => {
      @Component({ tag: 'cmp-a' })
      class CmpA {
        @Prop() bool: boolean;
        render() {
          return `${this.bool}`;
        }
      }

      const { root } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a></cmp-a>`,
      });

      expect(root).toEqualHtml(`
        <cmp-a>
          undefined
        </cmp-a>
      `);

      expect(root.textContent).toBe('undefined');
      expect(root.bool).toBe(undefined);
    });

    it('set boolean, "true"', async () => {
      @Component({ tag: 'cmp-a' })
      class CmpA {
        @Prop() bool: boolean;
        render() {
          return `${this.bool}`;
        }
      }

      const { root } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a bool="true"></cmp-a>`,
      });

      expect(root).toEqualHtml(`
        <cmp-a bool="true">
          true
        </cmp-a>
      `);

      expect(root.textContent).toBe('true');
      expect(root.bool).toBe(true);

      // reset
      root.removeAttribute('bool');
      expect(root.bool).toBe(false);

      // check setAttribute
      root.setAttribute('bool', 'true');
      expect(root.bool).toBe(true);
    });

    it('set boolean true from no attribute value', async () => {
      @Component({ tag: 'cmp-a' })
      class CmpA {
        @Prop() bool: boolean;
        render() {
          return `${this.bool}`;
        }
      }

      const { root } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a bool></cmp-a>`,
      });

      expect(root).toEqualHtml(`
        <cmp-a bool>
          true
        </cmp-a>
      `);

      expect(root.textContent).toBe('true');
      expect(root.bool).toBe(true);

      // reset
      root.removeAttribute('bool');
      expect(root.bool).toBe(false);

      // check setAttribute
      (root as HTMLElement).setAttribute('bool', '');
      expect(root.bool).toBe(true);
    });

    it('set boolean true from empty string', async () => {
      @Component({ tag: 'cmp-a' })
      class CmpA {
        @Prop() bool: boolean;
        render() {
          return `${this.bool}`;
        }
      }

      const { root } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a bool=""></cmp-a>`,
      });

      expect(root).toEqualHtml(`
        <cmp-a bool>
          true
        </cmp-a>
      `);

      expect(root.textContent).toBe('true');
      expect(root.bool).toBe(true);

      // reset
      root.removeAttribute('bool');
      expect(root.bool).toBe(false);

      // check setAttribute
      root.setAttribute('bool', '');
      expect(root.bool).toBe(true);
    });

    it('set boolean true from any other string', async () => {
      @Component({ tag: 'cmp-a' })
      class CmpA {
        @Prop() bool: boolean;
        render() {
          return `${this.bool}`;
        }
      }

      const { root } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a bool="nice"></cmp-a>`,
      });

      expect(root).toEqualHtml(`
        <cmp-a bool="nice">
          true
        </cmp-a>
      `);

      expect(root.textContent).toBe('true');
      expect(root.bool).toBe(true);

      // reset
      root.removeAttribute('bool');
      expect(root.bool).toBe(false);

      // check setAttribute
      root.setAttribute('bool', 'anything');
      expect(root.bool).toBe(true);
    });

    it('set zero', async () => {
      @Component({ tag: 'cmp-a' })
      class CmpA {
        @Prop() num: number;
        render() {
          return `${this.num}`;
        }
      }

      const { root } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a num="0"></cmp-a>`,
      });

      expect(root).toEqualHtml(`
        <cmp-a num="0">
          0
        </cmp-a>
      `);

      expect(root.textContent).toBe('0');
      expect(root.num).toBe(0);
    });

    it('set number', async () => {
      @Component({ tag: 'cmp-a' })
      class CmpA {
        @Prop() num: number;
        render() {
          return `${this.num}`;
        }
      }

      const { root } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a num="88"></cmp-a>`,
      });

      expect(root).toEqualHtml(`
        <cmp-a num="88">
          88
        </cmp-a>
      `);

      expect(root.textContent).toBe('88');
      expect(root.num).toBe(88);
    });

    it('set string', async () => {
      @Component({ tag: 'cmp-a' })
      class CmpA {
        @Prop() str: string;
        render() {
          return `${this.str}`;
        }
      }

      const { root } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a str="string"></cmp-a>`,
      });

      expect(root).toEqualHtml(`
        <cmp-a str="string">
          string
        </cmp-a>
      `);

      expect(root.textContent).toBe('string');
      expect(root.str).toBe('string');
    });

    it('set empty string', async () => {
      @Component({ tag: 'cmp-a' })
      class CmpA {
        @Prop() str: string;
        render() {
          return `${this.str}`;
        }
      }

      const { root } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a str=""></cmp-a>`,
      });

      expect(root).toEqualHtml(`
        <cmp-a str></cmp-a>
      `);

      expect(root.textContent).toBe('');
      expect(root.str).toBe('');
    });
  });

  describe('reflect', () => {
    it('should reflect properties as attributes', async () => {
      @Component({ tag: 'cmp-a' })
      class CmpA {
        @Element() el: any;

        @Prop({ reflect: true }) str = 'single';
        @Prop({ reflect: true }) nu = 2;
        @Prop({ reflect: true }) undef: string;
        @Prop({ reflect: true }) null: string = null;
        @Prop({ reflect: true }) bool = false;
        @Prop({ reflect: true }) otherBool = true;
        @Prop({ reflect: true }) disabled = false;

        @Prop({ reflect: true, mutable: true }) dynamicStr: string;
        @Prop({ reflect: true }) dynamicNu: number;
        private _getset = 'prop via getter';
        @Prop({ reflect: true })
        get getSet() {
          return this._getset;
        }
        set getSet(newVal: string) {
          this._getset = newVal;
        }

        componentWillLoad() {
          this.dynamicStr = 'value';
          this.el.dynamicNu = 123;
        }
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a></cmp-a>`,
      });

      expect(root).toEqualHtml(`
        <cmp-a str="single" nu="2" other-bool dynamic-str="value" dynamic-nu="123" get-set="prop via getter"></cmp-a>
      `);

      root.str = 'second';
      root.nu = -12.2;
      root.undef = 'no undef';
      root.null = 'no null';
      root.bool = true;
      root.otherBool = false;
      root.getSet = 'prop set via setter';

      await waitForChanges();

      expect(root).toEqualHtml(`
        <cmp-a str="second" nu="-12.2" dynamic-str="value" dynamic-nu="123" get-set="prop set via setter" undef="no undef" null="no null" bool></cmp-a>
      `);
    });

    describe('when the prop changes, before the next render', () => {
      it('writes the attribute', async () => {
        @Component({ tag: 'cmp-sync-reflect' })
        class CmpSyncReflect {
          @Prop({ reflect: true }) str = 'a';
          @Prop({ reflect: true }) nu = 1;
          @Prop({ reflect: true }) bool = false;
          @Prop({ reflect: true }) anyVal: any = 'x';
        }

        const { root, waitForChanges } = await newSpecPage({
          components: [CmpSyncReflect],
          html: `<cmp-sync-reflect></cmp-sync-reflect>`,
        });

        root.str = 'b';
        root.nu = 2;
        root.bool = true;
        root.anyVal = true;

        expect(root.getAttribute('str')).toBe('b');
        expect(root.getAttribute('nu')).toBe('2');
        expect(root.getAttribute('bool')).toBe('');
        expect(root.getAttribute('any-val')).toBe('');
        // the attribute write must not feed back into the props
        expect(root.nu).toBe(2);
        expect(root.anyVal).toBe(true);

        root.bool = false;
        root.anyVal = null;
        expect(root.hasAttribute('bool')).toBe(false);
        expect(root.hasAttribute('any-val')).toBe(false);

        await waitForChanges();
        expect(root).toEqualHtml(`<cmp-sync-reflect str="b" nu="2"></cmp-sync-reflect>`);
      });

      it('writes the attribute before watchers run', async () => {
        const seen: (string | null)[] = [];

        @Component({ tag: 'cmp-sync-reflect-watch' })
        class CmpSyncReflectWatch {
          @Element() el: HTMLElement;
          @Prop({ reflect: true }) selected = false;

          @Watch('selected')
          onSelected() {
            seen.push(this.el.getAttribute('selected'));
          }
        }

        const { root } = await newSpecPage({
          components: [CmpSyncReflectWatch],
          html: `<cmp-sync-reflect-watch></cmp-sync-reflect-watch>`,
        });

        root.selected = true;
        root.selected = false;
        expect(seen).toEqual(['', null]);
      });

      it('ends on the latest value when it changes back within one render', async () => {
        @Component({ tag: 'cmp-sync-reflect-revert' })
        class CmpSyncReflectRevert {
          @Prop({ reflect: true }) str = 'a';
        }

        const { root, waitForChanges } = await newSpecPage({
          components: [CmpSyncReflectRevert],
          html: `<cmp-sync-reflect-revert></cmp-sync-reflect-revert>`,
        });

        root.str = 'b';
        root.str = 'a';
        expect(root.getAttribute('str')).toBe('a');

        await waitForChanges();
        expect(root.getAttribute('str')).toBe('a');
      });
    });

    it('should remove a reflected boolean attribute when set to false, even if pre-existing markup wrote it as a literal string', async () => {
      // https://github.com/stenciljs/core/issues/6828
      @Component({ tag: 'cmp-reflect-bool-literal' })
      class CmpReflectBoolLiteral {
        @Prop({ reflect: true, mutable: true }) flag = false;
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [CmpReflectBoolLiteral],
        html: `<cmp-reflect-bool-literal flag="true"></cmp-reflect-bool-literal>`,
      });

      expect(root.flag).toBe(true);

      root.flag = false;
      await waitForChanges();

      expect(root.hasAttribute('flag')).toBe(false);
    });

    it('should reflect properties as attributes with strict build', async () => {
      @Component({ tag: 'cmp-a', encapsulation: { type: 'shadow' } })
      class CmpA {
        @Prop({ reflect: true }) foo = 'bar';

        render() {
          return <div>Hello world</div>;
        }
      }

      const { root } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a></cmp-a>`,
        strictBuild: true,
      });

      expect(root).toEqualHtml(`
        <cmp-a foo="bar">
          <mock:shadow-root>
            <div>
              Hello world
            </div>
          </mock:shadow-root>
        </cmp-a>
      `);
    });

    it('should reflect draggable', async () => {
      @Component({ tag: 'cmp-draggable', encapsulation: { type: 'shadow' } })
      class CmpABC {
        @Prop() foo = false;

        render() {
          return (
            <Host>
              <div draggable={this.foo}></div>
              <img draggable={this.foo} />
            </Host>
          );
        }
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [CmpABC],
        html: `<cmp-draggable></cmp-draggable>`,
      });

      expect(root).toEqualHtml(`
        <cmp-draggable>
          <mock:shadow-root>
            <div draggable="false"></div>
            <img draggable="false">
          </mock:shadow-root>
        </cmp-draggable>
      `);

      root.foo = true;
      await waitForChanges();

      expect(root).toEqualHtml(`
      <cmp-draggable>
        <mock:shadow-root>
          <div draggable="true"></div>
          <img draggable="true">
        </mock:shadow-root>
      </cmp-draggable>
    `);
    });
    it('should correctly reflect boolean | undefined prop when toggled between true and undefined', async () => {
      @Component({ tag: 'cmp-reflect-bool-toggle', encapsulation: { type: 'shadow' } })
      class CmpReflectBoolToggle {
        @Prop({ reflect: true, mutable: true }) active: boolean | undefined = undefined;

        render() {
          return <div>{String(this.active)}</div>;
        }
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [CmpReflectBoolToggle],
        html: `<cmp-reflect-bool-toggle></cmp-reflect-bool-toggle>`,
      });

      // undefined: no attribute
      expect(root.hasAttribute('active')).toBe(false);
      expect(root.active).toBeUndefined();

      // undefined → true: attribute appears
      root.active = true;
      await waitForChanges();
      expect(root.hasAttribute('active')).toBe(true);
      expect(root.active).toBe(true);

      // true → undefined: attribute removed, prop must stay undefined (not coerced to false)
      root.active = undefined;
      await waitForChanges();
      expect(root.hasAttribute('active')).toBe(false);
      expect(root.active).toBeUndefined();

      // undefined → true again: recovers correctly
      root.active = true;
      await waitForChanges();
      expect(root.hasAttribute('active')).toBe(true);
      expect(root.active).toBe(true);

      // external removeAttribute while prop is true: must update prop to false
      root.removeAttribute('active');
      await waitForChanges();
      expect(root.active).toBe(false);
    });

    it('should keep a reflected any-typed prop set to true, rather than the empty attribute it reflects as', async () => {
      @Component({ tag: 'cmp-reflect-any-true', encapsulation: { type: 'shadow' } })
      class CmpReflectAnyTrue {
        @Prop({ reflect: true, mutable: true }) value: any;

        render() {
          return <div>{String(this.value)}</div>;
        }
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [CmpReflectAnyTrue],
        html: `<cmp-reflect-any-true></cmp-reflect-any-true>`,
      });

      root.value = true;
      await waitForChanges();

      expect(root.getAttribute('value')).toBe('');
      expect(root.value).toBe(true);
    });

    it('should keep a reflected any-typed prop set to false when markup seeded the attribute', async () => {
      @Component({ tag: 'cmp-reflect-any-false', encapsulation: { type: 'shadow' } })
      class CmpReflectAnyFalse {
        @Prop({ reflect: true, mutable: true }) value: any;

        render() {
          return <div>{String(this.value)}</div>;
        }
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [CmpReflectAnyFalse],
        html: `<cmp-reflect-any-false value="seed"></cmp-reflect-any-false>`,
      });

      expect(root.value).toBe('seed');

      root.value = false;
      await waitForChanges();

      // reflecting `false` removes the attribute, which must not null out the prop
      expect(root.hasAttribute('value')).toBe(false);
      expect(root.value).toBe(false);
    });

    it('should keep an object assigned to a reflected any-typed prop', async () => {
      @Component({ tag: 'cmp-reflect-any-object', encapsulation: { type: 'shadow' } })
      class CmpReflectAnyObject {
        @Prop({ reflect: true, mutable: true }) value: any;

        render() {
          return <div>{JSON.stringify(this.value)}</div>;
        }
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [CmpReflectAnyObject],
        html: `<cmp-reflect-any-object></cmp-reflect-any-object>`,
      });

      const obj = { id: 7 };
      root.value = obj;
      await waitForChanges();

      // complex values are never written to an attribute, so there's no round trip to corrupt the prop
      expect(root.hasAttribute('value')).toBe(false);
      expect(root.value).toBe(obj);
    });

    it('should still write an external attribute change through to a reflected any-typed prop', async () => {
      @Component({ tag: 'cmp-reflect-any-external', encapsulation: { type: 'shadow' } })
      class CmpReflectAnyExternal {
        @Prop({ reflect: true, mutable: true }) value: any;

        render() {
          return <div>{String(this.value)}</div>;
        }
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [CmpReflectAnyExternal],
        html: `<cmp-reflect-any-external></cmp-reflect-any-external>`,
      });

      root.value = true;
      await waitForChanges();
      expect(root.value).toBe(true);

      // an external write of something other than the reflected form still wins
      root.setAttribute('value', 'hello');
      await waitForChanges();
      expect(root.value).toBe('hello');
      expect(root.getAttribute('value')).toBe('hello');

      // and removing it externally still clears the prop
      root.removeAttribute('value');
      await waitForChanges();
      expect(root.value).toBe(null);
    });

    it('should keep booleans on a reflected any-typed prop that connectedCallback seeded with an id', async () => {
      // the shape `ion-radio` uses: an `any` prop reflected to the attribute, falling back to a
      // generated id when the consumer leaves it unset
      @Component({ tag: 'cmp-reflect-any-seeded', encapsulation: { type: 'shadow' } })
      class CmpReflectAnySeeded {
        @Prop({ reflect: true, mutable: true }) value: any;

        connectedCallback() {
          if (this.value === undefined) {
            this.value = 'seeded-id';
          }
        }

        render() {
          return <div>{String(this.value)}</div>;
        }
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [CmpReflectAnySeeded],
        html: `<cmp-reflect-any-seeded></cmp-reflect-any-seeded>`,
      });

      expect(root.value).toBe('seeded-id');
      expect(root.getAttribute('value')).toBe('seeded-id');

      root.value = false;
      await waitForChanges();
      expect(root.value).toBe(false);

      root.value = true;
      await waitForChanges();
      expect(root.value).toBe(true);

      root.value = 0;
      await waitForChanges();
      expect(root.value).toBe(0);
    });

    it('should apply an external attribute change to a reflected any-typed prop holding a complex value', async () => {
      @Component({ tag: 'cmp-reflect-any-complex-ext', encapsulation: { type: 'shadow' } })
      class CmpReflectAnyComplexExt {
        @Prop({ reflect: true, mutable: true }) value: any;

        render() {
          return <div>x</div>;
        }
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [CmpReflectAnyComplexExt],
        html: `<cmp-reflect-any-complex-ext></cmp-reflect-any-complex-ext>`,
      });

      root.value = {
        valueOf: () => 5,
        toString: () => 'x',
      };
      await waitForChanges();

      // a complex value is never reflected, so this change can only be external and must reach the
      // prop even though it matches the value's string form
      root.setAttribute('value', 'x');
      await waitForChanges();
      expect(root.value).toBe('x');
    });

    it('should remove old attribute when new prop value is complex with no serializer', async () => {
      @Component({ tag: 'cmp-a' })
      class Cmp {
        @Prop({ reflect: true }) anyProp = 'initial value';
      }

      const { root, rootInstance, waitForChanges } = await newSpecPage({
        components: [Cmp],
        html: `<cmp-a></cmp-a>`,
      });

      expect(root.getAttribute('any-prop')).toBe('initial value');

      root.anyProp = { id: 1 };
      await waitForChanges();
      expect(root.getAttribute('any-prop')).toBe(null);
    });

    describe.each([
      ['lazy', { signalBacking: false, vdomSignals: false }],
      ['lazy with signalBacking', { signalBacking: true, vdomSignals: true }],
      ['standalone', { lazyLoad: false, signalBacking: false, vdomSignals: false }],
    ])('complex values without a serializer (%s)', (_, buildFlags) => {
      const setup = async (attrs: Record<string, string> = {}, props: Record<string, any> = {}) => {
        const watched: any[][] = [];

        @Component({ tag: 'cmp-reflect-complex' })
        class CmpReflectComplex {
          @Prop({ reflect: true }) value: any;
          @Prop({ reflect: true }) other: any;
          @Prop({ reflect: true }) flag: boolean;
          @Prop() plain: any;

          @Watch('value')
          @Watch('other')
          @Watch('data-x')
          onChange(newValue: any, oldValue: any, name: string) {
            watched.push([name, oldValue, newValue]);
          }
        }

        const { body, waitForChanges } = await newSpecPage({
          components: [CmpReflectComplex],
          buildFlags,
        });

        let tag = 'cmp-reflect-complex';
        if ('lazyLoad' in buildFlags) {
          tag = 'cmp-reflect-complex-standalone';
          const reflectedAny = MEMBER_FLAGS.Any | MEMBER_FLAGS.ReflectAttr;
          class Standalone extends win.document.defaultView.HTMLElement {
            static $watchers$ = {
              value: [{ onChange: 0 }],
              other: [{ onChange: 0 }],
              'data-x': [{ onChange: 0 }],
            };
            declare __registerHost: () => void;
            constructor() {
              super();
              this.__registerHost();
            }
            onChange(newValue: any, oldValue: any, name: string) {
              watched.push([name, oldValue, newValue]);
            }
          }
          win.customElements.define(
            tag,
            proxyCustomElement(Standalone, [
              0,
              tag,
              {
                value: [reflectedAny],
                other: [reflectedAny],
                flag: [MEMBER_FLAGS.Boolean | MEMBER_FLAGS.ReflectAttr],
                plain: [MEMBER_FLAGS.Any],
              },
            ]),
          );
        }

        const el: any = win.document.createElement(tag);
        Object.entries(attrs).forEach(([name, value]) => el.setAttribute(name, value));
        Object.assign(el, props);
        const connect = async () => {
          body.appendChild(el);
          await waitForChanges();
        };
        return { el, watched, waitForChanges, connect };
      };

      /** Runs `before` ahead of the runtime's own callback, which is skipped if it returns false. */
      const override = (el: any, before: (name: string, newValue: string | null) => unknown) => {
        const original = el.attributeChangedCallback;
        el.attributeChangedCallback = function (name: string, old: string, newValue: string) {
          if (before(name, newValue) !== false) original.call(this, name, old, newValue);
        };
      };

      it.each([
        ['string', 'array', 'a', ['x']],
        ['string', 'object', 'a', { a: 1 }],
        ['number', 'array', 5, ['x']],
        ['boolean', 'array', true, ['x']],
      ])('should keep the value from %s to %s', async (_from, _to, from, to) => {
        const { el, watched, waitForChanges, connect } = await setup();
        await connect();
        el.value = from;
        await waitForChanges();
        expect(el.hasAttribute('value')).toBe(true);
        watched.length = 0;

        el.value = to;
        expect(el.value).toBe(to);
        await waitForChanges();
        expect(el.value).toBe(to);
        expect(el.hasAttribute('value')).toBe(false);
        expect(watched).toEqual([['value', from, to]]);
      });

      it('should keep a value set before the first render over the attribute', async () => {
        const value = ['x'];
        const { el, connect } = await setup({ value: 'a' }, { value });
        await connect();
        expect(el.value).toBe(value);
        expect(el.hasAttribute('value')).toBe(false);
      });

      it('should still set a boolean prop to false when it changes to null', async () => {
        const { el, waitForChanges, connect } = await setup({}, { flag: true });
        await connect();
        expect(el.hasAttribute('flag')).toBe(true);
        el.flag = null;
        await waitForChanges();
        expect(el.flag).toBe(false);
        expect(el.hasAttribute('flag')).toBe(false);
      });

      it('should apply an external removal before the first render', async () => {
        const { el, connect } = await setup({ value: 'a' }, { value: ['x'] });
        el.removeAttribute('value');
        expect(el.value).toBe(null);
        await connect();
        expect(el.value).toBe(null);
      });

      it('should apply external changes after the value was kept', async () => {
        const { el, waitForChanges, connect } = await setup({}, { value: 'a' });
        await connect();
        const value = ['x'];
        el.value = value;
        await waitForChanges();

        // there is no attribute left to remove
        el.removeAttribute('value');
        expect(el.value).toBe(value);

        el.setAttribute('value', 'b');
        expect(el.value).toBe('b');
        el.removeAttribute('value');
        expect(el.value).toBe(null);
      });

      it('should apply changes nested in the removal', async () => {
        const { el, watched, connect } = await setup(
          { 'data-x': '1', plain: 'p' },
          { value: 'a', other: 'b', flag: true },
        );
        await connect();
        watched.length = 0;
        const other = ['y'];
        override(el, (name, newValue) => {
          if (name === 'value' && newValue === null) {
            el.other = other;
            el.removeAttribute('data-x');
            el.removeAttribute('plain');
            el.removeAttribute('flag');
          }
        });

        const value = ['x'];
        el.value = value;
        expect(el.value).toBe(value);
        expect(el.other).toBe(other);
        expect(el.hasAttribute('other')).toBe(false);
        expect(el.plain).toBe(null);
        expect(el.flag).toBe(false);
        expect(watched).toContainEqual(['data-x', '1', null]);

        el.setAttribute('other', 'c');
        el.removeAttribute('other');
        expect(el.other).toBe(null);
      });

      it('should apply an external removal made after the runtime handled its own', async () => {
        const { el, connect } = await setup({}, { value: 'a' });
        await connect();
        const original = el.attributeChangedCallback;
        let nested = false;
        el.attributeChangedCallback = function (...args: any[]) {
          original.apply(this, args);
          if (!nested) {
            nested = true;
            el.setAttribute('value', 'b');
            el.removeAttribute('value');
          }
        };

        el.value = ['x'];
        expect(el.value).toBe(null);
      });

      it('should apply a later external removal when an override skipped the callback', async () => {
        const { el, connect } = await setup({}, { value: 'a' });
        await connect();
        let skip = true;
        override(el, () => !skip);

        const value = ['x'];
        el.value = value;
        el.setAttribute('value', 'b');
        expect(el.value).toBe(value);

        skip = false;
        el.removeAttribute('value');
        expect(el.value).toBe(null);
      });

      it('should apply a later external removal when removing the attribute threw', async () => {
        const { el, connect } = await setup({}, { value: 'a' });
        await connect();
        el.removeAttribute = () => {
          throw new Error('removeAttribute');
        };
        const value = ['x'];
        expect(() => (el.value = value)).toThrow('removeAttribute');
        expect(el.value).toBe(value);

        delete el.removeAttribute;
        el.removeAttribute('value');
        expect(el.value).toBe(null);
      });
    });

    describe('complex values set by the vdom', () => {
      it.each([
        ['re-render', 'a'],
        ['first render', ['x']],
      ])('should keep a value a parent sets on a child on %s', async (_, first) => {
        @Component({ tag: 'cmp-vdom-child' })
        class CmpVdomChild {
          @Prop() plain: any;
          @Prop({ reflect: true }) mirrored: any;
        }
        @Component({ tag: 'cmp-vdom-parent' })
        class CmpVdomParent {
          @Prop() value: any = first;
          render() {
            return (
              <cmp-vdom-child
                attr:plain='p'
                attr:mirrored='p'
                plain={this.value}
                mirrored={this.value}
              />
            );
          }
        }

        const { root, waitForChanges } = await newSpecPage({
          components: [CmpVdomChild, CmpVdomParent],
          html: `<cmp-vdom-parent></cmp-vdom-parent>`,
        });
        const child: any = root.querySelector('cmp-vdom-child');
        const value = first === 'a' ? ['x'] : first;
        root.value = value;
        await waitForChanges();

        expect(child.plain).toBe(value);
        expect(child.mirrored).toBe(value);
        // only a reflecting child removes the attribute, from its own host
        expect(child.getAttribute('plain')).toBe('p');
        expect(child.hasAttribute('mirrored')).toBe(false);
      });

      it('should keep a value set on a standalone child with an attribute from before it was defined', async () => {
        const define = (tag: string, render?: (cmp: any) => any) => {
          class Standalone extends win.document.defaultView.HTMLElement {
            declare __registerHost: () => void;
            constructor() {
              super();
              this.__registerHost();
            }
            render() {
              return render?.(this);
            }
          }
          win.customElements.define(
            tag,
            proxyCustomElement(Standalone, [0, tag, { value: [MEMBER_FLAGS.Any] }]),
          );
        };
        const { body, waitForChanges } = await newSpecPage({
          components: [],
          buildFlags: { lazyLoad: false, signalBacking: false, vdomSignals: false },
        });
        define('cmp-late-child');
        define('cmp-late-parent', (cmp) => <cmp-late-child value={cmp.value} />);
        const parent: any = win.document.createElement('cmp-late-parent');
        parent.value = 'a';
        body.appendChild(parent);
        await waitForChanges();

        // mock-doc can't upgrade elements, so add what rendering an undefined child leaves behind
        const child: any = parent.querySelector('cmp-late-child');
        child.setAttribute('value', 'a');

        const value = ['x'];
        parent.value = value;
        await waitForChanges();
        expect(child.value).toBe(value);
      });

      it('should only write the prop of a child from another build or that is not extensible', async () => {
        const { doc } = await newSpecPage({ components: [] });
        class Foreign extends win.document.defaultView.HTMLElement {
          static observedAttributes = ['value'];
          #value: any;
          // private `$...$` fields have other names in another build
          __s_ghr = () => ({});
          get value() {
            return this.#value;
          }
          set value(newValue) {
            this.#value = newValue;
          }
          attributeChangedCallback(_name: string, _old: string, newValue: string) {
            this.value = newValue;
          }
        }
        win.customElements.define('cmp-foreign', Foreign);
        const child: any = doc.createElement('cmp-foreign');
        child.setAttribute('value', 'a');
        Object.preventExtensions(child);

        const value = ['x'];
        setAccessor(child, 'value', 'a', value, false, 0);
        expect(child.value).toBe(value);
      });

      it('should keep the attribute a native element reflects', async () => {
        const { doc } = await newSpecPage({ components: [] });
        const link: any = doc.createElement('a');
        setAccessor(link, 'title', undefined, { toString: () => 'x' }, false, 0);
        expect(link.getAttribute('title')).toBe('x');
      });

      it('should keep a value set on <Host> for a prop that does not reflect', async () => {
        @Component({ tag: 'cmp-vdom-host' })
        class CmpVdomHost {
          @Prop() value: any;
          @Prop() myValue: any;
          @Prop() attrs = {};
          render() {
            return <Host {...this.attrs}></Host>;
          }
        }

        const { root, waitForChanges } = await newSpecPage({
          components: [CmpVdomHost],
          html: `<cmp-vdom-host value="a" my-value="a"></cmp-vdom-host>`,
        });
        const value = ['x'];
        root.attrs = { value, 'my-value': value };
        await waitForChanges();
        expect(root.value).toBe(value);
        expect(root.hasAttribute('value')).toBe(false);
        // `my-value` only names the attribute, so nothing was written to the prop
        expect(root.myValue).toBe(null);
      });
    });

    it('should not deserialize its own removal of the attribute for a complex value', async () => {
      const deserialized: any[] = [];

      @Component({ tag: 'cmp-reflect-complex-deserialize' })
      class CmpReflectComplexDeserialize {
        @Prop({ reflect: true }) value: any = 'a';

        @AttrDeserialize('value')
        deserialize(newValue: any) {
          deserialized.push(newValue);
          return newValue;
        }
      }

      const { root } = await newSpecPage({
        components: [CmpReflectComplexDeserialize],
        html: `<cmp-reflect-complex-deserialize></cmp-reflect-complex-deserialize>`,
      });
      deserialized.length = 0;

      const value = ['x'];
      root.value = value;
      expect(root.value).toBe(value);
      expect(root.hasAttribute('value')).toBe(false);
      expect(deserialized).toEqual([]);
    });
  });
});
