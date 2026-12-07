import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadStencilCss, mergeViteCssOptions, processCssFile } from '../css.js';

// The `css` options (Vite's `css` config shape) reach sass / less / postcss
describe('css options', () => {
  let dir: string;
  const file = (name: string, content: string) => {
    const path = join(dir, name);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, content);
    return path;
  };
  const process = async (path: string, css?: Parameters<typeof processCssFile>[2]) =>
    (await processCssFile(path, true, css))!;

  beforeAll(() => {
    // real path: Windows' tmpdir can be an 8.3 short path (RUNNER~1); tools report the long one
    dir = realpathSync.native(mkdtempSync(join(tmpdir(), 'stencil-css-options-')));
    file('lib/_tokens.scss', '$label: "from-tokens";');
    file('lib/tokens.less', '@label: "from-less-tokens";');
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  describe('sass', () => {
    it('uses `preprocessorOptions.scss` - e.g. `loadPaths`', async () => {
      const path = file('cmp/a.scss', '@use "tokens" as t; a { content: t.$label; }');
      await expect(processCssFile(path, true)).rejects.toThrow(/tokens/);

      const { css, deps } = await process(path, {
        preprocessorOptions: { scss: { loadPaths: [join(dir, 'lib')] } },
      });
      expect(css).toContain('from-tokens');
      // imported files are dependencies (watched / HMR)
      expect(deps).toContain(join(dir, 'lib/_tokens.scss'));
    });

    it('prepends `additionalData` (a string)', async () => {
      const path = file('cmp/b.scss', 'a { content: $label; }');
      const { css } = await process(path, {
        preprocessorOptions: { scss: { additionalData: '$label: "prepended";' } },
      });
      expect(css).toContain('prepended');
    });

    it('prepends `additionalData` (a function - returning a string, or `{ content }`)', async () => {
      const path = file('cmp/c.scss', 'a { content: $label; }');
      const seen: string[] = [];
      const { css } = await process(path, {
        preprocessorOptions: {
          scss: {
            additionalData: (source, filename) => {
              seen.push(filename);
              return `$label: "from-fn";${source}`;
            },
          },
        },
      });
      expect(css).toContain('from-fn');
      expect(seen).toEqual([path]);

      const { css: css2 } = await process(path, {
        preprocessorOptions: {
          scss: { additionalData: async (source) => ({ content: `$label: "obj";${source}` }) },
        },
      });
      expect(css2).toContain('obj');
    });

    it('uses `preprocessorOptions.sass` for indented `.sass` files, not `scss`', async () => {
      const path = file('cmp/d.sass', 'a\n  content: $label\n');
      const { css } = await process(path, {
        preprocessorOptions: {
          scss: { additionalData: '$label: "wrong";\n' },
          sass: { additionalData: '$label: "indented"\n' },
        },
      });
      expect(css).toContain('indented');
    });

    it("ignores Vite's `api` option (always the modern API)", async () => {
      const path = file('cmp/e.scss', 'a { content: "ok"; }');
      const { css } = await process(path, {
        preprocessorOptions: { scss: { api: 'modern-compiler' } },
      });
      expect(css).toContain('ok');
    });
  });

  describe('less', () => {
    it('uses `preprocessorOptions.less` - `paths` (after the file dir) and `additionalData`', async () => {
      const path = file('cmp/f.less', '@import "tokens.less"; a { content: @label; b: @extra; }');
      const { css } = await process(path, {
        preprocessorOptions: {
          less: { paths: [join(dir, 'lib')], additionalData: '@extra: 1px;' },
        },
      });
      expect(css).toContain('from-less-tokens');
      expect(css).toContain('1px');
    });
  });

  describe('postcss', () => {
    const marker = (value: string) => ({
      postcssPlugin: 'marker',
      Once(root: { append(node: string): void }) {
        root.append(`.marker { content: "${value}"; }`);
      },
    });

    it('runs an inline config (`{ plugins }`)', async () => {
      const path = file('cmp/g.css', 'a { color: red; }');
      const { css } = await process(path, { postcss: { plugins: [marker('inline')] } });
      expect(css).toContain('inline');
    });

    it('loads a `postcss.config.*` from the given directory', async () => {
      file(
        'postcss-dir/postcss.config.cjs',
        `module.exports = { plugins: [{ postcssPlugin: 'm', Once(r) { r.append('.from-dir { content: "dir"; }'); } }] };`,
      );
      const path = file('cmp/h.css', 'a { color: red; }');
      const { css } = await process(path, { postcss: join(dir, 'postcss-dir') });
      expect(css).toContain('from-dir');

      // by default: the nearest config of the stylesheet - there's none here
      expect((await process(path)).css).not.toContain('from-dir');
    });
  });

  it('`loadStencilCss` passes the options on', async () => {
    file('cmp/i.scss', 'a { content: $label; }');
    const id = `\0stencil-css:${join(dir, 'cmp/i')}?tag=x-i&encapsulation=shadow&__ext=scss`;
    const result = await loadStencilCss(id, true, {
      preprocessorOptions: { scss: { additionalData: '$label: "via-load";' } },
    });
    expect(result?.code).toContain('via-load');
  });
});

describe('mergeViteCssOptions', () => {
  it("puts the plugin's own options over Vite's, per preprocessor and option", () => {
    const merged = mergeViteCssOptions(
      {
        preprocessorOptions: {
          scss: { loadPaths: ['vite'], additionalData: '$a: 1;' },
          less: { paths: ['vite-less'] },
        },
        postcss: { plugins: ['vite'] },
      },
      {
        preprocessorOptions: { scss: { additionalData: '$a: 2;' } },
        postcss: { plugins: ['own'] },
      },
      '/root',
    );
    expect(merged).toEqual({
      preprocessorOptions: {
        scss: { loadPaths: ['vite'], additionalData: '$a: 2;' },
        less: { paths: ['vite-less'] },
      },
      postcss: { plugins: ['own'] },
    });
  });

  it("resolves a `postcss` directory from Vite's root, as Vite does", () => {
    expect(mergeViteCssOptions({ postcss: './config' }, undefined, '/root').postcss).toBe(
      resolve('/root', 'config'),
    );
  });

  it('is empty when neither sets anything', () => {
    expect(mergeViteCssOptions(undefined, undefined, '/root')).toEqual({
      preprocessorOptions: {},
      postcss: undefined,
    });
  });
});
