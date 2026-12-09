import { Component, Element, forceUpdate, h, Host, Method, Prop, Watch } from '@stencil/core';
import { expect, describe, it } from '@stencil/vitest';
import type { ComponentShouldUpdateChanges } from '@stencil/core';

import { newSpecPage } from '../../testing';

describe('lifecycle sync', () => {
  it('should fire connected/disconnected when removed', async () => {
    let connectedCallback = 0;
    let disconnectedCallback = 0;

    @Component({ tag: 'cmp-a' })
    class CmpA {
      connectedCallback() {
        connectedCallback++;
      }
      disconnectedCallback() {
        disconnectedCallback++;
      }
    }

    const { root, doc, waitForChanges } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
    });
    expect(connectedCallback).toBe(1);
    expect(disconnectedCallback).toBe(0);

    root.remove();
    await waitForChanges();

    expect(connectedCallback).toBe(1);
    expect(disconnectedCallback).toBe(1);

    doc.body.appendChild(root);
    await waitForChanges();

    expect(connectedCallback).toBe(2);
    expect(disconnectedCallback).toBe(1);
  });

  it('should not fire connected/disconnected during recolocation', async () => {
    let connectedCallback = 0;
    let disconnectedCallback = 0;

    @Component({ tag: 'cmp-a' })
    class CmpA {
      connectedCallback() {
        connectedCallback++;
      }
      disconnectedCallback() {
        disconnectedCallback++;
      }
    }

    @Component({ tag: 'cmp-b' })
    class CmpB {
      render() {
        return (
          <div>
            <slot></slot>
          </div>
        );
      }
    }

    const { root } = await newSpecPage({
      components: [CmpA, CmpB],
      includeAnnotations: true,
      html: `<cmp-b><cmp-a></cmp-a></cmp-b>`,
    });
    expect(root).toEqualHtml(`
      <cmp-b class="hydrated">
        <div>
          <slot_s>
            <cmp-a class="hydrated"></cmp-a>
          </slot_s>
        </div>
      </cmp-b>
    `);

    expect(connectedCallback).toBe(1);
    expect(disconnectedCallback).toBe(0);
  });

  it('fire lifecycle methods', async () => {
    let log = '';
    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Prop() prop = 0;
      @Watch('prop')
      propDidChange() {
        log += ' propDidChange';
      }

      connectedCallback() {
        log += ' connectedCallback';
      }

      disconnectedCallback() {
        log += ' disconnectedCallback';
      }

      componentWillLoad() {
        log += ' componentWillLoad';
      }

      componentDidLoad() {
        log += ' componentDidLoad';
      }

      componentWillUpdate() {
        log += ' componentWillUpdate';
      }

      componentDidUpdate() {
        log += ' componentDidUpdate';
      }

      componentWillRender() {
        log += ' componentWillRender';
      }

      componentDidRender() {
        log += ' componentDidRender';
      }

      render() {
        log += ' render';
        return log.trim();
      }
    }

    const { root, waitForChanges } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
    });

    expect(root.textContent).toBe('connectedCallback componentWillLoad componentWillRender render');
    expect(log.trim()).toEqual(
      'connectedCallback componentWillLoad componentWillRender render componentDidRender componentDidLoad',
    );

    log = '';
    root.prop = 1;
    await waitForChanges();

    expect(root.textContent).toBe('propDidChange componentWillUpdate componentWillRender render');

    expect(log.trim()).toBe(
      'propDidChange componentWillUpdate componentWillRender render componentDidRender componentDidUpdate',
    );
  });

  it('implement deep equality', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      renders = 0;
      @Prop() complex: any;

      componentShouldUpdate(changes: ComponentShouldUpdateChanges<this>) {
        try {
          const { newVal, oldVal } = changes.complex;
          return JSON.stringify(newVal) !== JSON.stringify(oldVal);
        } catch {}
        return true;
      }

      render() {
        this.renders++;
      }
    }

    const { root, rootInstance, waitForChanges } = await newSpecPage({
      components: [CmpA],
      template: () => <cmp-a complexObject={[1, 2, 3]}></cmp-a>,
    });

    expect(rootInstance.renders).toBe(1);

    root.complex = [3, 2, 1];
    await waitForChanges();
    expect(rootInstance.renders).toBe(2);

    // Second does not trigger re-render
    root.complex = [3, 2, 1];
    await waitForChanges();
    expect(rootInstance.renders).toBe(2);
  });

  it('parent finishes updating when a child componentShouldUpdate returns false', async () => {
    const log: string[] = [];

    @Component({ tag: 'cmp-child' })
    class CmpChild {
      @Prop() data: { value: number };

      componentShouldUpdate(changes: ComponentShouldUpdateChanges<this>) {
        const { newVal, oldVal } = changes.data;
        return JSON.stringify(newVal) !== JSON.stringify(oldVal);
      }

      render() {
        log.push('child render');
      }
    }

    @Component({ tag: 'cmp-parent' })
    class CmpParent {
      @Prop() count = 0;

      componentDidUpdate() {
        log.push(`parent componentDidUpdate ${this.count}`);
      }

      render() {
        return <cmp-child data={{ value: 1 }}></cmp-child>;
      }
    }

    const { root, waitForChanges } = await newSpecPage({
      components: [CmpParent, CmpChild],
      template: () => <cmp-parent></cmp-parent>,
    });
    log.length = 0;

    for (let i = 1; i <= 3; i++) {
      root.count = i;
      await waitForChanges();
    }

    expect(log).toEqual([
      'parent componentDidUpdate 1',
      'parent componentDidUpdate 2',
      'parent componentDidUpdate 3',
    ]);
  });

  describe('forceUpdate overrides componentShouldUpdate returning false', () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      renders = 0;
      @Prop() value = 0;

      componentShouldUpdate() {
        return false;
      }

      render() {
        this.renders++;
      }
    }

    it('assign, then forceUpdate', async () => {
      const { root, rootInstance, waitForChanges } = await newSpecPage({
        components: [CmpA],
        template: () => <cmp-a></cmp-a>,
      });
      expect(rootInstance.renders).toBe(1);

      root.value = 1;
      forceUpdate(root);
      await waitForChanges();
      expect(rootInstance.renders).toBe(2);
    });

    it('forceUpdate, then assign', async () => {
      const { root, rootInstance, waitForChanges } = await newSpecPage({
        components: [CmpA],
        template: () => <cmp-a></cmp-a>,
      });
      expect(rootInstance.renders).toBe(1);

      forceUpdate(root);
      root.value = 1;
      await waitForChanges();
      expect(rootInstance.renders).toBe(2);

      // the forced flag must not leak into the next update
      root.value = 2;
      await waitForChanges();
      expect(rootInstance.renders).toBe(2);
    });
  });

  describe.each([
    ['setValue', {}],
    ['signalBacking', { buildFlags: { signalBacking: true, vdomSignals: true } }],
  ] as const)('componentShouldUpdate oldVal (%s)', (_, opts) => {
    it.each([undefined, null])(
      'is the rendered value (%s) when assigned more than once',
      async (initial) => {
        const seen: unknown[] = [];

        @Component({ tag: 'cmp-a' })
        class CmpA {
          @Prop() config: { label: string } | null | undefined = initial;

          componentShouldUpdate(changes: ComponentShouldUpdateChanges<this>) {
            seen.push(changes.config.oldVal);
            return true;
          }

          render() {}
        }

        const { root, waitForChanges } = await newSpecPage({
          ...opts,
          components: [CmpA],
          template: () => <cmp-a></cmp-a>,
        });

        root.config = { label: 'a' };
        root.config = { label: 'b' };
        await waitForChanges();

        expect(seen).toEqual([initial]);
      },
    );
  });

  describe('componentShouldUpdate does not see changes already rendered', () => {
    it('ignores changes made in componentWillUpdate', async () => {
      const seen: string[][] = [];

      @Component({ tag: 'cmp-a' })
      class CmpA {
        @Prop() a = 0;
        @Prop() b = 0;

        componentShouldUpdate(changes: ComponentShouldUpdateChanges<this>) {
          seen.push(Object.keys(changes));
          return true;
        }

        componentWillUpdate() {
          if (this.a === 1) this.b = 1;
        }

        render() {}
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [CmpA],
        template: () => <cmp-a></cmp-a>,
      });

      root.a = 1;
      await waitForChanges();
      root.a = 2;
      await waitForChanges();

      expect(seen).toEqual([['a'], ['a']]);
    });

    it('ignores changes made while an async componentWillUpdate is pending', async () => {
      const seen: string[][] = [];
      let resolveWillUpdate: () => void;

      @Component({ tag: 'cmp-a' })
      class CmpA {
        @Prop() a = 0;
        @Prop() b = 0;

        componentShouldUpdate(changes: ComponentShouldUpdateChanges<this>) {
          seen.push(Object.keys(changes));
          return true;
        }

        componentWillUpdate() {
          if (this.a === 1) return new Promise<void>((r) => (resolveWillUpdate = r));
        }

        render() {}
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [CmpA],
        template: () => <cmp-a></cmp-a>,
      });

      root.a = 1;
      const flushing = waitForChanges();
      await new Promise((r) => setTimeout(r));
      expect(resolveWillUpdate).toBeDefined();
      root.b = 1;
      resolveWillUpdate();
      await flushing;
      await waitForChanges();
      root.a = 2;
      await waitForChanges();

      expect(seen).toEqual([['a'], ['a']]);
    });
  });

  it('forceUpdate inside componentWillUpdate does not force the next update', async () => {
    @Component({ tag: 'cmp-a' })
    class CmpA {
      @Element() el: HTMLElement;
      renders = 0;
      @Prop() value = 0;

      componentShouldUpdate() {
        return this.value === 1;
      }

      componentWillUpdate() {
        forceUpdate(this.el);
      }

      render() {
        this.renders++;
      }
    }

    const { root, rootInstance, waitForChanges } = await newSpecPage({
      components: [CmpA],
      template: () => <cmp-a></cmp-a>,
    });

    root.value = 1;
    await waitForChanges();
    expect(rootInstance.renders).toBe(2);

    root.value = 2;
    await waitForChanges();
    expect(rootInstance.renders).toBe(2);
  });

  describe('childrens', () => {
    it('sync', async () => {
      const log: string[] = [];
      @Component({
        tag: 'cmp-a',
      })
      class CmpA {
        @Prop() prop: string;
        componentWillLoad() {
          log.push('componentWillLoad a');
        }
        componentDidLoad() {
          log.push('componentDidLoad a');
        }
        componentWillUpdate() {
          log.push('componentWillUpdate a');
        }
        componentDidUpdate() {
          log.push('componentDidUpdate a');
        }
        render() {
          return (
            <Host>
              <cmp-b id='b1' prop={this.prop}>
                <cmp-b id='b2' prop={this.prop}>
                  <cmp-b id='b3' prop={this.prop}></cmp-b>
                </cmp-b>
              </cmp-b>
            </Host>
          );
        }
      }
      @Component({
        tag: 'cmp-b',
      })
      class CmpB {
        @Element() el: HTMLElement;
        @Prop() prop: string;
        componentWillLoad() {
          log.push(`componentWillLoad ${this.el.id}`);
        }
        componentDidLoad() {
          log.push(`componentDidLoad ${this.el.id}`);
        }
        componentWillUpdate() {
          log.push(`componentWillUpdate ${this.el.id}`);
        }
        componentDidUpdate() {
          log.push(`componentDidUpdate ${this.el.id}`);
        }
      }
      const { root, waitForChanges } = await newSpecPage({
        components: [CmpA, CmpB],
        template: () => <cmp-a></cmp-a>,
      });
      expect(log).toEqual([
        'componentWillLoad a',
        'componentWillLoad b1',
        'componentWillLoad b2',
        'componentWillLoad b3',
        'componentDidLoad b3',
        'componentDidLoad b2',
        'componentDidLoad b1',
        'componentDidLoad a',
      ]);
      log.length = 0;
      forceUpdate(root);
      await waitForChanges();
      expect(log).toEqual(['componentWillUpdate a', 'componentDidUpdate a']);

      log.length = 0;
      root.prop = 'something else';
      await waitForChanges();
      expect(log).toEqual([
        'componentWillUpdate a',
        'componentWillUpdate b1',
        'componentWillUpdate b2',
        'componentWillUpdate b3',
        'componentDidUpdate b3',
        'componentDidUpdate b2',
        'componentDidUpdate b1',
        'componentDidUpdate a',
      ]);
    });
  });

  it('all state is available on "will" lifecycles', async () => {
    @Component({ tag: 'cmp-child' })
    class CmpChild {
      @Prop() width = 0;
      @Prop() height = 0;

      componentWillLoad() {
        expect(this.width).toEqual(100);
        expect(this.height).toEqual(100);
      }

      componentWillUpdate() {
        expect(this.width).toEqual(this.height);
      }

      componentWillRender() {
        expect(this.width).toEqual(this.height);
      }

      render() {
        return (
          <Host>
            {this.width}x{this.height}
          </Host>
        );
      }
    }

    @Component({ tag: 'cmp-root' })
    class CmpRoot {
      @Prop({ mutable: true }) value = 100;
      @Prop({ mutable: true }) value2 = 100;

      @Method()
      next() {
        this.value *= 2;
        this.value2 *= 2;
      }

      componentWillLoad() {
        expect(this.value).toEqual(this.value2);
      }

      componentWillUpdate() {
        expect(this.value).toEqual(this.value2);
      }

      componentWillRender() {
        expect(this.value).toEqual(this.value2);
      }

      render() {
        return <cmp-child width={this.value} height={this.value} />;
      }
    }

    const { root, waitForChanges } = await newSpecPage({
      components: [CmpChild, CmpRoot],
      template: () => <cmp-root></cmp-root>,
    });
    expect(root).toEqualHtml(`
      <cmp-root>
        <cmp-child>
          100x100
        </cmp-child>
      </cmp-root>
    `);
    await root.next();
    await waitForChanges();
    expect(root).toEqualHtml(`
      <cmp-root>
        <cmp-child>
          200x200
        </cmp-child>
      </cmp-root>
    `);
  });

  it('call disconnectedCallback even if the element is immediately removed', async () => {
    let connected = 0;
    let disconnected = 0;

    @Component({ tag: 'cmp-a' })
    class CmpA {
      connectedCallback() {
        connected++;
      }

      disconnectedCallback() {
        disconnected++;
      }

      render() {
        return <Host></Host>;
      }
    }

    const { doc, waitForChanges } = await newSpecPage({
      components: [CmpA],
    });

    const a1 = doc.createElement('cmp-a');
    doc.body.appendChild(a1);
    a1.remove();

    await waitForChanges();

    expect(connected).toEqual(1);
    expect(disconnected).toEqual(1);
  });

  it('calls disconnect and connect when an element is moved in the DOM', async () => {
    let connected = 0;
    let disconnected = 0;

    @Component({ tag: 'cmp-a' })
    class CmpA {
      connectedCallback() {
        connected++;
      }

      disconnectedCallback() {
        disconnected++;
      }

      render() {
        return <Host></Host>;
      }
    }

    const { doc, waitForChanges } = await newSpecPage({
      components: [CmpA],
    });

    const cmp = doc.createElement('cmp-a');
    doc.body.appendChild(cmp);

    await waitForChanges();

    // Create a container we will move the component to
    const container = doc.createElement('div');
    doc.body.appendChild(container);

    // Move the component
    container.appendChild(cmp);

    container.remove();

    expect(connected).toEqual(2);
    expect(disconnected).toEqual(2);
  });
});
