import { describe, expect, it, vi } from 'vitest';
import type * as d from '@stencil/core';

import { mockValidatedConfig } from '../../../testing';
import { mockBuildCtx, mockCompilerCtx } from '../../../testing/compiler';
import { runPluginTransformsEsmImports } from '../plugin';

describe('runPluginTransformsEsmImports', () => {
  const createContext = (plugins: d.Plugin[]) => {
    const config = mockValidatedConfig({ plugins });
    const compilerCtx = mockCompilerCtx(config);
    const buildCtx = mockBuildCtx(config, compilerCtx);
    return { config, compilerCtx, buildCtx };
  };

  it('deduplicates repeated and concurrent transforms for the same id and source within one build', async () => {
    const transform = vi.fn(async (sourceText: string, fileName: string) => ({
      id: fileName.replace(/\.scss$/, '.css'),
      code: `/* compiled */ ${sourceText}`,
      dependencies: ['/src/_tokens.scss'],
    }));
    const { config, compilerCtx, buildCtx } = createContext([
      { name: 'mock-sass', pluginType: 'css', transform },
    ]);

    const [first, second] = await Promise.all([
      runPluginTransformsEsmImports(
        config,
        compilerCtx,
        buildCtx,
        ':host { color: red; }',
        '/src/icon.scss',
      ),
      runPluginTransformsEsmImports(
        config,
        compilerCtx,
        buildCtx,
        ':host { color: red; }',
        '/src/icon.scss',
      ),
    ]);
    const third = await runPluginTransformsEsmImports(
      config,
      compilerCtx,
      buildCtx,
      ':host { color: red; }',
      '/src/icon.scss',
    );

    expect(transform).toHaveBeenCalledTimes(1);
    expect(first.code).toBe('/* compiled */ :host { color: red; }');
    expect(second).toEqual(first);
    expect(third).toEqual(first);

    // Mutating one caller's result must not corrupt subsequent callers.
    first.dependencies.push('/mutated.scss');
    expect(second.dependencies).toEqual(['/src/_tokens.scss']);
  });

  it('re-runs transforms for a new buildCtx (e.g. watch rebuilds)', async () => {
    let count = 0;
    const transform = vi.fn((sourceText: string, fileName: string) => ({
      id: fileName.replace(/\.scss$/, '.css'),
      code: `/* run ${++count} */ ${sourceText}`,
    }));
    const {
      config,
      compilerCtx,
      buildCtx: firstBuild,
    } = createContext([{ name: 'mock-sass', pluginType: 'css', transform }]);
    const secondBuild = mockBuildCtx(config, compilerCtx);

    const r1 = await runPluginTransformsEsmImports(
      config,
      compilerCtx,
      firstBuild,
      ':host {}',
      '/src/cmp.scss',
    );
    const r2 = await runPluginTransformsEsmImports(
      config,
      compilerCtx,
      secondBuild,
      ':host {}',
      '/src/cmp.scss',
    );

    expect(transform).toHaveBeenCalledTimes(2);
    expect(r1.code).toBe('/* run 1 */ :host {}');
    expect(r2.code).toBe('/* run 2 */ :host {}');
  });

  it('does not share cached results when source text or id differs', async () => {
    const transform = vi.fn((sourceText: string, fileName: string) => ({
      id: fileName.replace(/\.scss$/, '.css'),
      code: `${fileName}:${sourceText}`,
    }));
    const { config, compilerCtx, buildCtx } = createContext([
      { name: 'mock-sass', pluginType: 'css', transform },
    ]);

    await runPluginTransformsEsmImports(config, compilerCtx, buildCtx, 'a', '/src/a.scss');
    await runPluginTransformsEsmImports(config, compilerCtx, buildCtx, 'b', '/src/a.scss');
    await runPluginTransformsEsmImports(config, compilerCtx, buildCtx, 'a', '/src/b.scss');

    expect(transform).toHaveBeenCalledTimes(3);
  });

  it('does not cache transforms that emit diagnostics', async () => {
    let attempt = 0;
    const transform = vi.fn((sourceText: string, fileName: string, ctx: d.PluginCtx) => {
      attempt++;
      if (attempt === 1) {
        ctx.diagnostics.push({
          level: 'error',
          type: 'build',
          messageText: 'sass error',
          lines: [],
        });
      }
      return { id: fileName.replace(/\.scss$/, '.css'), code: `attempt-${attempt}:${sourceText}` };
    });
    const { config, compilerCtx, buildCtx } = createContext([
      { name: 'mock-sass', pluginType: 'css', transform },
    ]);

    const first = await runPluginTransformsEsmImports(
      config,
      compilerCtx,
      buildCtx,
      ':host {}',
      '/src/bad.scss',
    );
    const second = await runPluginTransformsEsmImports(
      config,
      compilerCtx,
      buildCtx,
      ':host {}',
      '/src/bad.scss',
    );

    expect(transform).toHaveBeenCalledTimes(2);
    expect(first.diagnostics).toHaveLength(1);
    expect(second.diagnostics).toHaveLength(0);
    expect(second.code).toBe('attempt-2::host {}');
  });
});
