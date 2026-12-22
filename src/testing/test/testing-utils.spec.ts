import type * as d from '@stencil/core/internal';
import { mockLoadConfigInit } from '@stencil/core/testing';
import path from 'path';

import { validateConfig } from '../../compiler/config/validate-config';
import { createInMemoryFs, InMemoryFileSystem } from '../../compiler/sys/in-memory-fs';
import { createTestingSystem } from '../testing-sys';
import { expectFilesDoNotExist, expectFilesExist, getAppScriptUrl, getAppStyleUrl } from '../testing-utils';

describe('testing-utils', () => {
  const MOCK_FILE_PATH = path.join('mock', 'file', 'path', 'to', 'file.ts');
  const MOCK_FILE_CONTENTS = "console.log('hello world!');";

  describe('expectFilesExist', () => {
    let fs: InMemoryFileSystem;

    beforeEach(() => {
      const sys = createTestingSystem();
      fs = createInMemoryFs(sys);
    });

    it('does not throw when no file paths are provided', async () => {
      await fs.writeFile(MOCK_FILE_PATH, MOCK_FILE_CONTENTS);

      expect(() => expectFilesExist(fs, [])).not.toThrow();
    });

    it('does not throw when a provided file path is found', async () => {
      await fs.writeFile(MOCK_FILE_PATH, MOCK_FILE_CONTENTS);

      expect(() => expectFilesExist(fs, [MOCK_FILE_PATH])).not.toThrow();
    });

    it('does not throw when the provided file paths are found', async () => {
      await fs.writeFile(MOCK_FILE_PATH, MOCK_FILE_CONTENTS);

      const anotherFilePath = path.join('another', 'mock', 'file', 'path', 'to', 'some-file.ts');
      await fs.writeFile(anotherFilePath, "console.log('hello world, again!');");

      expect(() => expectFilesExist(fs, [MOCK_FILE_PATH, anotherFilePath])).not.toThrow();
    });

    it('throws an error when an expected file cannot be found', () => {
      const expectedErrorMessage = `The following files were expected, but could not be found:
-${MOCK_FILE_PATH}`;

      expect(() => expectFilesExist(fs, [MOCK_FILE_PATH])).toThrow(expectedErrorMessage);
    });

    it('throws an error when multiple files cannot be found', () => {
      const anotherFilePath = path.join('another', 'mock', 'file', 'path', 'to', 'some-file.ts');

      const expectedErrorMessage = `The following files were expected, but could not be found:
-${MOCK_FILE_PATH}
-${anotherFilePath}`;

      expect(() => expectFilesExist(fs, [MOCK_FILE_PATH, anotherFilePath])).toThrow(expectedErrorMessage);
    });
  });

  describe('expectFilesDoNotExist', () => {
    let fs: InMemoryFileSystem;

    beforeEach(() => {
      const sys = createTestingSystem();
      fs = createInMemoryFs(sys);
    });

    it('does not throw when no file paths are provided', async () => {
      await fs.writeFile(MOCK_FILE_PATH, MOCK_FILE_CONTENTS);

      expect(() => expectFilesDoNotExist(fs, [])).not.toThrow();
    });

    it('does not throw when a provided file path is not found on the file system', () => {
      expect(() => expectFilesDoNotExist(fs, [MOCK_FILE_PATH])).not.toThrow();
    });

    it('does not throw when the provided file paths are not found on the file system', () => {
      expect(() => expectFilesDoNotExist(fs, [MOCK_FILE_PATH, 'mock/file/path/to/nowhere.ts'])).not.toThrow();
    });

    it('throws an error when a file is found on the file system', async () => {
      await fs.writeFile(MOCK_FILE_PATH, MOCK_FILE_CONTENTS);

      const expectedErrorMessage = `The following files were expected to not exist, but do:
-${MOCK_FILE_PATH}`;

      expect(() => expectFilesDoNotExist(fs, [MOCK_FILE_PATH])).toThrow(expectedErrorMessage);
    });

    it('throws an error when multiple files are found on the file system', async () => {
      await fs.writeFile(MOCK_FILE_PATH, MOCK_FILE_CONTENTS);
      const anotherFilePath = path.join('another', 'mock', 'file', 'path', 'to', 'some-file.ts');
      await fs.writeFile(anotherFilePath, MOCK_FILE_CONTENTS);

      const expectedErrorMessage = `The following files were expected to not exist, but do:
-${MOCK_FILE_PATH}
-${anotherFilePath}`;

      expect(() => expectFilesDoNotExist(fs, [MOCK_FILE_PATH, anotherFilePath])).toThrow(expectedErrorMessage);
    });

    it('throws an error only for file paths provided as an argument', async () => {
      await fs.writeFile(MOCK_FILE_PATH, MOCK_FILE_CONTENTS);

      // write this file to the filesystem, but don't check for it
      const anotherFilePath = path.join('another', 'mock', 'file', 'path', 'to', 'some-file.ts');
      await fs.writeFile(anotherFilePath, MOCK_FILE_CONTENTS);

      const expectedErrorMessage = `The following files were expected to not exist, but do:
-${MOCK_FILE_PATH}`;

      expect(() => expectFilesDoNotExist(fs, [MOCK_FILE_PATH])).toThrow(expectedErrorMessage);
    });
  });

  describe('app urls', () => {
    const getValidatedConfig = (userConfig: d.Config) =>
      validateConfig(
        { rootDir: path.resolve('/project'), namespace: 'my-app', globalStyle: 'src/global/app.css', ...userConfig },
        mockLoadConfigInit(),
      ).config;

    it('points at the www build directory', () => {
      const config = getValidatedConfig({ outputTargets: [{ type: 'www' }] });

      expect(getAppScriptUrl(config, 'http://localhost:3333/')).toBe('http://localhost:3333/build/my-app.esm.js');
      expect(getAppStyleUrl(config, 'http://localhost:3333/')).toBe('http://localhost:3333/build/my-app.css');
    });

    it('does not repeat the baseUrl of the www output target', () => {
      const config = getValidatedConfig({ outputTargets: [{ type: 'www', baseUrl: '/docs' }] });

      // the browser url of the dev server already ends with the base path
      expect(config.devServer.basePath).toBe('/docs/');
      expect(getAppScriptUrl(config, 'http://localhost:3333/docs/')).toBe(
        'http://localhost:3333/docs/build/my-app.esm.js',
      );
      expect(getAppStyleUrl(config, 'http://localhost:3333/docs/')).toBe('http://localhost:3333/docs/build/my-app.css');
    });

    it('is relative to a custom dev server root', () => {
      const config = getValidatedConfig({
        devServer: { root: 'www', basePath: '/' },
        outputTargets: [{ type: 'www', baseUrl: '/docs' }],
      });

      expect(getAppScriptUrl(config, 'http://localhost:3333/')).toBe('http://localhost:3333/docs/build/my-app.esm.js');
    });

    it('points at the dist esm directory when there is no www output target', () => {
      const config = getValidatedConfig({ outputTargets: [{ type: 'dist' }] });

      expect(getAppScriptUrl(config, 'http://localhost:3333/')).toBe('http://localhost:3333/dist/my-app/my-app.esm.js');
    });

    it('is relative to a custom dev server root when there is no www output target', () => {
      const config = getValidatedConfig({ devServer: { root: 'dist' }, outputTargets: [{ type: 'dist' }] });

      expect(getAppScriptUrl(config, 'http://localhost:3333/')).toBe('http://localhost:3333/my-app/my-app.esm.js');
    });
  });
});
