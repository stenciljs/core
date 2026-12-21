import { Component, forceUpdate, h, Prop, State } from '@stencil/core';
import { expect, describe, it, vi } from '@stencil/vitest';

import { newSpecPage } from '../../testing';

describe('update-component', () => {
  describe('attachToAncestor', () => {
    it('clears sibling render promises when only the children update', async () => {
      @Component({ tag: 'parent-cmp' })
      class Parent {
        render() {
          return [<child-cmp />, <child-cmp />];
        }
      }

      @Component({ tag: 'child-cmp' })
      class Child {
        render() {
          return <span>child</span>;
        }
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [Parent, Child],
        html: '<parent-cmp></parent-cmp>',
      });
      const children = root.querySelectorAll('child-cmp');
      expect(children).toHaveLength(2);

      children.forEach((child) => forceUpdate(child));
      await waitForChanges();
      expect(root['s-p']).toHaveLength(0);

      children.forEach((child) => forceUpdate(child));
      await waitForChanges();
      expect(root['s-p']).toHaveLength(0);
    });

    it('keeps pending sibling promises intact when earlier siblings finish', async () => {
      let releaseThird: (() => void) | undefined;

      @Component({ tag: 'parent-order-cmp' })
      class ParentOrder {
        render() {
          return [<child-order-cmp />, <child-order-cmp />, <child-order-cmp slow={true} />];
        }
      }

      @Component({ tag: 'child-order-cmp' })
      class ChildOrder {
        @Prop() slow = false;
        private hasLoaded = false;

        componentWillRender() {
          if (this.slow && this.hasLoaded) {
            return new Promise<void>((resolve) => {
              releaseThird = resolve;
            });
          }
          this.hasLoaded = true;
        }

        render() {
          return <span>child</span>;
        }
      }

      const { root, waitForChanges } = await newSpecPage({
        components: [ParentOrder, ChildOrder],
        html: '<parent-order-cmp></parent-order-cmp>',
      });
      const children = root.querySelectorAll('child-order-cmp');
      expect(children).toHaveLength(3);

      children.forEach((child) => forceUpdate(child));
      const pendingChanges = waitForChanges();
      await new Promise((resolve) => setTimeout(resolve, 10));

      // First two siblings have resolved, while the third is still pending.
      expect(releaseThird).toBeDefined();
      expect(root['s-p']).toHaveLength(1);

      // The single remaining promise must still be pending (not a stale resolved sibling).
      const raceResult = await Promise.race([
        root['s-p'][0].then(() => 'resolved'),
        Promise.resolve('pending'),
      ]);
      expect(raceResult).toBe('pending');

      releaseThird!();
      await pendingChanges;
      expect(root['s-p']).toHaveLength(0);
    });
  });

  describe('scheduleUpdate - re-entrancy guard', () => {
    it('should coalesce a state write during render() into a single follow-up render under taskQueue: immediate', async () => {
      let renderCount = 0;

      @Component({ tag: 'cmp-reentry' })
      class CmpReentry {
        @Prop() trigger = 0;
        @State() measured = 0;

        render() {
          renderCount++;
          // guards the test itself against hanging if the re-entrancy guard regresses
          if (renderCount > 10) {
            throw new Error('render() re-entered unboundedly');
          }
          this.measured++;
          return h('div', null, this.measured);
        }
      }

      const page = await newSpecPage({
        components: [CmpReentry],
        html: `<cmp-reentry></cmp-reentry>`,
      });

      // simulate `taskQueue: 'immediate'`, where BUILD.taskQueue is `false`
      page.build.taskQueue = false;

      renderCount = 0;
      page.rootInstance.trigger = 1;
      await page.waitForChanges();

      // one external update should cause exactly one follow-up render, even though
      // `render()` writes state on every pass (the re-entrancy guard should dedupe it)
      expect(renderCount).toBe(1);
    });
  });

  describe('scheduleUpdate - initial load with queueMicrotask', () => {
    @Component({
      tag: 'test-cmp',
    })
    class TestCmp {
      @State() count = 0;

      render() {
        return h('div', null, `Count: ${this.count}`);
      }
    }

    it('should use queueMicrotask for initial load dispatch', async () => {
      const queueMicrotaskSpy = vi.spyOn(global, 'queueMicrotask');

      const page = await newSpecPage({
        components: [TestCmp],
        html: `<test-cmp></test-cmp>`,
      });

      expect(queueMicrotaskSpy).toHaveBeenCalled();
      expect(page.root.textContent).toContain('Count: 0');

      queueMicrotaskSpy.mockRestore();
    });

    it('should not interfere with following render dispatch events', async () => {
      let componentWillRender = 0;
      const queueMicrotaskSpy = vi.spyOn(global, 'queueMicrotask');

      @Component({
        tag: 'update-test-cmp',
      })
      class UpdateTestCmp {
        @State() count = 0;

        increment() {
          this.count++;
        }

        componentWillRender() {
          componentWillRender++;
        }

        render() {
          return h('div', null, `Count: ${this.count}`);
        }
      }

      const page = await newSpecPage({
        components: [UpdateTestCmp],
        html: `<update-test-cmp></update-test-cmp>`,
      });

      expect(page.root.textContent).toBe('Count: 0');
      expect(componentWillRender).toBe(1);

      page.rootInstance.increment();
      await page.waitForChanges();

      expect(page.root.textContent).toContain('Count: 1');
      expect(queueMicrotaskSpy).toHaveBeenCalledTimes(1);
      expect(componentWillRender).toBe(2);

      queueMicrotaskSpy.mockRestore();
    });
  });
});
