import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, type InlineConfig } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { stencilVite } from '../src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(__dirname, 'fixtures');
// Root is the package dir so Vite can find node_modules/@stencil/core
const pkgRoot = join(__dirname, '..');

async function buildFixture(
  filename: string,
  ssr = false,
  config: { css?: InlineConfig['css']; plugin?: Parameters<typeof stencilVite>[0] } = {},
): Promise<string> {
  const result = await build({
    root: pkgRoot,
    plugins: [stencilVite(config.plugin)],
    css: config.css,
    build: {
      write: false,
      ssr,
      rollupOptions: {
        input: resolve(fixturesDir, filename),
        // Keep @stencil/core and virtual: as externals — we're testing the
        // plugin's transform/load hooks, not the Stencil runtime itself.
        external: [/^@stencil\/core/, /^virtual:/],
      },
    },
    logLevel: 'silent',
  });

  const output = Array.isArray(result) ? result[0] : result;
  if (!('output' in output) || !output.output) {
    throw new Error('Vite build failed to produce output');
  }
  return output.output
    .filter((c) => c.type === 'chunk')
    .map((c) => c.code)
    .join('\n');
}

describe('@stencil/unplugin integration', () => {
  it('transforms a basic component — tag name is registered', async () => {
    const code = await buildFixture('my-button.tsx');
    expect(code).toMatch(/my-button/);
    expect(code).toContain('defineCustomElement');
  });

  it('inlines styleUrl CSS as a default export function', async () => {
    const code = await buildFixture('my-card.tsx');
    expect(code).toMatch(/my-card/);
    // CSS content from my-card.css is embedded as a string
    expect(code).toContain('coral');
  });

  it('resolves cross-file inheritance — inherited @Prop appears in output', async () => {
    const code = await buildFixture('my-derived.tsx');
    expect(code).toMatch(/my-derived/);
    // Both the inherited prop and the own prop must be in the compact member meta
    expect(code).toMatch(/baseProp/);
    expect(code).toMatch(/ownProp/);
  });

  it('inline Mixin — component bundles and registers tag', async () => {
    const code = await buildFixture('my-mixin-cmp.tsx');
    expect(code).toMatch(/my-mixin-cmp/);
    expect(code).toContain('defineCustomElement');
    expect(code).toMatch(/name/); // own @Prop present in meta
  });

  it('cross-file Mixin factory — component bundles and registers tag', async () => {
    const code = await buildFixture('my-cross-mixin-cmp.tsx');
    expect(code).toMatch(/my-cross-mixin-cmp/);
    expect(code).toContain('defineCustomElement');
  });

  it('resolves 3-level cross-file chain — plain base class gets HTMLElement, middle @Prop inherited', async () => {
    const code = await buildFixture('my-deep-derived.tsx');
    expect(code).toMatch(/my-deep-derived/);
    expect(code).toMatch(/middleProp/);
    expect(code).toMatch(/deepProp/);
    // GrandBase (plain class) must have HTMLElement in the chain — verified
    // at runtime in browser.spec.ts; here we just check the bundle is valid.
    expect(code).toContain('defineCustomElement');
  });
});

/**
 * Build a JS entry that imports a stylesheet and return the emitted CSS.
 * @param entry path of the entry, relative to `fixtures/`
 * @returns the CSS asset's contents
 */
async function buildCss(entry: string): Promise<string> {
  const result = await build({
    root: pkgRoot,
    plugins: [stencilVite()],
    build: { write: false, rollupOptions: { input: join(fixturesDir, entry) } },
    logLevel: 'silent',
  });
  const output = Array.isArray(result) ? result[0] : result;
  if (!('output' in output)) throw new Error('Vite build failed to produce output');
  return output.output
    .filter((o) => o.type === 'asset' && o.fileName.endsWith('.css'))
    .map((o) => String((o as { source: string | Uint8Array }).source))
    .join('');
}

describe("Vite's `css` config", () => {
  // written outside the package: the docs tests scan it for components, and this stylesheet only
  // compiles with the options below
  let dir: string;
  let css: InlineConfig['css'];
  beforeAll(() => {
    // real path: Windows' tmpdir can be an 8.3 short path (RUNNER~1); tools report the long one
    dir = realpathSync.native(mkdtempSync(join(tmpdir(), 'stencil-unplugin-css-')));
    mkdirSync(join(dir, 'sass-lib'));
    writeFileSync(join(dir, 'sass-lib/_tokens.scss'), '$tokens-color: rebeccapurple;');
    writeFileSync(
      join(dir, 'my-scss-options.scss'),
      `@use 'tokens';\n:host { color: tokens.$tokens-color; border-color: $injected-color; }`,
    );
    writeFileSync(
      join(dir, 'my-scss-options.tsx'),
      `import { Component, h } from '@stencil/core';
@Component({ tag: 'my-scss-options', styleUrl: 'my-scss-options.scss', encapsulation: { type: 'shadow' } })
export class MyScssOptions {
  render() {
    return <slot />;
  }
}`,
    );
    css = {
      preprocessorOptions: {
        scss: {
          loadPaths: [join(dir, 'sass-lib')],
          additionalData: '$injected-color: tomato;',
        },
      },
    };
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('compiles component Sass with `css.preprocessorOptions`', async () => {
    const code = await buildFixture(join(dir, 'my-scss-options.tsx'), false, { css });
    expect(code).toMatch(/rebeccapurple|#639/);
    expect(code).toMatch(/tomato|#ff6347/);
  });

  it("the plugin's `css` option overrides it, per option", async () => {
    const code = await buildFixture(join(dir, 'my-scss-options.tsx'), false, {
      css,
      plugin: {
        css: { preprocessorOptions: { scss: { additionalData: '$injected-color: teal;' } } },
      },
    });
    expect(code).toMatch(/rebeccapurple|#639/); // Vite's `loadPaths` still applies
    expect(code).toMatch(/teal|#008080/);
    expect(code).not.toMatch(/tomato|#ff6347/);
  });
});

describe('Build flag folding', () => {
  it('drops Build.isServer-gated code and its imports from a client build', async () => {
    const code = await buildFixture('my-build-flag.tsx');
    expect(code).toMatch(/my-build-flag/);
    expect(code).not.toContain('SERVER_ONLY_PAYLOAD');
  });

  it('keeps Build.isServer-gated code in an ssr build', async () => {
    const code = await buildFixture('my-build-flag.tsx', true);
    expect(code).toContain('SERVER_ONLY_PAYLOAD');
  });
});

describe('virtual global-stylesheet imports under Vite', () => {
  it('resolves them from a partial, where only the alias can reach them', async () => {
    const css = await buildCss('virtual-css/entry-partial.js');

    expect(css).not.toMatch(/stencil-(hydrate|component-globals|css-components)/);
    expect(css).toMatch(/my-global-styled\s*\{\s*display:\s*block/);
    expect(css).toMatch(/@layer cmps\s*\{[^}]*my-css-badge/);
    expect(css).toContain('.user-rule');

    // CSS-only components never hydrate, so hiding them would be permanent
    const hiddenTags = css.match(/([a-z0-9,-]+)\{visibility:hidden\}/)?.[1].split(',') ?? [];
    expect(hiddenTags).toContain('my-button');
    expect(hiddenTags).not.toContain('my-css-badge');
  });
});
