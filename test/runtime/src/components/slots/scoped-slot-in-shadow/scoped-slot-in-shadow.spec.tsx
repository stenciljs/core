import { render, h, describe, it, expect, waitForExist } from '@stencil/vitest';

// `checkVisibility()` is false for any `display: contents` element (`<slot_s>`, `<slot_fb>`): measure the content
const contentShown = (el: Element) => {
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getClientRects().length > 0;
};

describe('scoped slots in a shadow root', () => {
  it("don't take the shadow host's light DOM", async () => {
    const { root } = await render(
      <scoped-in-shadow-outer>
        <span slot='start'>start child</span>
        <i>outer child</i>
      </scoped-in-shadow-outer>,
    );
    await waitForExist('scoped-in-shadow-outer.hydrated');
    const shadow = root.shadowRoot!;
    const inner = shadow.querySelector('scoped-in-shadow-inner')!;
    await inner.componentOnReady();

    // the outer host's default content goes to its own slot, not the scoped child's
    const ownSlot = shadow.querySelector<HTMLSlotElement>('.own slot')!;
    expect(ownSlot.assignedElements().map((el) => el.tagName)).toEqual(['I']);
    expect(root.querySelector('i')!.checkVisibility()).toBe(true);

    // the scoped child shows its own content, so not its fallback
    expect(inner.querySelector('em')!.checkVisibility()).toBe(true);
    expect(contentShown(inner.querySelector('.default slot_fb')!)).toBe(false);

    // a forwarded slot is still a real slot of the shadow root
    expect(root.querySelector('span')!.checkVisibility()).toBe(true);
    expect(root.querySelector('span')!.assignedSlot!.getAttribute('name')).toBe('start');
  });

  it('hides a forwarded slot that has nowhere to go, and its fallback', async () => {
    const { root } = await render(
      <scoped-forward-nowhere>
        <span slot='forwarded'>forwarded child</span>
      </scoped-forward-nowhere>,
    );
    await waitForExist('scoped-forward-nowhere.hydrated');
    await waitForExist('scoped-in-shadow-inner.hydrated');

    expect(root.querySelector('span')!.checkVisibility()).toBe(false);
    // the forwarded slot's fallback follows it, so is hidden too
    const forwardedFallback = root.querySelector<HTMLElement>('slot_fb[slot="nowhere"]')!;
    expect(contentShown(forwardedFallback)).toBe(false);
    // and the inner component's default slot got nothing, so shows its own fallback
    expect(contentShown(root.querySelector('.default slot_fb')!)).toBe(true);
  });
});
