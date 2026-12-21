import { h } from '@stencil/core';
import { render } from '@wdio/browser-runner/stencil';
import { $, expect } from '@wdio/globals';

describe('slot-select-default', function () {
  beforeEach(async () => {
    render({
      template: () => <slot-select-default-root></slot-select-default-root>,
    });
    await $('slot-select-default-root').waitForExist();
  });

  it('keeps option order and selects the first option by default', async () => {
    const select = document.querySelector('#default-select select') as HTMLSelectElement;
    expect(Array.from(select.options).map((option) => option.value)).toEqual(['a', 'b', 'c']);
    expect(select.selectedIndex).toBe(0);
    expect(select.value).toBe('a');
  });

  it('respects an explicit selected option', async () => {
    const select = document.querySelector('#explicit-select select') as HTMLSelectElement;
    expect(Array.from(select.options).map((option) => option.value)).toEqual(['a', 'b', 'c']);
    expect(select.selectedIndex).toBe(1);
    expect(select.value).toBe('b');
  });
});
