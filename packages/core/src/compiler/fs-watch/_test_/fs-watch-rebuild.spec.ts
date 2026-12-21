import { describe, expect, it } from 'vitest';
import type * as d from '@stencil/core';

import { mockValidatedConfig } from '../../../testing';
import { mockBuildCtx, mockCompilerCtx } from '../../../testing/compiler';
import { hasDocsChanges, isUnchangedMarkdownFile } from '../fs-watch-rebuild';

describe('fs-watch-rebuild', () => {
  describe('hasDocsChanges', () => {
    const setup = (filesChanged: string[]) => {
      const config = mockValidatedConfig({ srcDir: '/project/src' });
      const buildCtx = mockBuildCtx(config, mockCompilerCtx(config)) as d.BuildCtx;
      buildCtx.filesChanged = filesChanged;
      return { config, buildCtx };
    };

    it("is true when a component's readme or usage markdown changed", () => {
      const readme = setup(['/project/src/components/my-cmp/readme.md']);
      expect(hasDocsChanges(readme.config, readme.buildCtx)).toBe(true);

      const usage = setup(['/project/src/components/my-cmp/usage/basic.MARKDOWN']);
      expect(hasDocsChanges(usage.config, usage.buildCtx)).toBe(true);
    });

    it('is false for markdown outside srcDir and for other files', () => {
      const { config, buildCtx } = setup([
        '/project/README.md',
        '/project/src/components/my-cmp/my-cmp.tsx',
      ]);
      expect(hasDocsChanges(config, buildCtx)).toBe(false);
    });
  });

  describe('isUnchangedMarkdownFile', () => {
    const readmePath = '/project/src/components/my-cmp/readme.md';

    const setup = async (inMemoryText: string, diskText: string) => {
      const config = mockValidatedConfig({ srcDir: '/project/src' });
      const compilerCtx = mockCompilerCtx(config);
      await compilerCtx.fs.writeFile(readmePath, inMemoryText);
      await compilerCtx.fs.commit();
      config.sys.writeFileSync(readmePath, diskText);
      return { config, compilerCtx };
    };

    it('is true when the file on disk matches the in-memory copy, e.g. a readme Stencil wrote', async () => {
      const { config, compilerCtx } = await setup('# my-cmp', '# my-cmp');
      expect(isUnchangedMarkdownFile(config, compilerCtx, readmePath)).toBe(true);
    });

    it('is false when the file on disk was edited', async () => {
      const { config, compilerCtx } = await setup('# my-cmp', '# my-cmp edited');
      expect(isUnchangedMarkdownFile(config, compilerCtx, readmePath)).toBe(false);
    });

    it('is false for a markdown file the compiler has not read or written', () => {
      const config = mockValidatedConfig({ srcDir: '/project/src' });
      const compilerCtx = mockCompilerCtx(config);
      config.sys.writeFileSync(readmePath, '# my-cmp');
      expect(isUnchangedMarkdownFile(config, compilerCtx, readmePath)).toBe(false);
    });

    it('is false for files that are not markdown', async () => {
      const config = mockValidatedConfig({ srcDir: '/project/src' });
      const compilerCtx = mockCompilerCtx(config);
      const cssPath = '/project/src/components/my-cmp/my-cmp.css';
      await compilerCtx.fs.writeFile(cssPath, ':host {}');
      await compilerCtx.fs.commit();
      expect(isUnchangedMarkdownFile(config, compilerCtx, cssPath)).toBe(false);
    });
  });
});
