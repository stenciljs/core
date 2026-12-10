import { mockBuildCtx, mockCompilerCtx, mockValidatedConfig } from '@stencil/core/testing';
import { isPathWithinDir } from '@utils';

import { stubComponentCompilerMeta } from '../../../types/tests/ComponentCompilerMeta.stub';
import { getComponentAssetsCopyTasks } from '../assets-copy-tasks';
import { getDestAbsPath } from '../local-copy-tasks';

describe('copy tasks clamp dest inside output tree (#5486)', () => {
  // Monorepo layout from the issue:
  //   <root>/testme/assets/css/shared.css
  //   <root>/packages/one/src/components/my-component/my-component.tsx
  //     styleUrls: ['../../../../../testme/assets/css/shared.css']
  // srcDir is <root>/packages/one/src; the stylesheet + assets live outside it.
  const srcDir = '/web/apps/bug-report/packages/one/src';
  const outDir = '/web/apps/bug-report/packages/one/dist/collection';

  function setup() {
    const config = mockValidatedConfig({ srcDir, rootDir: '/web/apps/bug-report/packages/one' });
    const compilerCtx = mockCompilerCtx(config);
    const buildCtx = mockBuildCtx(config, compilerCtx);
    return { config, buildCtx };
  }

  it('getComponentAssetsCopyTasks clamps ../ cmpRelativePath (non-collection)', () => {
    const { config, buildCtx } = setup();
    buildCtx.components = [
      stubComponentCompilerMeta({
        assetsDirs: [
          {
            absolutePath: '/web/apps/bug-report/testme/assets/css',
            cmpRelativePath: '../../../../../testme/assets/css',
            originalComponentPath: '../../../../../testme/assets/css',
          },
        ],
      }),
    ];

    const tasks = getComponentAssetsCopyTasks(config, buildCtx, outDir, false);
    expect(tasks).toHaveLength(1);
    expect(tasks[0].dest).toBe(`${outDir}/testme/assets/css`);
    expect(isPathWithinDir(outDir, tasks[0].dest)).toBe(true);
  });

  it('getComponentAssetsCopyTasks clamps out-of-srcDir assets (collection)', () => {
    const { config, buildCtx } = setup();
    buildCtx.components = [
      stubComponentCompilerMeta({
        assetsDirs: [
          {
            absolutePath: '/web/apps/bug-report/testme/assets/css',
            cmpRelativePath: '../../../../../testme/assets/css',
            originalComponentPath: '../../../../../testme/assets/css',
          },
        ],
      }),
    ];

    const tasks = getComponentAssetsCopyTasks(config, buildCtx, outDir, true);
    expect(tasks).toHaveLength(1);
    // relative(srcDir, absolutePath) starts with ../ — must stay in outDir.
    expect(isPathWithinDir(outDir, tasks[0].dest)).toBe(true);
    expect(tasks[0].dest.startsWith(`${outDir}/`)).toBe(true);
    expect(tasks[0].dest).not.toContain('..');
  });

  it('getDestAbsPath clamps ../ dest inside output dir', () => {
    expect(getDestAbsPath('shared.css', '/pkg/www', '../testme/shared.css')).toBe('/pkg/www/testme/shared.css');
    expect(getDestAbsPath('shared.css', '/pkg/www', 'assets/shared.css')).toBe('/pkg/www/assets/shared.css');
  });
});
