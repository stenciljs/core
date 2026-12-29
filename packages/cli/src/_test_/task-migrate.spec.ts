import { mockCompilerSystem, mockValidatedConfig } from '@stencil/core/testing';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import type * as d from '@stencil/core/compiler';

import { createConfigFlags } from '../config-flags';
import { getRulesForVersionUpgrade } from '../migrations';
import { extrasToCompatRule } from '../migrations/rules/extras-to-compat';
import { detectMigrations, taskMigrate } from '../task-migrate';

// Mock migration rules module
const mockRules = vi.hoisted(() => [
  {
    id: 'test-rule',
    name: 'Test Migration Rule',
    description: 'A test migration rule',
    fromVersion: '4.x',
    toVersion: '5.x',
    detect: vi.fn(),
    transform: vi.fn(),
  },
]);

vi.mock('../migrations', () => ({
  getRulesForVersionUpgrade: vi.fn((from: string, to: string) => {
    if (from === '4' && to === '5') {
      return mockRules;
    }
    return [];
  }),
}));

// Mock TypeScript's getParsedCommandLineOfConfigFile
vi.mock('typescript', async () => {
  const actual = await vi.importActual<typeof import('typescript')>('typescript');
  return {
    ...actual,
    default: {
      ...actual,
      getParsedCommandLineOfConfigFile: vi.fn(() => ({
        fileNames: ['/test/src/components/my-component.tsx'],
        errors: [],
      })),
    },
  };
});

const mockCoreCompiler = {
  version: '5.0.0',
} as any;

interface SetupOptions {
  dryRun?: boolean;
  fileContent?: string | null;
  detectMatches?: Array<{ node: any; message: string; line: number; column: number }>;
}

const setup = async (options: SetupOptions = {}) => {
  const { dryRun = false, fileContent = null, detectMatches = [] } = options;

  const sys = mockCompilerSystem();
  const flags = createConfigFlags({ task: 'migrate', dryRun });
  const config: d.ValidatedConfig = mockValidatedConfig({
    configPath: '/test/stencil.config.ts',
    rootDir: '/test',
    sys,
  });

  // Mock sys methods
  config.sys.exit = vi.fn();
  vi.spyOn(config.sys, 'readFile').mockImplementation(async (path: string) => {
    if (path.endsWith('tsconfig.json')) {
      return '{}';
    }
    return fileContent;
  });
  vi.spyOn(config.sys, 'writeFile').mockResolvedValue({} as any);

  // Mock logger methods
  const infoSpy = vi.spyOn(config.logger, 'info');

  // Configure mock rule behavior
  mockRules[0].detect.mockReturnValue(detectMatches);
  mockRules[0].transform.mockImplementation((_sourceFile: any, _matches: any) => {
    return 'transformed content';
  });

  return { config, flags, infoSpy, sys };
};

describe('task-migrate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('when no migrations are needed', () => {
    it('should report that code is up to date', async () => {
      const { config, flags, infoSpy } = await setup({
        fileContent: 'const x = 1;',
        detectMatches: [],
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('No migrations needed'));
    });

    it('should not write any files', async () => {
      const { config, flags, sys } = await setup({
        fileContent: 'const x = 1;',
        detectMatches: [],
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      // writeFile should not be called for component files
      const writeFileCalls = (sys.writeFile as any).mock.calls.filter((call: any[]) =>
        call[0].endsWith('.tsx'),
      );
      expect(writeFileCalls).toHaveLength(0);
    });
  });

  describe('when migrations are found', () => {
    const migrationMatch = {
      node: {},
      message: 'Found deprecated API',
      line: 10,
      column: 5,
    };

    it('should show detected migrations', async () => {
      const { config, flags, infoSpy } = await setup({
        fileContent: '@Component({ shadow: true }) class MyComponent {}',
        detectMatches: [migrationMatch],
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('Line 10'));
    });

    it('should apply migrations and write files', async () => {
      const { config, flags, sys } = await setup({
        fileContent: '@Component({ shadow: true }) class MyComponent {}',
        detectMatches: [migrationMatch],
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(sys.writeFile).toHaveBeenCalledWith(
        '/test/src/components/my-component.tsx',
        'transformed content',
      );
    });

    it('should show success message', async () => {
      const { config, flags, infoSpy } = await setup({
        fileContent: '@Component({ shadow: true }) class MyComponent {}',
        detectMatches: [migrationMatch],
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('Successfully migrated'));
    });

    it('should show migration summary', async () => {
      const { config, flags, infoSpy } = await setup({
        fileContent: '@Component({ shadow: true }) class MyComponent {}',
        detectMatches: [migrationMatch],
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('Migration Summary'));
    });
  });

  describe('with --dry-run flag', () => {
    const migrationMatch = {
      node: {},
      message: 'Found deprecated API',
      line: 10,
      column: 5,
    };

    it('should not modify files', async () => {
      const { config, flags, sys } = await setup({
        dryRun: true,
        fileContent: '@Component({ shadow: true }) class MyComponent {}',
        detectMatches: [migrationMatch],
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      // writeFile should not be called for component files
      const writeFileCalls = (sys.writeFile as any).mock.calls.filter((call: any[]) =>
        call[0].endsWith('.tsx'),
      );
      expect(writeFileCalls).toHaveLength(0);
    });

    it('should show dry run message', async () => {
      const { config, flags, infoSpy } = await setup({
        dryRun: true,
        fileContent: '@Component({ shadow: true }) class MyComponent {}',
        detectMatches: [migrationMatch],
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('Dry run mode'));
    });

    it('should show hint to run without --dry-run', async () => {
      const { config, flags, infoSpy } = await setup({
        dryRun: true,
        fileContent: '@Component({ shadow: true }) class MyComponent {}',
        detectMatches: [migrationMatch],
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(infoSpy).toHaveBeenCalledWith(
        expect.stringContaining('Run without --dry-run to apply the migrations'),
      );
    });

    it('should still show what would be migrated', async () => {
      const { config, flags, infoSpy } = await setup({
        dryRun: true,
        fileContent: '@Component({ shadow: true }) class MyComponent {}',
        detectMatches: [migrationMatch],
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('Line 10'));
      expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('Found deprecated API'));
    });
  });

  describe('edge cases', () => {
    it('should handle no TypeScript files found', async () => {
      const ts = await import('typescript');
      // Use mockReturnValueOnce to avoid affecting other tests
      vi.mocked(ts.default.getParsedCommandLineOfConfigFile).mockReturnValueOnce({
        fileNames: [],
        errors: [],
        options: {},
      } as any);

      const { config, flags, infoSpy } = await setup({
        fileContent: null,
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('No migrations needed'));
    });

    it('should handle empty file content', async () => {
      const { config, flags, sys } = await setup({
        fileContent: null,
        detectMatches: [],
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      // Should not crash and should not write any files
      const writeFileCalls = (sys.writeFile as any).mock.calls.filter((call: any[]) =>
        call[0].endsWith('.tsx'),
      );
      expect(writeFileCalls).toHaveLength(0);
    });
  });

  describe('config rules', () => {
    const component = `const suggestion = { value: 'Groningen', extras: ['municipality'] };`;
    const stencilConfig = `export const config: Config = { extras: { initializeNextTick: true } };`;
    const migratedConfig = `export const config: Config = { compat: { initializeNextTick: true } };`;

    const setupFiles = async (
      files: Record<string, string>,
      { configPath = '/test/stencil.config.ts', tsconfigFiles = Object.keys(files) } = {},
    ) => {
      const { default: ts } = await import('typescript');
      vi.mocked(ts.getParsedCommandLineOfConfigFile).mockReturnValueOnce({
        fileNames: tsconfigFiles,
        errors: [],
        options: {
          moduleResolution: ts.ModuleResolutionKind.Classic,
          paths: { '@config/*': ['/test/config/*'] },
        },
      } as any);
      vi.spyOn(ts.sys, 'fileExists').mockImplementation((path) => path in files);
      vi.spyOn(ts.sys, 'directoryExists').mockImplementation((path) =>
        Object.keys(files).some((file) => file.startsWith(`${path}/`)),
      );
      vi.spyOn(ts.sys, 'realpath').mockImplementation((path) =>
        path.replace('/test/node_modules/@acme/linked/', '/test/linked/'),
      );

      const result = await setup();
      const { sys } = result.config;
      const contents: Record<string, string> = { '/test/tsconfig.json': '{}', ...files };
      result.config.configPath = configPath;
      vi.mocked(sys.readFile).mockImplementation(async (path: string) => contents[path]);
      vi.mocked(getRulesForVersionUpgrade).mockReturnValueOnce([extrasToCompatRule]);
      return result;
    };

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('should migrate the config without touching the same option name in a component', async () => {
      const { config, flags, sys } = await setupFiles({
        '/test/src/components/my-component.tsx': component,
        '/test/stencil.config.ts': stencilConfig,
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(sys.writeFile).toHaveBeenCalledTimes(1);
      expect(sys.writeFile).toHaveBeenCalledWith('/test/stencil.config.ts', migratedConfig);
    });

    it('should not detect a config option name in a component', async () => {
      const { config } = await setupFiles({
        '/test/src/components/my-component.tsx': component,
        '/test/stencil.config.ts': migratedConfig,
      });

      const result = await detectMigrations(mockCoreCompiler, config);

      expect(result.hasMigrations).toBe(false);
    });

    it.each([
      [`import { config as base } from './config/base';`, '/test/config/base.ts'],
      [`import { config as base } from './config/base.js';`, '/test/config/base.ts'],
      [`import { config as base } from './config';`, '/test/config/index.ts'],
      [`import { config as base } from '@config/base';`, '/test/config/base.ts'],
      [`export { config } from './config/base';`, '/test/config/base.ts'],
    ])('should migrate a config file reached through: %s', async (entry, basePath) => {
      const files = { '/test/stencil.config.ts': entry, [basePath]: stencilConfig };

      for (const tsconfigFiles of [[], Object.keys(files)]) {
        const { config, flags, sys } = await setupFiles(files, { tsconfigFiles });

        await taskMigrate(mockCoreCompiler, config, flags);

        expect(sys.writeFile).toHaveBeenCalledTimes(1);
        expect(sys.writeFile).toHaveBeenCalledWith(basePath, migratedConfig);
      }
    });

    it('should follow nested and circular config imports', async () => {
      const { config, flags, sys } = await setupFiles({
        '/test/stencil.config.ts': `import './config/base';`,
        '/test/config/base.ts': `import './compat';`,
        '/test/config/compat.ts': `import './base';\n${stencilConfig}`,
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(sys.writeFile).toHaveBeenCalledTimes(1);
      expect(sys.writeFile).toHaveBeenCalledWith(
        '/test/config/compat.ts',
        `import './base';\n${migratedConfig}`,
      );
    });

    it('should migrate a TypeScript file imported by a JavaScript config', async () => {
      const { config, flags, sys } = await setupFiles(
        {
          '/test/stencil.config.js': `import './config/base';\nexport const config = { extras: {} };`,
          '/test/config/base.ts': stencilConfig,
        },
        { configPath: '/test/stencil.config.js', tsconfigFiles: ['/test/config/base.ts'] },
      );

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(sys.writeFile).toHaveBeenCalledTimes(1);
      expect(sys.writeFile).toHaveBeenCalledWith('/test/config/base.ts', migratedConfig);
    });

    it('should migrate an imported file outside the root only when tsconfig includes it', async () => {
      const files = {
        '/test/stencil.config.ts': `import '../shared/base';`,
        '/shared/base.ts': stencilConfig,
      };
      const excluded = await setupFiles(files, { tsconfigFiles: [] });
      await taskMigrate(mockCoreCompiler, excluded.config, excluded.flags);
      expect(excluded.sys.writeFile).not.toHaveBeenCalled();

      const included = await setupFiles(files);
      await taskMigrate(mockCoreCompiler, included.config, included.flags);
      expect(included.sys.writeFile).toHaveBeenCalledWith('/shared/base.ts', migratedConfig);
    });

    it.each([
      ['/test/stencil.config.ts', `import './scripts/plugin';\nimport './scripts/helper.js';`],
      ['/test/stencil.config.js', `import './scripts/menu';`],
    ])('should not add helper files that tsconfig leaves out: %s', async (configPath, entry) => {
      const { config, flags, sys } = await setupFiles(
        {
          [configPath]: entry,
          '/test/scripts/plugin.ts': `import './menu';`,
          '/test/scripts/menu.ts': component,
          '/test/scripts/helper.js': component,
        },
        { configPath, tsconfigFiles: [] },
      );

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(sys.writeFile).not.toHaveBeenCalled();
    });

    it('should migrate a linked package only when tsconfig includes it', async () => {
      const files = {
        '/test/stencil.config.ts': `import '@acme/linked';\nimport '@acme/installed';`,
        '/test/node_modules/@acme/linked/index.ts': stencilConfig,
        '/test/linked/index.ts': stencilConfig,
        '/test/node_modules/@acme/installed/index.ts': stencilConfig,
      };
      const excluded = await setupFiles(files, { tsconfigFiles: [] });
      await taskMigrate(mockCoreCompiler, excluded.config, excluded.flags);
      expect(excluded.sys.writeFile).not.toHaveBeenCalled();

      const included = await setupFiles(files, { tsconfigFiles: ['/test/linked/index.ts'] });
      await taskMigrate(mockCoreCompiler, included.config, included.flags);
      expect(included.sys.writeFile).toHaveBeenCalledTimes(1);
      expect(included.sys.writeFile).toHaveBeenCalledWith('/test/linked/index.ts', migratedConfig);
    });

    it('should not follow imports from a declaration file', async () => {
      const { config, flags, sys } = await setupFiles({
        '/test/stencil.config.ts': `import './config/base';`,
        '/test/config/base.d.ts': `export * from '../src/a';`,
        '/test/src/a.ts': component,
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(sys.writeFile).not.toHaveBeenCalled();
    });

    it('should not treat files the config only imports types from as config', async () => {
      const { config, flags, sys } = await setupFiles({
        '/test/stencil.config.ts': `import type { Suggestion } from './src/a';\nexport type { Other } from './src/b';`,
        '/test/src/a.ts': component,
        '/test/src/b.ts': component,
      });

      await taskMigrate(mockCoreCompiler, config, flags);

      expect(sys.writeFile).not.toHaveBeenCalled();
    });
  });

  describe('detectMigrations', () => {
    it('should return hasMigrations: false when no migrations found', async () => {
      const { config } = await setup({
        fileContent: 'const x = 1;',
        detectMatches: [],
      });

      const result = await detectMigrations(mockCoreCompiler, config);

      expect(result.hasMigrations).toBe(false);
      expect(result.totalMatches).toBe(0);
      expect(result.filesAffected).toBe(0);
      expect(result.migrations).toHaveLength(0);
    });

    it('should return hasMigrations: true when migrations are found', async () => {
      const migrationMatch = {
        node: {},
        message: 'Found deprecated API',
        line: 10,
        column: 5,
      };

      const { config } = await setup({
        fileContent: '@Component({ shadow: true }) class MyComponent {}',
        detectMatches: [migrationMatch],
      });

      const result = await detectMigrations(mockCoreCompiler, config);

      expect(result.hasMigrations).toBe(true);
      expect(result.totalMatches).toBe(2);
      expect(result.filesAffected).toBe(2);
      expect(result.migrations).toHaveLength(2);
    });

    it('should include migration details', async () => {
      const migrationMatch = {
        node: {},
        message: 'Found deprecated API',
        line: 10,
        column: 5,
      };

      const { config } = await setup({
        fileContent: '@Component({ shadow: true }) class MyComponent {}',
        detectMatches: [migrationMatch],
      });

      const result = await detectMigrations(mockCoreCompiler, config);

      expect(result.migrations[0].filePath).toBe('/test/src/components/my-component.tsx');
      expect(result.migrations[0].rule.id).toBe('test-rule');
      expect(result.migrations[0].matches).toHaveLength(1);
    });

    it('should not modify any files', async () => {
      const migrationMatch = {
        node: {},
        message: 'Found deprecated API',
        line: 10,
        column: 5,
      };

      const { config, sys } = await setup({
        fileContent: '@Component({ shadow: true }) class MyComponent {}',
        detectMatches: [migrationMatch],
      });

      await detectMigrations(mockCoreCompiler, config);

      // writeFile should never be called during detection
      expect(sys.writeFile).not.toHaveBeenCalled();
    });

    it('parses each file once for all rules', async () => {
      const { config } = await setup({ fileContent: 'const x = 1;', detectMatches: [] });
      const secondRule = { ...mockRules[0], id: 'second-rule', detect: vi.fn(() => []) };
      mockRules.push(secondRule);
      try {
        await detectMigrations(mockCoreCompiler, config);
      } finally {
        mockRules.pop();
      }

      const [firstSourceFile] = mockRules[0].detect.mock.calls[0];
      const [secondSourceFile] = secondRule.detect.mock.calls[0];
      expect(secondSourceFile).toBe(firstSourceFile);
    });

    it('should include rules in result', async () => {
      const { config } = await setup({
        fileContent: 'const x = 1;',
        detectMatches: [],
      });

      const result = await detectMigrations(mockCoreCompiler, config);

      expect(result.rules).toHaveLength(1);
      expect(result.rules[0].id).toBe('test-rule');
    });
  });
});
