import { expect, it } from 'vitest';
import type * as d from '@stencil/core';

import { mockValidatedConfig } from '../../../testing';
import { mockBuildCtx, mockCompilerCtx } from '../../../testing/compiler';
import { join, LOADER_BUNDLE, STANDALONE, TYPES } from '../../../utils';
import { generateTypes } from '../generate-types';

it('declares `setRegistry` with only the `registry` parameter', async () => {
  const typesTarget: d.OutputTargetTypes = { type: TYPES, dir: '/dist/types' };
  const config = mockValidatedConfig({
    srcDir: '/src',
    outputTargets: [
      { type: LOADER_BUNDLE, dir: '/dist/loader-bundle' },
      { type: STANDALONE, dir: '/dist/standalone' },
      typesTarget,
    ],
  });
  const compilerCtx = mockCompilerCtx(config);
  await compilerCtx.fs.writeFile('/src/index.ts', '', { immediateWrite: true });
  await compilerCtx.fs.writeFile(
    join(config.sys.getCompilerExecutingPath(), '../../declarations/stencil-public-runtime.d.ts'),
    '',
  );

  await generateTypes(config, compilerCtx, mockBuildCtx(config, compilerCtx), typesTarget);

  expect
    .soft(await compilerCtx.fs.readFile('/dist/types/loader.d.ts'))
    .toContain('export declare function setRegistry(registry: CustomElementRegistry): void;');
  expect
    .soft(await compilerCtx.fs.readFile('/dist/types/standalone.d.ts'))
    .toContain('export declare const setRegistry: (registry: CustomElementRegistry) => void;');
});
