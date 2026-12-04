import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getCssPlugins, inlineLocalCssImports, runCssPlugins } from '../css-plugins.js';
import { loadStencilCss, processCssFile } from '../css.js';

let dir: string;
beforeAll(() => {
  dir = join(tmpdir(), `stencil-unplugin-css-plugins-${process.pid}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'globals.css'), ':host { box-sizing: border-box; }');
  writeFileSync(join(dir, 'nested.css'), '@import "./globals.css";\n.nested { color: red; }');
  writeFileSync(join(dir, 'cmp.css'), '.cmp { color: blue; }');
  writeFileSync(join(dir, 'cmp.fake'), '$color: green;');
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** a stand-in for `@stencil-community/postcss` with `injectGlobalPaths` */
const injectPlugin = (paths: string[]) => ({
  name: 'inject',
  pluginType: 'css',
  transform: (code: string, id: string, ctx: { config: { rootDir: string } }) =>
    id.endsWith('.css')
      ? {
          id,
          code: paths.map((p) => `@import "${join(ctx.config.rootDir, p)}";`).join('') + code,
        }
      : null,
});

/** a stand-in for a preprocessor plugin (`@stencil/sass`): `.fake` -> `.css` */
const fakeCompiler = {
  name: 'fake',
  pluginType: 'css',
  transform: (code: string, id: string) =>
    id.endsWith('.fake')
      ? {
          id: id.replace(/\.fake$/, '.css'),
          code: `.compiled { color: ${code.match(/\$color: (\w+)/)?.[1]}; }`,
          dependencies: [join(dir, 'partial.fake')],
        }
      : null,
};

describe('getCssPlugins', () => {
  it('keeps only css plugins with a transform', () => {
    const css = { name: 'a', pluginType: 'css', transform: () => null };
    expect(
      getCssPlugins([
        css,
        { name: 'rollup-ish', transform: () => null },
        { pluginType: 'css' },
        null,
      ]),
    ).toEqual([css]);
    expect(getCssPlugins(undefined)).toEqual([]);
  });
});

describe('inlineLocalCssImports', () => {
  it('inlines local .css imports (recursively), leaving the rest', () => {
    const deps: string[] = [];
    const css = inlineLocalCssImports(
      `@import "./nested.css";\n@import url("https://example.com/x.css");\n@import "./missing.css";`,
      join(dir, 'entry.css'),
      deps,
    );
    expect(css).toContain(':host { box-sizing: border-box; }');
    expect(css).toContain('.nested { color: red; }');
    expect(css).toContain('@import url("https://example.com/x.css");');
    expect(css).toContain('@import "./missing.css";');
    expect(deps).toEqual([join(dir, 'nested.css'), join(dir, 'globals.css')]);
  });
});

describe('runCssPlugins', () => {
  it('returns null when no plugin handles the file', async () => {
    expect(
      await runCssPlugins({ plugins: [fakeCompiler], rootDir: dir }, '.a {}', join(dir, 'cmp.css')),
    ).toBeNull();
  });

  it('chains plugins - each gets the previous output and id', async () => {
    const result = await runCssPlugins(
      { plugins: [fakeCompiler, injectPlugin(['globals.css'])], rootDir: dir },
      '$color: green;',
      join(dir, 'cmp.fake'),
    );
    expect(result?.id).toBe(join(dir, 'cmp.css'));
    expect(result?.css).toContain('.compiled { color: green; }');
    // the injected `@import` is inlined
    expect(result?.css).toContain(':host { box-sizing: border-box; }');
    expect(result?.css).not.toContain('@import');
    expect(result?.deps).toEqual([join(dir, 'partial.fake'), join(dir, 'globals.css')]);
  });

  it('throws a plugin error diagnostic, naming the file', async () => {
    const failing = {
      name: 'failing',
      pluginType: 'css',
      transform: (_c: string, _id: string, ctx: { diagnostics: unknown[] }) => {
        ctx.diagnostics.push({ level: 'error', header: 'sass error', messageText: 'boom' });
        return { code: '' };
      },
    };
    await expect(
      runCssPlugins({ plugins: [failing], rootDir: dir }, '', join(dir, 'cmp.css')),
    ).rejects.toThrow(`${join(dir, 'cmp.css')}: sass error: boom`);
  });
});

describe('processCssFile / loadStencilCss with css plugins', () => {
  it('runs the plugins before the built-in pipeline', async () => {
    const result = await processCssFile(join(dir, 'cmp.css'), true, {
      plugins: [injectPlugin(['globals.css'])],
      rootDir: dir,
    });
    expect(result?.css).toMatch(/:host\s*\{\s*box-sizing: border-box;?\s*\}/);
    expect(result?.css).toMatch(/\.cmp\s*\{\s*color: (blue|#00f);?\s*\}/);
    expect(result?.deps).toContain(join(dir, 'globals.css'));
  });

  it('is unchanged without plugins', async () => {
    const result = await processCssFile(join(dir, 'cmp.css'), true);
    expect(result?.css).not.toContain('box-sizing');
  });

  it('passes the plugins through loadStencilCss', async () => {
    const id = `\x00stencil-css:${join(dir, 'cmp')}?tag=my-cmp&encapsulation=shadow&__ext=css`;
    const result = await loadStencilCss(id, true, {
      plugins: [injectPlugin(['globals.css'])],
      rootDir: dir,
    });
    expect(result?.code).toContain('box-sizing');
  });

  it('names the file (and position) in lightningcss errors', async () => {
    writeFileSync(join(dir, 'bad.css'), '::slotted(.a):focus-visible { color: red; }');
    await expect(processCssFile(join(dir, 'bad.css'), true)).rejects.toThrow(
      new RegExp(`${join(dir, 'bad.css')}:\\d+:\\d+: `),
    );
  });
});
