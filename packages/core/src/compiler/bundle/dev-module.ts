import { basename, dirname, isAbsolute } from 'path';
import { OutputOptions, rolldown } from 'rolldown';
import type * as d from '@stencil/core';

import { generatePreamble, join, relative } from '../../utils';
import { BuildContext } from '../build/build-ctx';
import { getRolldownOptions } from './bundle-output';
import { DEV_MODULE_CACHE_BUSTER, DEV_MODULE_DIR } from './constants';

export const compilerRequest = async (
  config: d.ValidatedConfig,
  compilerCtx: d.CompilerCtx,
  data: d.CompilerRequest,
) => {
  const results: d.CompilerRequestResponse = {
    path: data.path,
    nodeModuleId: null,
    nodeModuleVersion: null,
    nodeResolvedPath: null,
    cachePath: null,
    cacheHit: false,
    content: '',
    status: 404,
  };

  if (!config.devServer?.experimentalDevModules) {
    results.content = `/* dev modules are disabled */`;
    return results;
  }

  try {
    const parsedUrl = parseDevModuleUrl(config, data.path);
    Object.assign(results, parsedUrl);

    if (parsedUrl.nodeModuleId) {
      if (!parsedUrl.nodeModuleVersion) {
        results.content = `/* invalid module version */`;
        results.status = 400;
        return results;
      }
      if (!parsedUrl.nodeResolvedPath) {
        results.content = `/* invalid resolved path */`;
        results.status = 400;
        return results;
      }

      const useCache = await useDevModuleCache(config, parsedUrl.nodeResolvedPath);

      let cachePath: string = null;
      if (useCache) {
        cachePath = getDevModuleCachePath(config, parsedUrl);

        const cachedContent = await config.sys.readFile(cachePath);
        if (typeof cachedContent === 'string') {
          results.content = cachedContent;
          results.cachePath = cachePath;
          results.cacheHit = true;
          results.status = 200;
          return results;
        }
      }

      await bundleDevModule(config, compilerCtx, parsedUrl, results);

      if (results.status === 200 && useCache) {
        results.cachePath = cachePath;
        writeCachedFile(config, results);
      }
    } else {
      results.content = `/* invalid dev module */`;
      results.status = 400;
      return results;
    }
  } catch (e: unknown) {
    if (e) {
      if (e instanceof Error && e.stack) {
        results.content = `/*\n${e.stack}\n*/`;
      } else {
        results.content = `/*\n${e}\n*/`;
      }
    }
    results.status = 500;
  }

  return results;
};

const bundleDevModule = async (
  config: d.ValidatedConfig,
  compilerCtx: d.CompilerCtx,
  parsedUrl: ParsedDevModuleUrl,
  results: d.CompilerRequestResponse,
) => {
  const buildCtx = new BuildContext(config, compilerCtx);

  try {
    const inputOpts = getRolldownOptions(config, compilerCtx, buildCtx, {
      id: parsedUrl.nodeModuleId,
      platform: 'client',
      inputs: {
        index: parsedUrl.nodeResolvedPath,
      },
    });
    const rolldownBuild = await rolldown(inputOpts);

    const outputOpts: OutputOptions = {
      banner: generatePreamble(config),
      format: 'es',
    };

    if (parsedUrl.nodeModuleId) {
      const commentPath = relative(config.rootDir, parsedUrl.nodeResolvedPath);
      outputOpts.intro = `/**\n * Dev Node Module: ${parsedUrl.nodeModuleId}, v${parsedUrl.nodeModuleVersion}\n * Entry: ${commentPath}\n * DEVELOPMENT PURPOSES ONLY!!\n */`;
      inputOpts.input = parsedUrl.nodeResolvedPath;
    }

    const r = await rolldownBuild.generate(outputOpts);

    if (buildCtx.hasError) {
      results.status = 500;
      results.content = `console.error(${JSON.stringify(buildCtx.diagnostics)})`;
    } else if (r && r.output && r.output.length > 0) {
      results.content = r.output[0].code;
      results.status = 200;
    }
  } catch (e) {
    results.status = 500;
    const errorMsg = e instanceof Error ? e.stack : e + '';
    results.content = `console.error(${JSON.stringify(errorMsg)})`;
  }
};

const useDevModuleCache = async (config: d.ValidatedConfig, p: string) => {
  if (config.enableCache) {
    for (let i = 0; i < 10; i++) {
      const n = basename(p);
      if (n === 'node_modules') {
        return true;
      }
      const isSymbolicLink = await config.sys.isSymbolicLink(p);
      if (isSymbolicLink) {
        return false;
      }
      p = dirname(p);
    }
  }
  return false;
};

const writeCachedFile = async (config: d.ValidatedConfig, results: d.CompilerRequestResponse) => {
  try {
    await config.sys.createDir(config.cacheDir);
    config.sys.writeFile(results.cachePath, results.content);
  } catch (e) {
    console.error(e);
  }
};

export const parseDevModuleUrl = (config: d.ValidatedConfig, u: string) => {
  const parsedUrl: ParsedDevModuleUrl = {
    nodeModuleId: null,
    nodeModuleVersion: null,
    nodeResolvedPath: null,
  };

  if (u && u.includes(DEV_MODULE_DIR) && u.endsWith('.js')) {
    const url = new URL(u, 'https://stenciljs.com');
    let reqPath = basename(url.pathname);
    reqPath = reqPath.substring(0, reqPath.length - 3);

    const splt = reqPath.split('@');
    if (splt.length === 2) {
      parsedUrl.nodeModuleId = decodeURIComponent(splt[0]);
      parsedUrl.nodeModuleVersion = decodeURIComponent(splt[1]);

      const p = url.searchParams.get('p');
      if (p) {
        const resolvedPath = join(config.rootDir, decodeURIComponent(p));
        if (isProjectNodeModuleFile(config.rootDir, resolvedPath)) {
          parsedUrl.nodeResolvedPath = resolvedPath;
        }
      }
    }
  }

  return parsedUrl;
};

/**
 * Dev modules are only bundled from JS files in a `node_modules` folder under the project root.
 *
 * @param rootDir the project root
 * @param filePath the resolved path to check
 * @returns whether the path can be bundled as a dev module
 */
export const isProjectNodeModuleFile = (rootDir: string, filePath: string) => {
  const relPath = relative(rootDir, filePath);
  // the bundler drops anything after `?` or `#` when it loads a file
  if (isAbsolute(relPath) || /[?#\0]/.test(relPath) || !/\.m?js$/.test(relPath)) {
    return false;
  }
  const dirs = relPath.split('/').slice(0, -1);
  return dirs[0] !== '..' && dirs.includes('node_modules');
};

export const getDevModuleCachePath = (config: d.ValidatedConfig, parsedUrl: ParsedDevModuleUrl) => {
  // encoded so a scoped id like `@scope/pkg` stays one file name
  const id = encodeURIComponent(parsedUrl.nodeModuleId);
  const version = encodeURIComponent(parsedUrl.nodeModuleVersion);
  return join(config.cacheDir, `dev_module_${id}_${version}_${DEV_MODULE_CACHE_BUSTER}.log`);
};

export interface ParsedDevModuleUrl {
  nodeModuleId: string;
  nodeModuleVersion: string;
  nodeResolvedPath: string;
}
