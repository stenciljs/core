import { render, h, describe, it, expect } from '@stencil/vitest';

describe('inline-important-styles', () => {
  it('applies `!important` inline styles over `!important` stylesheet rules', async () => {
    const { root, waitForChanges } = await render(<inline-important-styles />);

    const button = root.shadowRoot!.querySelector('button')!;
    const p = root.shadowRoot!.querySelector('p')!;

    let styles = getComputedStyle(p);
    expect(styles.color).toBe('rgb(0, 128, 0)');
    expect(styles.paddingLeft).toBe('1px');
    expect(styles.marginLeft).toBe('1px');

    button.click();
    await waitForChanges();

    expect(p.style.getPropertyPriority('color')).toBe('important');
    expect(p.style.getPropertyPriority('padding-left')).toBe('important');
    expect(p.style.getPropertyPriority('margin-left')).toBe('important');
    styles = getComputedStyle(p);
    expect(styles.color).toBe('rgb(255, 0, 0)');
    expect(styles.paddingLeft).toBe('8px');
    expect(styles.marginLeft).toBe('8px');

    button.click();
    await waitForChanges();

    expect(p.style.cssText).toBe('');
    styles = getComputedStyle(p);
    expect(styles.color).toBe('rgb(0, 128, 0)');
    expect(styles.paddingLeft).toBe('1px');
    expect(styles.marginLeft).toBe('1px');
  });
});
