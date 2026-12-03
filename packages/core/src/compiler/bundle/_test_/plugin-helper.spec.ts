import { describe, expect, it } from 'vitest';

import { mockValidatedConfig } from '../../../testing';
import { mockBuildCtx } from '../../../testing/compiler';
import { pluginHelper } from '../plugin-helper';

function getResolveIdHandler(
  config: ReturnType<typeof mockValidatedConfig>,
  buildCtx: ReturnType<typeof mockBuildCtx>,
) {
  const plugin = pluginHelper(config, buildCtx, 'client');
  const resolveId = plugin.resolveId as { handler: (importee: string, importer?: string) => null };
  return resolveId.handler;
}

describe('pluginHelper', () => {
  it('errors on an unaliased Node built-in import', () => {
    const config = mockValidatedConfig();
    const buildCtx = mockBuildCtx(config);
    const handler = getResolveIdHandler(config, buildCtx);

    handler('fs', '/src/index.ts');

    expect(buildCtx.diagnostics).toHaveLength(1);
    expect(buildCtx.diagnostics[0].messageText).toContain('@rolldown/plugin-node-polyfills');
  });

  it('errors on a node:-prefixed built-in import', () => {
    const config = mockValidatedConfig();
    const buildCtx = mockBuildCtx(config);
    const handler = getResolveIdHandler(config, buildCtx);

    handler('node:fs', '/src/index.ts');

    expect(buildCtx.diagnostics).toHaveLength(1);
    expect(buildCtx.diagnostics[0].messageText).toContain('"node:fs"');
  });

  it("ignores rolldown's own runtime importing node:module", () => {
    const config = mockValidatedConfig();
    const buildCtx = mockBuildCtx(config);
    const handler = getResolveIdHandler(config, buildCtx);

    handler('node:module', '\0rolldown/runtime.js');

    expect(buildCtx.diagnostics).toHaveLength(0);
  });

  it('only matches built-ins, with or without node:', () => {
    const filter = (
      pluginHelper(mockValidatedConfig(), mockBuildCtx(), 'ssr').resolveId as {
        filter: { id: RegExp };
      }
    ).filter.id;

    expect(filter.test('fs')).toBe(true);
    expect(filter.test('node:fs')).toBe(true);
    expect(filter.test('fs-extra')).toBe(false);
    expect(filter.test('node:sqlite')).toBe(false);
  });

  it('does not error when nodeResolve.alias substitutes the built-in', () => {
    const config = mockValidatedConfig({ nodeResolve: { alias: { fs: 'browserify-fs' } } });
    const buildCtx = mockBuildCtx(config);
    const handler = getResolveIdHandler(config, buildCtx);

    handler('fs', '/src/index.ts');

    expect(buildCtx.diagnostics).toHaveLength(0);
  });

  it('does not error when nodeResolve.alias uses an exact-match ($) key', () => {
    const config = mockValidatedConfig({ nodeResolve: { alias: { fs$: 'browserify-fs' } } });
    const buildCtx = mockBuildCtx(config);
    const handler = getResolveIdHandler(config, buildCtx);

    handler('fs', '/src/index.ts');

    expect(buildCtx.diagnostics).toHaveLength(0);
  });

  it('still errors when the alias explicitly disables substitution (false)', () => {
    const config = mockValidatedConfig({ nodeResolve: { alias: { fs: false } } });
    const buildCtx = mockBuildCtx(config);
    const handler = getResolveIdHandler(config, buildCtx);

    handler('fs', '/src/index.ts');

    expect(buildCtx.diagnostics).toHaveLength(1);
  });
});
