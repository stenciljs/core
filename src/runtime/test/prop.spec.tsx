import { BUILD } from '@app-data';
import { win } from '@platform';
import { AttrDeserialize, Component, Element, h, Method, Prop } from '@stencil/core';
import { newSpecPage } from '@stencil/core/testing';

import { MEMBER_FLAGS } from '../../utils';
import { defineCustomElement } from '../bootstrap-custom-element';

function Clamp(lowerBound: number, upperBound: number): any {
  const clamp = (value: number) => Math.max(lowerBound, Math.min(value, upperBound));
  return () => {
    const key = Symbol();
    return {
      get() {
        return this[key];
      },
      set(newValue: number) {
        this[key] = clamp(newValue);
      },
      configurable: true,
      enumerable: true,
    };
  };
}

describe('prop', () => {
  it('"value" attribute', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Prop() value: string;

      render() {
        return <code>{this.value.trim()}</code>;
      }
    }

    const { root } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a value="#005a00"></cmp-a>`,
    });

    expect(root).toEqualHtml(`
      <cmp-a value="#005a00">
        <code>#005a00</code>
      </cmp-a>
    `);
  });

  it('override default values from attribute', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Prop() boolFalse = false;
      @Prop() boolTrue = true;
      @Prop() str = 'string';
      @Prop() num = 88;
      private _accessor = 'accessor';
      @Prop()
      get accessor() {
        return this._accessor;
      }
      set accessor(newVal) {
        this._accessor = newVal;
      }
      @Clamp(0, 10)
      @Prop()
      clamped = 5;
      render() {
        return `${this.boolFalse}-${this.boolTrue}-${this.str}-${this.num}-${this.accessor}-${this.clamped}`;
      }
    }

    const { root } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a bool-false="true" bool-true="false" str="attr" num="99" accessor="accessed!" clamped="11"></cmp-a>`,
    });

    expect(root).toEqualHtml(`
      <cmp-a bool-false="true" bool-true="false" str="attr" num="99" accessor="accessed!" clamped="11">
        true-false-attr-99-accessed!-10
      </cmp-a>
    `);

    expect(root.textContent).toBe('true-false-attr-99-accessed!-10');
    expect(root.boolFalse).toBe(true);
    expect(root.boolTrue).toBe(false);
    expect(root.str).toBe('attr');
    expect(root.num).toBe(99);
    expect(root.clamped).toBe(10);
    expect(root.accessor).toBe('accessed!');
  });

  it('set default values', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Prop() boolFalse = false;
      @Prop() boolTrue = true;
      @Prop() str = 'string';
      @Prop() num = 88;
      private _accessor = 'accessor';
      @Prop()
      get accessor() {
        return this._accessor;
      }
      set accessor(newVal) {
        this._accessor = newVal;
      }
      @Clamp(0, 5)
      @Prop()
      clamped = 11;
      render() {
        return `${this.boolFalse}-${this.boolTrue}-${this.str}-${this.num}-${this.accessor}-${this.clamped}`;
      }
    }

    const { root } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
    });

    expect(root).toEqualHtml(`
      <cmp-a>false-true-string-88-accessor-5</cmp-a>
    `);

    expect(root.textContent).toBe('false-true-string-88-accessor-5');
    expect(root.boolFalse).toBe(false);
    expect(root.boolTrue).toBe(true);
    expect(root.str).toBe('string');
    expect(root.num).toBe(88);
    expect(root.accessor).toBe('accessor');
    expect(root.clamped).toBe(5);
  });

  it('should call componentShouldUpdate for each prop when multiple props change synchronously', async () => {
    const shouldUpdateCalls: Array<{ value: any; old: any; prop: string }> = [];

    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Prop({ mutable: true }) first = 'initial-first';
      @Prop({ mutable: true }) second = 'initial-second';
      @Prop({ mutable: true }) third = 'initial-third';

      componentShouldUpdate(value: any, old: any, prop: string) {
        shouldUpdateCalls.push({ value, old, prop });
      }

      render() {
        return `${this.first}-${this.second}-${this.third}`;
      }
    }

    const { root, waitForChanges } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
    });

    expect(root).toEqualHtml(`
      <cmp-a>initial-first-initial-second-initial-third</cmp-a>
    `);
    expect(shouldUpdateCalls).toHaveLength(0);

    // Update all three props synchronously
    root.first = 'new-first';
    root.second = 'new-second';
    root.third = 'new-third';
    await waitForChanges();

    // componentShouldUpdate should have been called for each prop
    expect(shouldUpdateCalls).toHaveLength(3);
    expect(shouldUpdateCalls[0]).toEqual({ value: 'new-first', old: 'initial-first', prop: 'first' });
    expect(shouldUpdateCalls[1]).toEqual({ value: 'new-second', old: 'initial-second', prop: 'second' });
    expect(shouldUpdateCalls[2]).toEqual({ value: 'new-third', old: 'initial-third', prop: 'third' });

    // All values should be rendered
    expect(root).toEqualHtml(`
      <cmp-a>new-first-new-second-new-third</cmp-a>
    `);
  });

  it('only update on even numbers', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Prop() num = 1;

      componentShouldUpdate(newValue: number, _: number, propName: string) {
        if (propName === 'num') {
          return newValue % 2 === 0;
        }
        return true;
      }
      render() {
        return `${this.num}`;
      }
    }

    const { root, waitForChanges } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
    });

    expect(root).toEqualHtml(`
      <cmp-a>1</cmp-a>
    `);

    root.num++;
    await waitForChanges();
    expect(root).toEqualHtml(`
      <cmp-a>2</cmp-a>
    `);
    root.num++;
    await waitForChanges();
    expect(root).toEqualHtml(`
      <cmp-a>2</cmp-a>
    `);
    root.num++;
    await waitForChanges();
    expect(root).toEqualHtml(`
      <cmp-a>4</cmp-a>
    `);
  });

  it('only updates on even numbers via a setter', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      private _num = 1;
      @Prop()
      get num() {
        return this._num;
      }
      set num(newValue: number) {
        if (newValue % 2 === 0) this._num = newValue;
      }
      render() {
        return `${this.num}`;
      }
    }

    const { root, waitForChanges } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
    });

    expect(root).toEqualHtml(`
      <cmp-a>1</cmp-a>
    `);

    root.num = 2;
    await waitForChanges();
    expect(root).toEqualHtml(`
      <cmp-a>2</cmp-a>
    `);
    root.num = 3;
    await waitForChanges();
    expect(root).toEqualHtml(`
      <cmp-a>2</cmp-a>
    `);
    root.num = 4;
    await waitForChanges();
    expect(root).toEqualHtml(`
      <cmp-a>4</cmp-a>
    `);
  });

  it('should demonstrate JSON parsing for complex object props', async () => {
    @Component({ tag: 'simple-demo' })
    class SimpleDemo {
      @Prop() message: { text: string } = { text: 'default' };
      @Prop() messageAny: any = { text: 'default' };
      @AttrDeserialize('message')
      @AttrDeserialize('messageAny')
      parseMessage(newValue: string) {
        return JSON.parse(newValue);
      }

      render() {
        return (
          <div>
            <div>{this.message.text}</div>
            <div>{this.messageAny.text}</div>
          </div>
        );
      }
    }

    const { root } = await newSpecPage({
      components: [SimpleDemo],
      html: `<simple-demo message='{"text": "Hello World"}' message-any='{"text": "Hello World"}'></simple-demo>`,
    });

    expect(root).toEqualHtml(`
      <simple-demo message='{"text": "Hello World"}' message-any='{"text": "Hello World"}'>
        <div>
          <div>Hello World</div>
          <div>Hello World</div>
        </div>
      </simple-demo>
    `);
  });

  it('updates the internal input when the prop value changes between distinct falsy states', async () => {
    @Component({ tag: 'cmp-input-wrapper' })
    class CmpA {
      @Prop() value: any;
      render() {
        return <input id="internal-input" value={this.value}></input>;
      }
    }

    const { root, waitForChanges } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-input-wrapper></cmp-input-wrapper>`,
    });

    root.value = 0;
    await waitForChanges();
    expect(root.querySelector('#internal-input').value).toBe('0');

    root.value = '';
    await waitForChanges();
    expect(root.querySelector('#internal-input').value).toBe('');

    root.value = 0;
    await waitForChanges();
    expect(root.querySelector('#internal-input').value).toBe('0');
  });

  it('should maintain reactivity when prop is set to undefined on element before initialization', async () => {
    @Component({ tag: 'cmp-lazy-prop' })
    class CmpLazyProp {
      @Prop() first?: string;

      render() {
        return <div>{this.first ?? 'empty'}</div>;
      }
    }

    // Create page without flushing queue - element exists but component not yet initialized
    const page = await newSpecPage({
      components: [CmpLazyProp],
      html: `<cmp-lazy-prop></cmp-lazy-prop>`,
      flushQueue: false,
    });

    // Set property to undefined on element BEFORE component initializes
    // This creates an "own property" that shadows the getter/setter
    (page.body.querySelector('cmp-lazy-prop') as any).first = undefined;

    // Now initialize the component
    await page.waitForChanges();

    const root = page.root;
    expect(root).toEqualHtml(`
      <cmp-lazy-prop>
        <div>empty</div>
      </cmp-lazy-prop>
    `);

    // Update the prop - this should work because lazy property handling
    // correctly cleaned up the shadowing own property
    root.first = 'updated';
    await page.waitForChanges();

    expect(root).toEqualHtml(`
      <cmp-lazy-prop>
        <div>updated</div>
      </cmp-lazy-prop>
    `);
    expect(root.first).toBe('updated');
  });

  it('should maintain reactivity when prop is set to null on element before initialization', async () => {
    @Component({ tag: 'cmp-lazy-prop-null' })
    class CmpLazyPropNull {
      @Prop() value?: string;

      render() {
        return <div>{this.value ?? 'empty'}</div>;
      }
    }

    const page = await newSpecPage({
      components: [CmpLazyPropNull],
      html: `<cmp-lazy-prop-null></cmp-lazy-prop-null>`,
      flushQueue: false,
    });

    (page.body.querySelector('cmp-lazy-prop-null') as any).value = null;

    await page.waitForChanges();

    const root = page.root;
    // null is a valid value, should render 'empty' due to nullish coalescing
    expect(root).toEqualHtml(`
      <cmp-lazy-prop-null>
        <div>empty</div>
      </cmp-lazy-prop-null>
    `);

    root.value = 'test';
    await page.waitForChanges();

    expect(root).toEqualHtml(`
      <cmp-lazy-prop-null>
        <div>test</div>
      </cmp-lazy-prop-null>
    `);
  });

  describe('getter/setter whose getter returns undefined', () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      private inner?: number;
      @Prop()
      get value() {
        return this.inner;
      }
      set value(newValue: number | undefined) {
        this.inner = newValue;
      }

      // a second prop that is backed by the same field
      @Prop()
      get valueAlias() {
        return this.inner;
      }
      set valueAlias(newValue: number | undefined) {
        this.inner = newValue;
      }

      @Method()
      async clear() {
        this.inner = undefined;
      }

      render() {
        return `${this.value}`;
      }
    }

    it('keeps the new value', async () => {
      const { root, waitForChanges } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a></cmp-a>`,
      });

      root.value = 10;
      await root.clear();
      expect(root.value).toBe(undefined);

      root.value = 5;
      expect(root.value).toBe(5);
      await waitForChanges();
      expect(root).toEqualHtml(`<cmp-a>5</cmp-a>`);

      await root.clear();
      root.setAttribute('value', '3');
      expect(root.value).toBe(3);
    });

    it('keeps the new value when the previous one was set before the instance existed', async () => {
      const { root } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a value="10"></cmp-a>`,
      });

      expect(root.value).toBe(10);
      await root.clear();

      root.value = 5;
      expect(root.value).toBe(5);
    });

    it.each([undefined, null, 0])('can be set to %p', async (newValue) => {
      const { root } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a></cmp-a>`,
      });

      root.value = 10;
      await root.clear();

      root.value = newValue;
      expect(root.value).toBe(newValue);
    });

    it('keeps the new value when another prop cleared the same field', async () => {
      const { root } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a></cmp-a>`,
      });

      root.value = 10;
      root.valueAlias = undefined;
      root.value = 5;

      expect(root.value).toBe(5);
      expect(root.valueAlias).toBe(5);
    });

    it('keeps a value set after the instance is constructed but before the first render', async () => {
      @Component({ tag: 'cmp-a' })
      class CmpLoading {
        @Element() elm: any;
        private inner?: string;
        @Prop()
        get value() {
          return this.inner;
        }
        set value(newValue: string | undefined) {
          this.inner = newValue;
        }

        componentWillLoad() {
          this.inner = undefined;
          this.elm.value = 'second';
        }

        render() {
          return `${this.value}`;
        }
      }

      const { root } = await newSpecPage({
        components: [CmpLoading],
        html: `<cmp-a value="first"></cmp-a>`,
      });

      expect(root.value).toBe('second');
      expect(root).toEqualHtml(`<cmp-a value="first">second</cmp-a>`);
    });

    it('keeps the new value on a form-associated component', async () => {
      @Component({ tag: 'cmp-a', formAssociated: true })
      class CmpForm {
        private inner?: string;
        @Prop()
        get value() {
          return this.inner;
        }
        set value(newValue: string | undefined) {
          this.inner = newValue;
        }

        formResetCallback() {
          this.inner = undefined;
        }

        render() {
          return `${this.value}`;
        }
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [CmpForm],
        html: `<cmp-a value="first"></cmp-a>`,
      });

      root.formResetCallback();
      root.value = 'second';
      await waitForChanges();

      expect(root.value).toBe('second');
      expect(root).toEqualHtml(`<cmp-a value="first">second</cmp-a>`);
    });

    it('keeps the new value on a custom element (non-lazy) build', () => {
      BUILD.lazyLoad = false;

      class CmpNative extends (win as any).HTMLElement {
        inner?: number;
        constructor() {
          super();
          this.__registerHost();
        }
        get value() {
          return this.inner;
        }
        set value(newValue: number | undefined) {
          this.inner = newValue;
        }
      }
      defineCustomElement(CmpNative, [0, 'cmp-native', { value: [MEMBER_FLAGS.Number] }]);

      const elm: any = win.document.createElement('cmp-native');
      elm.setAttribute('value', '10');
      expect(elm.value).toBe(10);

      elm.inner = undefined;
      elm.value = 5;
      expect(elm.value).toBe(5);

      elm.inner = undefined;
      elm.value = null;
      expect(elm.value).toBe(null);
    });
  });

  describe('accessor added at run-time by a decorator', () => {
    const setterCalls: any[] = [];

    function LogSet(): any {
      return () => {
        const key = Symbol();
        return {
          get() {
            return this[key];
          },
          set(newValue: any) {
            setterCalls.push(newValue);
            this[key] = newValue;
          },
          configurable: true,
          enumerable: true,
        };
      };
    }

    const createElement = async (pendingValue: number) => {
      @Component({ tag: 'cmp-a' })
      class CmpA {
        @LogSet()
        @Prop()
        value: number = 5;

        render() {
          return `${this.value}`;
        }
      }

      setterCalls.length = 0;
      const page = await newSpecPage({ components: [CmpA], html: `` });
      const elm: any = page.doc.createElement('cmp-a');
      elm.value = pendingValue;
      page.body.appendChild(elm);
      await page.waitForChanges();
      return elm;
    };

    it('replaces the class default with a value set before the instance existed', async () => {
      const elm = await createElement(8);

      expect(elm.value).toBe(8);
      expect(elm).toEqualHtml(`<cmp-a>8</cmp-a>`);
      // the setter never gets to see the class default
      expect(setterCalls).toEqual([8]);
    });

    it('replaces the class default with a falsy value set before the instance existed', async () => {
      const elm = await createElement(0);

      expect(elm.value).toBe(0);
      expect(elm).toEqualHtml(`<cmp-a>0</cmp-a>`);
    });
  });
});
