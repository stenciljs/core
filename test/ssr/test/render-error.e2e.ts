import { expect } from '@playwright/test';
import { test } from '@stencil/playwright';

// @ts-ignore may not be existing when project hasn't been built
type HydrateModule = typeof import('../dist/ssr/index.js');
let renderToString: HydrateModule['renderToString'];

test.describe('render errors during SSR', () => {
  test.beforeAll(async () => {
    // @ts-ignore may not be existing when project hasn't been built
    const mod = await import('../dist/ssr/index.js');
    renderToString = mod.renderToString;
  });

  for (const [tag, message] of [
    ['render-throw-cmp', "reading 'name'"],
    ['render-reject-cmp', 'async render failed'],
  ]) {
    test(`${tag}: reports the error and still renders sibling components`, async () => {
      const { html, diagnostics } = await renderToString(
        `<render-ok-cmp label="Before"></render-ok-cmp><${tag}></${tag}><render-ok-cmp label="After"></render-ok-cmp>`,
        { serializeShadowRoot: 'declarative-shadow-dom', fullDocument: false },
      );

      expect(diagnostics.some((d) => d.level === 'error' && d.messageText.includes(message))).toBe(
        true,
      );
      expect(html).toContain('Before</b>');
      expect(html).toContain('After</b>');
      expect(html).toContain(`<${tag} custom-hydrate-flag=""><template shadowrootmode="open">`);
    });
  }
});
