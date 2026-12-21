import path from 'path';
import { beforeEach, describe, expect, it } from 'vitest';
import type * as d from '@stencil/core';

import { mockConfig, mockLoadConfigInit } from '../../../testing';
import { ASSETS, COPY, DIST_LAZY, join, LOADER_BUNDLE, COLLECTION, TYPES } from '../../../utils';
import { validateConfig } from '../validate-config';

describe('validateLoaderBundleOutputTarget', () => {
  // use Node's resolve() here to simulate a user using either Win/Posix separators (depending on the platform these
  // tests are run on)
  const rootDir = path.resolve('/');

  let userConfig: d.Config;
  beforeEach(() => {
    userConfig = mockConfig({ fsNamespace: 'testing' });
  });

  it('should set loader-bundle values (dev mode - browser bundle only)', () => {
    const outputTarget: d.OutputTargetLoaderBundle = {
      type: LOADER_BUNDLE,
      dir: 'my-dist',
      buildDir: 'my-build',
      empty: false,
      cjs: true,
    };
    userConfig.outputTargets = [outputTarget];
    const { config } = validateConfig(userConfig, mockLoadConfigInit());
    // In dev mode, only browser bundle is generated (no distribution bundles)
    expect(config.outputTargets).toEqual([
      {
        type: ASSETS,
        dir: join(rootDir, 'dist', 'assets'),
        skipInDev: false,
      },
      {
        buildDir: join(rootDir, 'my-dist', 'my-build'),
        cjs: true,
        copy: [],
        dir: join(rootDir, 'my-dist'),
        empty: false,
        externalRuntime: false,
        loaderPath: 'loader',
        type: LOADER_BUNDLE,
        skipInDev: true,
        hashFileNames: false,
        hashedFileNameLength: 8,
      },
      {
        type: DIST_LAZY,
        esmDir: join(rootDir, 'my-dist', 'my-build', 'testing'),
        isBrowserBuild: true,
        empty: false,
        hashFileNames: false,
        hashedFileNameLength: 8,
      },
      {
        type: COPY,
        dir: join(rootDir, 'my-dist', 'my-build', 'testing'),
        copy: [],
      },
    ]);
  });

  it('should generate distribution bundles in production mode', () => {
    const prodConfig = mockConfig({ devMode: false, fsNamespace: 'testing' });
    const outputTarget: d.OutputTargetLoaderBundle = {
      type: LOADER_BUNDLE,
      dir: 'my-dist',
      buildDir: 'my-build',
      empty: false,
      cjs: true,
    };
    prodConfig.outputTargets = [outputTarget];
    const { config } = validateConfig(prodConfig, mockLoadConfigInit());

    // In production mode, distribution bundles ARE generated
    const distLazyOutputs = config.outputTargets.filter((o) => o.type === DIST_LAZY);
    expect(distLazyOutputs).toHaveLength(2); // browser bundle + distribution bundle

    const distributionBundle = distLazyOutputs.find(
      (o) => (o as d.OutputTargetDistLazy).esmIndexFile,
    ) as d.OutputTargetDistLazy;
    expect(distributionBundle).toBeDefined();
    expect(distributionBundle.esmDir).toBe(join(rootDir, 'my-dist', 'esm'));
    expect(distributionBundle.cjsDir).toBe(join(rootDir, 'my-dist', 'cjs'));
  });

  describe('loaderDir', () => {
    const getLoaderDir = (
      loaderBundle: d.OutputTargetLoaderBundle,
      generateExportMaps: boolean,
    ) => {
      const prodConfig = mockConfig({ devMode: false, fsNamespace: 'testing' });
      prodConfig.outputTargets = [loaderBundle];
      prodConfig.generateExportMaps = generateExportMaps;
      const { config } = validateConfig(prodConfig, mockLoadConfigInit());
      const distribution = config.outputTargets.find(
        (o) => o.type === DIST_LAZY && (o as d.OutputTargetDistLazy).esmIndexFile,
      ) as d.OutputTargetDistLazy;
      return distribution.loaderDir;
    };

    it('writes the default loader dir without export maps', () => {
      expect(getLoaderDir({ type: LOADER_BUNDLE, dir: 'my-dist' }, false)).toBe(
        join(rootDir, 'my-dist', 'loader'),
      );
    });

    it('skips the loader dir with export maps', () => {
      expect(getLoaderDir({ type: LOADER_BUNDLE, dir: 'my-dist' }, true)).toBeUndefined();
    });

    it('writes an explicit loaderPath with export maps', () => {
      expect(
        getLoaderDir({ type: LOADER_BUNDLE, dir: 'my-dist', loaderPath: 'my-loader' }, true),
      ).toBe(join(rootDir, 'my-dist', 'my-loader'));
    });
  });

  it('should set defaults when outputTargets loader-bundle is empty', () => {
    userConfig.outputTargets = [{ type: LOADER_BUNDLE }];
    const { config } = validateConfig(userConfig, mockLoadConfigInit());
    const outputTarget = config.outputTargets.find(
      (o) => o.type === LOADER_BUNDLE,
    ) as d.OutputTargetLoaderBundle;
    expect(outputTarget).toBeDefined();
    expect(outputTarget.dir).toBe(join(rootDir, 'dist', 'loader-bundle'));
    expect(outputTarget.buildDir).toBe(join(rootDir, 'dist', 'loader-bundle'));
    expect(outputTarget.empty).toBe(true);
  });

  it('should default to loader-bundle even when outputTargets is an empty array', () => {
    userConfig.outputTargets = [];
    const { config } = validateConfig(userConfig, mockLoadConfigInit());
    expect(config.outputTargets.some((o) => o.type === LOADER_BUNDLE)).toBe(true);
  });

  it('defaults cjs to false when not specified', () => {
    const outputTarget: d.OutputTargetLoaderBundle = {
      type: LOADER_BUNDLE,
      dir: 'my-dist',
    };
    userConfig.outputTargets = [outputTarget];
    const { config } = validateConfig(userConfig, mockLoadConfigInit());
    const validated = config.outputTargets.find(
      (o) => o.type === LOADER_BUNDLE,
    ) as d.OutputTargetLoaderBundle;
    expect(validated.cjs).toBe(false);
  });

  it('defaults skipInDev to true (distribution bundles skip in dev, browser bundle always builds)', () => {
    const outputTarget: d.OutputTargetLoaderBundle = {
      type: LOADER_BUNDLE,
    };
    userConfig.outputTargets = [outputTarget];
    const { config } = validateConfig(userConfig, mockLoadConfigInit());
    const validated = config.outputTargets.find(
      (o) => o.type === LOADER_BUNDLE,
    ) as d.OutputTargetLoaderBundle;
    expect(validated.skipInDev).toBe(true);
  });

  describe('hashFileNames / hashedFileNameLength', () => {
    it('defaults hashFileNames to false in dev mode', () => {
      userConfig.outputTargets = [{ type: LOADER_BUNDLE }];
      const { config } = validateConfig(userConfig, mockLoadConfigInit());
      const validated = config.outputTargets.find(
        (o) => o.type === LOADER_BUNDLE,
      ) as d.OutputTargetLoaderBundle;
      expect(validated.hashFileNames).toBe(false);
    });

    it('defaults hashFileNames to true in prod mode', () => {
      const prodConfig = mockConfig({ devMode: false });
      prodConfig.outputTargets = [{ type: LOADER_BUNDLE }];
      const { config } = validateConfig(prodConfig, mockLoadConfigInit());
      const validated = config.outputTargets.find(
        (o) => o.type === LOADER_BUNDLE,
      ) as d.OutputTargetLoaderBundle;
      expect(validated.hashFileNames).toBe(true);
    });

    it('respects explicit hashFileNames override', () => {
      userConfig.outputTargets = [{ type: LOADER_BUNDLE, hashFileNames: true }];
      const { config } = validateConfig(userConfig, mockLoadConfigInit());
      const validated = config.outputTargets.find(
        (o) => o.type === LOADER_BUNDLE,
      ) as d.OutputTargetLoaderBundle;
      expect(validated.hashFileNames).toBe(true);
    });

    it('defaults hashedFileNameLength to 8', () => {
      userConfig.outputTargets = [{ type: LOADER_BUNDLE }];
      const { config } = validateConfig(userConfig, mockLoadConfigInit());
      const validated = config.outputTargets.find(
        (o) => o.type === LOADER_BUNDLE,
      ) as d.OutputTargetLoaderBundle;
      expect(validated.hashedFileNameLength).toBe(8);
    });

    it('errors when hashedFileNameLength too small', () => {
      userConfig.outputTargets = [{ type: LOADER_BUNDLE, hashedFileNameLength: 3 }];
      const { diagnostics } = validateConfig(userConfig, mockLoadConfigInit());
      expect(diagnostics).toHaveLength(1);
    });

    it('errors when hashedFileNameLength too large', () => {
      userConfig.outputTargets = [{ type: LOADER_BUNDLE, hashedFileNameLength: 33 }];
      const { diagnostics } = validateConfig(userConfig, mockLoadConfigInit());
      expect(diagnostics).toHaveLength(1);
    });

    it('threads hashFileNames through to the browser dist-lazy target', () => {
      userConfig.outputTargets = [{ type: LOADER_BUNDLE, hashFileNames: true }];
      const { config } = validateConfig(userConfig, mockLoadConfigInit());
      const distLazy = config.outputTargets.find(
        (o) => o.type === DIST_LAZY && (o as d.OutputTargetDistLazy).isBrowserBuild,
      ) as d.OutputTargetDistLazy;
      expect(distLazy.hashFileNames).toBe(true);
      expect(distLazy.hashedFileNameLength).toBe(8);
    });
  });

  describe('externalRuntime', () => {
    it('defaults externalRuntime to false', () => {
      userConfig.outputTargets = [{ type: LOADER_BUNDLE }];
      const { config } = validateConfig(userConfig, mockLoadConfigInit());
      const validated = config.outputTargets.find(
        (o) => o.type === LOADER_BUNDLE,
      ) as d.OutputTargetLoaderBundle;
      expect(validated.externalRuntime).toBe(false);
    });

    it('respects explicit externalRuntime: true', () => {
      userConfig.outputTargets = [{ type: LOADER_BUNDLE, externalRuntime: true }];
      const { config } = validateConfig(userConfig, mockLoadConfigInit());
      const validated = config.outputTargets.find(
        (o) => o.type === LOADER_BUNDLE,
      ) as d.OutputTargetLoaderBundle;
      expect(validated.externalRuntime).toBe(true);
    });

    it('forwards externalRuntime to the bundler dist-lazy target only (not browser)', () => {
      const prodConfig = mockConfig({ devMode: false, fsNamespace: 'testing' });
      prodConfig.outputTargets = [{ type: LOADER_BUNDLE, externalRuntime: true }];
      const { config } = validateConfig(prodConfig, mockLoadConfigInit());
      const distLazyTargets = config.outputTargets.filter(
        (o) => o.type === DIST_LAZY,
      ) as d.OutputTargetDistLazy[];

      const browserTarget = distLazyTargets.find((o) => o.isBrowserBuild);
      const bundlerTarget = distLazyTargets.find((o) => !o.isBrowserBuild);

      expect(browserTarget?.externalRuntime).toBeUndefined();
      expect(bundlerTarget?.externalRuntime).toBe(true);
    });
  });

  describe('production mode auto-generation', () => {
    let prodConfig: d.Config;

    beforeEach(() => {
      prodConfig = mockConfig({ devMode: false, fsNamespace: 'testing' });
    });

    it('auto-generates types alongside loader-bundle in production mode', () => {
      prodConfig.outputTargets = [{ type: LOADER_BUNDLE }];
      const { config } = validateConfig(prodConfig, mockLoadConfigInit());
      expect(config.outputTargets.some((o) => o.type === TYPES)).toBe(true);
      expect(config.outputTargets.some((o) => o.type === LOADER_BUNDLE)).toBe(true);
    });

    it('auto-generates collection alongside loader-bundle in production mode', () => {
      prodConfig.outputTargets = [{ type: LOADER_BUNDLE }];
      const { config } = validateConfig(prodConfig, mockLoadConfigInit());
      expect(config.outputTargets.some((o) => o.type === COLLECTION)).toBe(true);
    });

    it('does not duplicate types if already explicitly configured', () => {
      prodConfig.outputTargets = [{ type: LOADER_BUNDLE }, { type: TYPES, dir: 'my-types' }];
      const { config } = validateConfig(prodConfig, mockLoadConfigInit());
      expect(config.outputTargets.filter((o) => o.type === TYPES)).toHaveLength(1);
    });

    it('does not auto-generate types or collection in dev mode', () => {
      const devConfig = mockConfig({ devMode: true, fsNamespace: 'testing' });
      devConfig.outputTargets = [{ type: LOADER_BUNDLE }];
      const { config } = validateConfig(devConfig, mockLoadConfigInit());
      expect(config.outputTargets.some((o) => o.type === TYPES)).toBe(false);
      expect(config.outputTargets.some((o) => o.type === COLLECTION)).toBe(false);
    });
  });
});
