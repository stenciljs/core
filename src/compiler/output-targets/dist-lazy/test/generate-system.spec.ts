import { mockBuildCtx, mockCompilerCtx, mockComponentMeta, mockValidatedConfig } from '@stencil/core/testing';
import { rollup } from 'rollup';

import { loaderPlugin } from '../../../bundle/loader-plugin';
import { generateSystem } from '../generate-system';

describe('generateSystem', () => {
  const build = async (text: string, { sourceMap = false, shadowDelegatesFocus = false } = {}) => {
    const config = mockValidatedConfig({ devMode: false, hashFileNames: true, hashedFileNameLength: 12, sourceMap });
    const compilerCtx = mockCompilerCtx(config);
    const buildCtx = mockBuildCtx(config, compilerCtx);
    const cmp = mockComponentMeta({ tagName: 'cmp-a', encapsulation: 'shadow', shadowDelegatesFocus });
    buildCtx.entryModules = [{ entryKey: 'cmp-a.entry', cmps: [cmp] }];
    const bundle = await rollup({
      input: { [config.fsNamespace]: config.fsNamespace, 'cmp-a.entry': 'cmp-a.entry' },
      plugins: [
        loaderPlugin({
          [config.fsNamespace]: 'bootstrapLazy([/*!__STENCIL_LAZY_DATA__*/]);',
          'cmp-a.entry': `export const message = '${text}';`,
        }),
      ],
    });
    await generateSystem(config, compilerCtx, buildCtx, bundle, [
      { type: 'dist-lazy', esmDir: '/build', systemDir: '/build', systemLoaderFile: '/build/app.js' },
    ]);
    await bundle.close();
    const { fs } = compilerCtx;
    const loader = await fs.readFile('/build/app.js');
    const fileName = loader.match(/p-[\w-]+\.system\.js/)[0];
    const code = await fs.readFile(`/build/${fileName}`);
    const { bundleId } = buildCtx.systemComponentBundle[0].output;
    expect(code).toContain(bundleId);
    return { fileName, bundleId, code, fs };
  };

  it('changes the bootstrap filename when only a lazy bundle ID changes', async () => {
    const first = await build('first');
    const second = await build('second');
    expect(second.bundleId).not.toBe(first.bundleId);
    expect(second.fileName).not.toBe(first.fileName);
    expect((await build('first')).fileName).toBe(first.fileName);
  });

  it('changes the bootstrap filename when only component metadata changes', async () => {
    const first = await build('first');
    const second = await build('first', { shadowDelegatesFocus: true });
    expect(second.bundleId).toBe(first.bundleId);
    expect(second.code).not.toBe(first.code);
    expect(second.fileName).not.toBe(first.fileName);
  });

  it('writes only the source map for the final bootstrap filename', async () => {
    const { fileName, code, fs } = await build('first', { sourceMap: true });
    const files = await fs.readdir('/build', { inMemoryOnly: true });
    const maps = files.map((file) => file.relPath).filter((name) => name.endsWith('.system.js.map'));
    expect(maps).toEqual([`${fileName}.map`]);
    expect(JSON.parse(await fs.readFile(`/build/${fileName}.map`)).file).toBe(fileName);
    expect(code.match(/sourceMappingURL=.+/g)).toEqual([`sourceMappingURL=${fileName}.map`]);
    expect(fileName).toMatch(/^p-[\w-]{12}\.system\.js$/);
  });
});
