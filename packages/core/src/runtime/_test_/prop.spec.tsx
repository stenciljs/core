import { AttrDeserialize, Component, h, Prop } from '@stencil/core';
import { expect, describe, it } from '@stencil/vitest';
import type { ComponentShouldUpdateChanges } from '@stencil/core';

import { newSpecPage } from '../../testing';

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
        <code>
          #005a00
        </code>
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
        true-true-attr-99-accessed!-10
      </cmp-a>
    `);

    expect(root.textContent).toBe('true-true-attr-99-accessed!-10');
    expect(root.boolFalse).toBe(true);
    // a present boolean attribute is true, even when its value is "false"
    expect(root.boolTrue).toBe(true);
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
      <cmp-a>
        false-true-string-88-accessor-5
      </cmp-a>
    `);

    expect(root.textContent).toBe('false-true-string-88-accessor-5');
    expect(root.boolFalse).toBe(false);
    expect(root.boolTrue).toBe(true);
    expect(root.str).toBe('string');
    expect(root.num).toBe(88);
    expect(root.accessor).toBe('accessor');
    expect(root.clamped).toBe(5);
  });

  it('should call componentShouldUpdate once with all changes when multiple props change synchronously', async () => {
    const shouldUpdateCalls: ComponentShouldUpdateChanges[] = [];

    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Prop({ mutable: true }) first = 'initial-first';
      @Prop({ mutable: true }) second = 'initial-second';
      @Prop({ mutable: true }) third = 'initial-third';

      componentShouldUpdate(changes: ComponentShouldUpdateChanges<this>) {
        shouldUpdateCalls.push(changes);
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
      <cmp-a>
        initial-first-initial-second-initial-third
      </cmp-a>
    `);
    expect(shouldUpdateCalls).toHaveLength(0);

    // Update all three props synchronously
    root.first = 'new-first';
    root.second = 'new-second';
    root.third = 'new-third';
    await waitForChanges();

    // componentShouldUpdate should have been called once, with all three changes batched
    expect(shouldUpdateCalls).toHaveLength(1);
    expect(shouldUpdateCalls[0]).toEqual({
      first: { newVal: 'new-first', oldVal: 'initial-first' },
      second: { newVal: 'new-second', oldVal: 'initial-second' },
      third: { newVal: 'new-third', oldVal: 'initial-third' },
    });

    // All values should be rendered
    expect(root).toEqualHtml(`
      <cmp-a>
        new-first-new-second-new-third
      </cmp-a>
    `);
  });

  it('only update on even numbers', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Prop() num = 1;

      componentShouldUpdate(changes: ComponentShouldUpdateChanges<this>) {
        if (changes.num) {
          return changes.num.newVal % 2 === 0;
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
      <cmp-a>
        1
      </cmp-a>
    `);

    root.num++;
    await waitForChanges();
    expect(root).toEqualHtml(`
      <cmp-a>
        2
      </cmp-a>
    `);
    root.num++;
    await waitForChanges();
    expect(root).toEqualHtml(`
      <cmp-a>
        2
      </cmp-a>
    `);
    root.num++;
    await waitForChanges();
    expect(root).toEqualHtml(`
      <cmp-a>
        4
      </cmp-a>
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
      <cmp-a>
        1
      </cmp-a>
    `);

    root.num = 2;
    await waitForChanges();
    expect(root).toEqualHtml(`
      <cmp-a>
        2
      </cmp-a>
    `);
    root.num = 3;
    await waitForChanges();
    expect(root).toEqualHtml(`
      <cmp-a>
        2
      </cmp-a>
    `);
    root.num = 4;
    await waitForChanges();
    expect(root).toEqualHtml(`
      <cmp-a>
        4
      </cmp-a>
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
      <simple-demo message="{"text": "Hello World"}" message-any="{"text": "Hello World"}">
        <div>
          <div>
            Hello World
          </div>
          <div>
            Hello World
          </div>
        </div>
      </simple-demo>
    `);
  });

  it('updates the internal input when the prop value changes between distinct falsy states', async () => {
    @Component({ tag: 'cmp-input-wrapper' })
    class CmpA {
      @Prop() value: any;
      render() {
        return <input id='internal-input' value={this.value}></input>;
      }
    }

    const { root, waitForChanges } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-input-wrapper></cmp-input-wrapper>`,
    });

    root.value = 0;
    await waitForChanges();
    expect(root.querySelector<HTMLInputElement>('#internal-input').value).toBe('0');

    root.value = '';
    await waitForChanges();
    expect(root.querySelector<HTMLInputElement>('#internal-input').value).toBe('');

    root.value = 0;
    await waitForChanges();
    expect(root.querySelector<HTMLInputElement>('#internal-input').value).toBe('0');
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
        <div>
          empty
        </div>
      </cmp-lazy-prop>
    `);

    // Update the prop - this should work because lazy property handling
    // correctly cleaned up the shadowing own property
    root.first = 'updated';
    await page.waitForChanges();

    expect(root).toEqualHtml(`
      <cmp-lazy-prop>
        <div>
          updated
        </div>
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
        <div>
          empty
        </div>
      </cmp-lazy-prop-null>
    `);

    root.value = 'test';
    await page.waitForChanges();

    expect(root).toEqualHtml(`
      <cmp-lazy-prop-null>
        <div>
          test
        </div>
      </cmp-lazy-prop-null>
    `);
  });
  it('reflects a camelCase prop changed in componentWillLoad on first render', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Prop({ mutable: true, reflect: true }) myProp = 'default';

      componentWillLoad() {
        this.myProp = 'changed';
      }

      render() {
        return <span>{this.myProp}</span>;
      }
    }

    const { root } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a my-prop="initial"></cmp-a>`,
    });

    expect(root.getAttribute('my-prop')).toBe('changed');
  });
});
