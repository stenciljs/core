import { h } from '@stencil/core';
import { render } from '@wdio/browser-runner/stencil';

describe('scoped-slot-select', () => {
  async function getSelect(): Promise<HTMLSelectElement> {
    await $('scoped-slot-select select').waitForExist();
    await browser.waitUntil(async () => {
      const select = document.querySelector('scoped-slot-select select');
      return select && select.querySelectorAll('option').length === 4;
    });
    return document.querySelector('scoped-slot-select select') as HTMLSelectElement;
  }

  it('selects the first option when none is marked selected', async () => {
    render({
      template: () => (
        <scoped-slot-select>
          <option value="1">1</option>
          <option value="2">2</option>
          <option value="3">3</option>
          <option value="BAR">BAR</option>
        </scoped-slot-select>
      ),
    });

    const select = await getSelect();
    expect(Array.from(select.options).map((option) => option.value)).toEqual(['1', '2', '3', 'BAR']);
    expect(select.selectedIndex).toBe(0);
    expect(select.value).toBe('1');
  });

  it('keeps an explicitly selected option selected', async () => {
    render({
      template: () => (
        <scoped-slot-select>
          <option value="1">1</option>
          <option value="2">2</option>
          <option value="3" selected={true}>
            3
          </option>
          <option value="BAR">BAR</option>
        </scoped-slot-select>
      ),
    });

    const select = await getSelect();
    expect(Array.from(select.options).map((option) => option.value)).toEqual(['1', '2', '3', 'BAR']);
    expect(select.value).toBe('3');
  });
});
