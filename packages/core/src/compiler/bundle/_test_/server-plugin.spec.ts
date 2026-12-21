import { describe, expect, it } from 'vitest';

import { serverPlugin } from '../server-plugin';

const resolve = (plugin: ReturnType<typeof serverPlugin>, id: string, importer?: string) => {
  const { filter, handler } = plugin.resolveId as {
    filter: { id: RegExp };
    handler: (id: string, importer?: string) => unknown;
  };
  return filter.id.test(id) ? handler(id, importer) : null;
};

describe('serverPlugin', () => {
  it('leaves the given externals as imports in an SSR bundle', () => {
    const plugin = serverPlugin('ssr', ['fs']);

    expect(resolve(plugin, 'fs', '/src/cmp.tsx')).toEqual({ id: 'fs', external: true });
    expect(resolve(plugin, 'path', '/src/cmp.tsx')).toBeNull();
  });

  it('leaves nothing external when externals are disabled', () => {
    const plugin = serverPlugin('ssr', false);

    expect(resolve(plugin, 'fs', '/src/cmp.tsx')).toBeNull();
  });

  it('ignores externals in a client bundle', () => {
    const plugin = serverPlugin('client', ['fs']);

    expect(resolve(plugin, 'fs', '/src/cmp.tsx')).toBeNull();
  });
});
