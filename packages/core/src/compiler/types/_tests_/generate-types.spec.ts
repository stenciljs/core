import { describe, expect, it } from 'vitest';

import { mockValidatedConfig } from '../../../testing';
import { mockBuildCtx, mockCompilerCtx } from '../../../testing/compiler';
import { join, LOADER_BUNDLE, STANDALONE, TYPES } from '../../../utils';
import { generateTypes } from '../generate-types';
import { stubComponentCompilerMeta } from './ComponentCompilerMeta.stub';

describe('generateTypes', () => {
  it('writes relative imports with a file extension, for `nodenext` consumers', async () => {
    const config = mockValidatedConfig({
      srcDir: '/src',
      outputTargets: [
        { type: LOADER_BUNDLE, dir: '/dist/loader-bundle' },
        {
          type: STANDALONE,
          dir: '/dist/standalone',
          customElementsExportBehavior: 'single-export-module',
        },
        { type: TYPES, dir: '/dist/types' },
      ],
    });
    const compilerCtx = mockCompilerCtx(config);
    const buildCtx = mockBuildCtx(config, compilerCtx);
    buildCtx.components = [
      stubComponentCompilerMeta({ tagName: 'my-cmp', sourceFilePath: '/src/my-cmp/my-cmp.tsx' }),
    ];
    await compilerCtx.fs.writeFile('/src/index.ts', `export {};`);
    await compilerCtx.fs.writeFile(
      '/src/components.d.ts',
      `import { JSXBase } from "@stencil/core/runtime";`,
      { immediateWrite: true },
    );

    await compilerCtx.fs.writeFile(
      join(config.sys.getCompilerExecutingPath(), '../../declarations/stencil-public-runtime.d.ts'),
      `export {};`,
    );

    await generateTypes(config, compilerCtx, buildCtx, { type: TYPES, dir: '/dist/types' });

    const specifiers = async (filePath: string) =>
      [...(await compilerCtx.fs.readFile(filePath)).matchAll(/from ['"](.+)['"]/g)].map(
        ([, specifier]) => specifier,
      );
    expect(await specifiers('/dist/types/loader.d.ts')).toEqual(['./components.js']);
    expect(await specifiers('/dist/types/standalone.d.ts')).toEqual(['./components.js']);
    expect(await specifiers('/dist/types/components.d.ts')).toEqual([
      './stencil-public-runtime.js',
    ]);
    expect(await specifiers('/dist/standalone/my-cmp.d.ts')).toEqual([
      '../types/components.js',
      '../types/stencil-public-runtime.js',
    ]);
    expect(await specifiers('/dist/standalone/index.d.ts')).toEqual([
      '../types/my-cmp/my-cmp.js',
      './my-cmp.js',
      '../types/standalone.js',
      '../types/index.js',
    ]);
  });
});
