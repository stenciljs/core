import { describe, expect, it, vi } from 'vitest';

import { unpluginStencil } from '../plugin.js';

type ResolveId = (this: unknown, id: string, importer?: string) => Promise<unknown> | unknown;

const resolveIdOf = (options = {}) => {
  const plugin = unpluginStencil.vite(options) as unknown as { resolveId: ResolveId };
  return plugin.resolveId;
};

describe('bare `@stencil/core` resolution', () => {
  const ctx = () => ({ resolve: vi.fn(async (id: string) => ({ id: `/resolved/${id}` })) });

  it('build mode: points it at the standalone client runtime the components use', async () => {
    const c = ctx();
    const result = await resolveIdOf().call(c, '@stencil/core', '/src/utils/store.ts');
    expect(c.resolve).toHaveBeenCalledWith(
      '@stencil/core/runtime/client/standalone',
      '/src/utils/store.ts',
      { skipSelf: true },
    );
    expect(result).toEqual({ id: '/resolved/@stencil/core/runtime/client/standalone' });
  });

  it('spec-page mode: still points it at `@stencil/core/testing`', async () => {
    const c = ctx();
    await resolveIdOf({ mode: 'spec-page' }).call(c, '@stencil/core', '/src/a.spec.ts');
    expect(c.resolve).toHaveBeenCalledWith('@stencil/core/testing', '/src/a.spec.ts', {
      skipSelf: true,
    });
  });

  it('leaves subpaths alone', async () => {
    const c = ctx();
    expect(await resolveIdOf().call(c, '@stencil/core/runtime', '/src/a.ts')).toBeNull();
    expect(c.resolve).not.toHaveBeenCalled();
  });

  it('is a no-op where the bundler cannot resolve for us', async () => {
    expect(await resolveIdOf().call({}, '@stencil/core', '/src/a.ts')).toBeNull();
  });
});
