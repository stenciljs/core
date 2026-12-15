import { AttrDeserialize, Component, Element, h, Prop, PropSerialize, State } from '@stencil/core';
import { expect, describe, it, vi } from '@stencil/vitest';

import { newSpecPage } from '../../testing';
import { withSilentWarn } from '../../testing/testing-utils';

describe('attribute deserialization', () => {
  it('deserializer is called each time a attribute changes', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      method1Called = 0;
      method2Called = 0;

      @Prop() prop1 = 1;
      @State() someState = 'hello';

      @AttrDeserialize('prop1')
      @AttrDeserialize('someState')
      method1(newValue: any) {
        this.method1Called++;
        return newValue;
      }

      @AttrDeserialize('prop1')
      method2(newValue: any) {
        this.method2Called++;
        return newValue;
      }

      componentDidLoad() {
        // deserializer called during component load as prop is set via attribute
        expect(this.method1Called).toBe(1);
        expect(this.method2Called).toBe(1);
        expect(this.prop1).toBe(123);
        expect(this.someState).toBe('hello');
      }
    }

    const { root, rootInstance, waitForChanges } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a prop-1="123"></cmp-a>`,
    });
    vi.spyOn(rootInstance, 'method1');
    vi.spyOn(rootInstance, 'method2');

    // spies were wired up after initial load
    expect(rootInstance.method1Called).toBe(1);
    expect(rootInstance.method2Called).toBe(1);

    // prop changes should not call deserializers
    root.prop1 = 100;
    await waitForChanges();

    expect(rootInstance.method1Called).toBe(1);
    expect(rootInstance.method2Called).toBe(1);

    // attribute change
    root.setAttribute('prop-1', '200');
    await waitForChanges();

    expect(rootInstance.method1Called).toBe(2);
    expect(rootInstance.method2Called).toBe(2);
    expect(rootInstance.method1).toHaveBeenLastCalledWith('200', 'prop1');
    expect(rootInstance.method2).toHaveBeenLastCalledWith('200', 'prop1');
    expect(root.prop1).toBe(200);

    // deserializer should not be called on state change
    rootInstance.someState = 'bye';
    await waitForChanges();

    expect(rootInstance.method1Called).toBe(2);
    expect(rootInstance.method2Called).toBe(2);
  });

  it('should watch for changes correctly', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      watchCalled = 0;
      @Element() host!: HTMLElement;

      @Prop() prop = 10;
      @Prop() value = 10;

      @AttrDeserialize('prop')
      @AttrDeserialize('value')
      method() {
        this.watchCalled++;
      }

      componentWillLoad() {
        // deserializer called during component load as prop is set via attribute
        expect(this.watchCalled).toBe(1);
        this.host.setAttribute('prop', '1');
        expect(this.watchCalled).toBe(2);
        this.host.setAttribute('value', '1');
        expect(this.watchCalled).toBe(3);
      }

      componentDidLoad() {
        expect(this.watchCalled).toBe(3);
        // setting the same value should not trigger the deserializer
        this.host.setAttribute('prop', '1');
        this.host.setAttribute('value', '1');
        expect(this.watchCalled).toBe(3);
        this.host.setAttribute('prop', '20');
        this.host.setAttribute('value', '30');
        expect(this.watchCalled).toBe(5);
      }
    }

    const { root, rootInstance } = await withSilentWarn(() =>
      newSpecPage({
        components: [CmpA],
        html: `<cmp-a prop="123"></cmp-a>`,
      }),
    );

    expect(rootInstance.watchCalled).toBe(5);
    vi.spyOn(rootInstance, 'method');

    // trigger updates in element
    root.setAttribute('prop', '1000');
    expect(rootInstance.method).toHaveBeenLastCalledWith('1000', 'prop');

    root.setAttribute('value', '1300');
    expect(rootInstance.method).toHaveBeenLastCalledWith('1300', 'value');
  });

  it('deserializer correctly changes the property', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Prop({ reflect: true }) prop1 = 1;
      @Prop() jsonProp = { a: 1, b: 'hello' };

      @AttrDeserialize('prop1')
      method1(newValue: any) {
        if (newValue === 'something') {
          return 1000;
        }
        return newValue;
      }

      @AttrDeserialize('jsonProp')
      method2(newValue: any) {
        try {
          return JSON.parse(newValue);
        } catch (e) {
          return newValue;
        }
      }
    }

    const { root, rootInstance, waitForChanges } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
    });
    vi.spyOn(rootInstance, 'method1');
    vi.spyOn(rootInstance, 'method2');

    // set same values, deserializer should not be called ('cos the prop is reflected)
    root.setAttribute('prop-1', '1');
    expect(rootInstance.method1).toHaveBeenCalledTimes(0);
    expect(rootInstance.method2).toHaveBeenCalledTimes(0);
    expect(root.prop1).toBe(1);

    // set different values
    root.setAttribute('prop-1', '100');
    await waitForChanges();

    expect(rootInstance.method1).toHaveBeenCalledTimes(1);
    expect(root.prop1).toBe(100);

    // special handling by deserializer
    root.setAttribute('prop-1', 'something');
    await waitForChanges();

    // because the special handling returns a different value (1000) and the prop is reflected
    // the deserializer is called again to reflect the new value
    expect(rootInstance.method1).toHaveBeenCalledTimes(3);
    expect(root.prop1).toBe(1000);

    root.setAttribute('json-prop', '{"a":99,"b":"bye"}');
    await waitForChanges();

    expect(rootInstance.method2).toHaveBeenCalledTimes(1);
    expect(root.jsonProp).toEqual({ a: 99, b: 'bye' });

    root.setAttribute('json-prop', '["item1","item2","item3"]');
    await waitForChanges();

    expect(rootInstance.method2).toHaveBeenCalledTimes(2);
    expect(root.jsonProp).toEqual(['item1', 'item2', 'item3']);

    const invalidJson = '{"invalid": json}';
    root.setAttribute('json-prop', invalidJson);
    await waitForChanges();

    expect(rootInstance.method2).toHaveBeenCalledTimes(3);
    expect(root.jsonProp).toEqual(invalidJson);

    const regularString = 'hello world';
    root.setAttribute('json-prop', regularString);
    await waitForChanges();

    expect(rootInstance.method2).toHaveBeenCalledTimes(4);
    expect(root.jsonProp).toEqual(regularString);
  });

  it('can opt back in to treating a "false" attribute as false on a boolean prop', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Prop() disabled = true;

      @AttrDeserialize('disabled')
      parseDisabled(attr: string | null) {
        return attr !== null && attr !== 'false';
      }
    }

    const { root } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a disabled="false"></cmp-a>`,
    });
    expect(root.disabled).toBe(false);

    root.setAttribute('disabled', '');
    expect(root.disabled).toBe(true);

    root.setAttribute('disabled', 'false');
    expect(root.disabled).toBe(false);

    root.setAttribute('disabled', 'true');
    root.removeAttribute('disabled');
    expect(root.disabled).toBe(false);
  });
  it('keeps the attribute when a serialized prop holds a complex value on first render', async () => {
    @Component({ tag: 'cmp-date', encapsulation: { type: 'shadow' } })
    class CmpDate {
      @Prop({ mutable: true }) value?: Date;

      @PropSerialize('value')
      toAttr(value?: Date) {
        return value ? value.toISOString().slice(0, 10) : null;
      }

      @AttrDeserialize('value')
      fromAttr(value: string | null) {
        return value ? new Date(`${value}T00:00:00Z`) : undefined;
      }

      render() {
        return <span>{this.toAttr(this.value) ?? '(no value)'}</span>;
      }
    }

    const { root } = await newSpecPage({
      components: [CmpDate],
      html: `<cmp-date value="2026-10-15"></cmp-date>`,
    });

    expect(root.getAttribute('value')).toBe('2026-10-15');
    expect(root.value).toBeInstanceOf(Date);
    expect(root.value.toISOString()).toBe('2026-10-15T00:00:00.000Z');
    expect(root.shadowRoot.querySelector('span').textContent).toBe('2026-10-15');
  });

  it('keeps a get / set prop with a serializer from receiving its own serialized value', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      setterCalls: unknown[] = [];
      private _items: string[] = ['default'];

      @Prop({ serialize: 'json' })
      get items() {
        return this._items;
      }
      set items(v: string[]) {
        this.setterCalls.push(v);
        this._items = v;
      }

      render() {
        return <p>{this.items.join(',')}</p>;
      }
    }

    const { root, rootInstance, waitForChanges } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a items='["x"]'></cmp-a>`,
    });
    expect(root.items).toEqual(['x']);

    root.items = ['a', 'b'];
    await waitForChanges();
    expect(root.items).toEqual(['a', 'b']);
    expect(root.getAttribute('items')).toBe('["a","b"]');
    expect(root.textContent).toBe('a,b');
    expect(rootInstance.setterCalls).toEqual([['x'], ['a', 'b']]);

    root.setAttribute('items', '["c"]');
    await waitForChanges();
    expect(root.items).toEqual(['c']);
    expect(root.textContent).toBe('c');
  });
});
