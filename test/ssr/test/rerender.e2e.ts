import { expect } from '@playwright/test';
import { test } from '@stencil/playwright';

// @ts-ignore may not be existing when project hasn't been built
type HydrateModule = typeof import('../dist/ssr/index.js');
let renderToString: HydrateModule['renderToString'];

test.describe('parent re-render during SSR', () => {
  test.beforeAll(async () => {
    // @ts-ignore may not be existing when project hasn't been built
    const mod = await import('../dist/ssr/index.js');
    renderToString = mod.renderToString;
  });

  test('loads children once when the parent updates before its first render completes', async () => {
    const { html, diagnostics } = await renderToString(
      '<rerender-parent-cmp></rerender-parent-cmp>',
      {
        fullDocument: false,
      },
    );

    expect(diagnostics).toEqual([]);
    expect(html).toContain('loads: 1');
  });
});
