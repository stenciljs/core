import { expect, it } from 'vitest';
import type * as d from '@stencil/core';

import { mockCompilerCtx } from '../../../../testing/compiler';
import { DIST_LAZY } from '../../../../utils';
import { generateLoader } from '../generate-loader';

it('points the loader types at `loader.js`, not at the declaration file', async () => {
  const compilerCtx = mockCompilerCtx();
  const outputTarget: d.OutputTargetDistLazy = {
    type: DIST_LAZY,
    esmDir: '/dist/loader-bundle/esm',
    loaderDir: '/dist/loader-bundle/loader',
    typesDir: '/dist/types',
  };

  await generateLoader(compilerCtx, [outputTarget]);

  expect(await compilerCtx.fs.readFile('/dist/loader-bundle/loader/index.d.ts')).toBe(
    `export * from '../../types/loader.js';\n`,
  );
});
