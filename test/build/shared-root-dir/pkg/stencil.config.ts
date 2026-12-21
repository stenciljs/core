import type { Config } from '@stencil/core';

export const config: Config = {
  namespace: 'SharedRootDir',
  outputTargets: [{ type: 'loader-bundle' }],
};
