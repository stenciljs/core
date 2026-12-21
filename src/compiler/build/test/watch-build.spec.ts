// Mock the TypeScript watch program before any imports, so that rebuilds can be observed
jest.mock('../../transpile/create-watch-program', () => ({
  createTsWatchProgram: jest.fn(),
}));

import { mockCompilerCtx, mockValidatedConfig } from '@stencil/core/testing';

import type * as d from '../../../declarations';
import { createTsWatchProgram } from '../../transpile/create-watch-program';
import { createWatchBuild } from '../watch-build';

describe('watch build', () => {
  const componentPath = '/src/components/my-cmp/my-cmp.tsx';
  const readmePath = '/src/components/my-cmp/readme.md';
  const usagePath = '/src/components/my-cmp/usage/basic.md';
  const rootReadmePath = '/README.md';

  let rebuild: jest.Mock;
  let watcher: d.CompilerWatcher | undefined;

  /**
   * Create a Stencil project containing a component with a readme and a usage file, and start watching it.
   *
   * @param buildDocs whether docs are being generated (i.e. `stencil build --watch --docs`)
   * @returns the config and compiler context of the watched project
   */
  const startWatchBuild = async (buildDocs: boolean) => {
    const config = mockValidatedConfig({ buildDocs, rootDir: '/', srcDir: '/src', watchIgnoredRegex: [] });
    config.sys.createDirSync('/src/components/my-cmp/usage', { recursive: true });
    config.sys.writeFileSync(componentPath, `export class MyCmp {}`);
    config.sys.writeFileSync(readmePath, `# my-cmp\n`);
    config.sys.writeFileSync(usagePath, `<my-cmp></my-cmp>\n`);
    config.sys.writeFileSync(rootReadmePath, `# my-project\n`);
    const compilerCtx = mockCompilerCtx(config);

    watcher = await createWatchBuild(config, compilerCtx);
    // `start()` only resolves once the watcher is closed, so don't wait for it
    watcher.start();
    await new Promise((resolve) => setTimeout(resolve));
    expect(createTsWatchProgram).toHaveBeenCalledTimes(1);

    return { config, compilerCtx };
  };

  beforeEach(() => {
    rebuild = jest.fn();
    (createTsWatchProgram as jest.Mock).mockResolvedValue({
      program: { close: jest.fn() },
      rebuild,
    });
  });

  afterEach(async () => {
    await watcher?.close();
    watcher = undefined;
    jest.clearAllMocks();
  });

  it('rebuilds when a component file changes', async () => {
    const { config } = await startWatchBuild(false);

    config.sys.writeFileSync(componentPath, `export class MyCmp { foo = 'bar'; }`);

    expect(rebuild).toHaveBeenCalledTimes(1);
  });

  describe('docs are being generated', () => {
    it.each([readmePath, usagePath])('rebuilds when %s changes', async (filePath) => {
      const { config } = await startWatchBuild(true);

      config.sys.writeFileSync(filePath, `Updated docs\n`);

      expect(rebuild).toHaveBeenCalledTimes(1);
    });

    it('does not rebuild when a markdown file outside of srcDir changes', async () => {
      const { config } = await startWatchBuild(true);

      config.sys.writeFileSync(rootReadmePath, `# my-project\n\nUpdated docs\n`);

      expect(rebuild).not.toHaveBeenCalled();
    });

    it('does not rebuild when Stencil writes a component readme, but does when it is edited afterwards', async () => {
      const { config, compilerCtx } = await startWatchBuild(true);

      // the `docs-readme` output target writes the readme through the compiler's in-memory file system
      await compilerCtx.fs.writeFile(readmePath, `# my-cmp\n\n<!-- Auto Generated Below -->\n`);
      await compilerCtx.fs.commit();

      expect(config.sys.readFileSync(readmePath)).toBe(`# my-cmp\n\n<!-- Auto Generated Below -->\n`);
      expect(rebuild).not.toHaveBeenCalled();

      config.sys.writeFileSync(readmePath, `# my-cmp\n\nEdited by hand\n\n<!-- Auto Generated Below -->\n`);

      expect(rebuild).toHaveBeenCalledTimes(1);
    });
  });

  describe('docs are not being generated', () => {
    it.each([readmePath, usagePath])('does not rebuild when %s changes', async (filePath) => {
      const { config } = await startWatchBuild(false);

      config.sys.writeFileSync(filePath, `Updated docs\n`);

      expect(rebuild).not.toHaveBeenCalled();
    });
  });
});
