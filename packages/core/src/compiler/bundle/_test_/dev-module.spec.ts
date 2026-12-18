import { dirname, resolve } from 'path';
import { describe, expect, it, beforeEach } from 'vitest';
import type * as d from '@stencil/core';

import { mockValidatedConfig } from '../../../testing';
import { mockCompilerCtx } from '../../../testing/compiler';
import { join, normalizePath } from '../../../utils';
import {
  compilerRequest,
  getDevModuleCachePath,
  isProjectNodeModuleFile,
  parseDevModuleUrl,
} from '../dev-module';

describe('dev module', () => {
  const rootDir = normalizePath(resolve('/project'));
  const cacheDir = join(rootDir, '.stencil');
  let config: d.ValidatedConfig;

  beforeEach(() => {
    config = mockValidatedConfig({ rootDir, cacheDir });
  });

  describe('compilerRequest', () => {
    it('returns 404 when experimentalDevModules is off', async () => {
      config.devServer = { experimentalDevModules: false };
      const results = await compilerRequest(config, mockCompilerCtx(config), {
        path: '/~dev-module/pkg@1.0.0.js?p=node_modules%2Fpkg%2Findex.js',
      });
      expect(results.status).toBe(404);
      expect(results.nodeResolvedPath).toBeNull();
    });
  });

  describe('parseDevModuleUrl', () => {
    it('resolves a node_modules path inside the project', () => {
      const parsed = parseDevModuleUrl(
        config,
        '/~dev-module/pkg@1.0.0.js?p=node_modules%2Fpkg%2Findex.js',
      );
      expect(parsed).toEqual({
        nodeModuleId: 'pkg',
        nodeModuleVersion: '1.0.0',
        nodeResolvedPath: join(rootDir, 'node_modules', 'pkg', 'index.js'),
      });
    });

    it('resolves a scoped package entry', () => {
      const parsed = parseDevModuleUrl(
        config,
        '/~dev-module/%40scope%2Fpkg@2.1.0.js?p=node_modules%2F%40scope%2Fpkg%2Fdist%2Findex.js',
      );
      expect(parsed.nodeModuleId).toBe('@scope/pkg');
      expect(parsed.nodeResolvedPath).toBe(
        join(rootDir, 'node_modules', '@scope', 'pkg', 'dist', 'index.js'),
      );
    });

    it.each([
      ['a file in a sibling directory', '..%2Fother%2Fnode_modules%2Fpkg%2Findex.js'],
      ['a src file reached through node_modules', 'node_modules%2F..%2Fsrc%2Findex.js'],
      ['a src file', 'src%2Findex.js'],
    ])('does not resolve %s', (_, p) => {
      const parsed = parseDevModuleUrl(config, `/~dev-module/pkg@1.0.0.js?p=${p}`);
      expect(parsed.nodeModuleId).toBe('pkg');
      expect(parsed.nodeResolvedPath).toBeNull();
    });
  });

  describe('isProjectNodeModuleFile', () => {
    it.each([
      ['a .js file', 'node_modules/pkg/index.js'],
      ['a .mjs file', 'node_modules/@scope/pkg/dist/index.mjs'],
      ['a nested node_modules file', 'node_modules/a/node_modules/b/index.js'],
    ])('accepts %s', (_, relPath) => {
      expect(isProjectNodeModuleFile(rootDir, join(rootDir, relPath))).toBe(true);
    });

    it.each([
      ['a non-module file', 'node_modules/pkg/data.json'],
      ['a file named node_modules.js', 'src/node_modules.js'],
      ['a file outside the project', '../other/node_modules/pkg/index.js'],
      ['a path with a query string', 'src/index?/node_modules/pkg/index.js'],
      ['a path with a hash', 'src/index#/node_modules/pkg/index.js'],
    ])('rejects %s', (_, relPath) => {
      expect(isProjectNodeModuleFile(rootDir, join(rootDir, relPath))).toBe(false);
    });
  });

  describe('getDevModuleCachePath', () => {
    it('keeps the cache file directly in the cache dir', () => {
      const cachePath = getDevModuleCachePath(config, {
        nodeModuleId: '@scope/pkg',
        nodeModuleVersion: '1.0.0/next',
        nodeResolvedPath: join(rootDir, 'node_modules', '@scope', 'pkg', 'index.js'),
      });
      expect(dirname(cachePath)).toBe(cacheDir);
    });
  });
});
