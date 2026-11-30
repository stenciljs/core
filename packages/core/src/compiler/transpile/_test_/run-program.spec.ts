import { describe, expect, it } from 'vitest';

import { mockValidatedConfig } from '../../../testing';
import { getRelativeDts, isTypeCheckedFile } from '../run-program';

describe('run-program.ts', () => {
  describe('getRelativeDts', () => {
    it('should find the relative path to write a dts file to', () => {
      const config = mockValidatedConfig({ srcDir: '/Testuser/stencil-project/src' });
      const foo = getRelativeDts(
        config,
        '/Testuser/stencil-project/src/index.ts',
        '/Testuser/stencil-project/.stencil/index.d.ts',
      );
      expect(foo).toBe('index.d.ts');
    });

    it('should find the relative path to write a nested dts file to', () => {
      const config = mockValidatedConfig({ srcDir: '/Testuser/stencil-project/src' });
      const foo = getRelativeDts(
        config,
        '/Testuser/stencil-project/src/components/index.ts',
        '/Testuser/stencil-project/.stencil/components/index.d.ts',
      );
      expect(foo).toBe('./components/index.d.ts');
    });

    it('should find the relative path to write a dts file to (windows)', () => {
      const config = mockValidatedConfig({ srcDir: 'C:\\Testuser\\stencil-project\\src' });
      const foo = getRelativeDts(
        config,
        'C:/Testuser/stencil-project/src/index.ts',
        'C:/Testuser/stencil-project/.stencil/index.d.ts',
      );
      expect(foo).toBe('index.d.ts');
    });

    it('should find the relative path to write a nested dts file to (windows)', () => {
      const config = mockValidatedConfig({ srcDir: 'C:\\Testuser\\stencil-project\\src' });
      const foo = getRelativeDts(
        config,
        'C:/Testuser/stencil-project/src/components/index.ts',
        'C:/Testuser/stencil-project/.stencil/components/index.d.ts',
      );
      expect(foo).toBe('./components/index.d.ts');
    });
  });

  describe('isTypeCheckedFile', () => {
    const config = mockValidatedConfig({ rootDir: '/repo/pkg', srcDir: '/repo/pkg/src' });

    it('checks files in srcDir', () => {
      expect(isTypeCheckedFile(config, '/repo/pkg/src/components/a.tsx')).toBe(true);
    });

    it('checks files outside the project root', () => {
      expect(isTypeCheckedFile(config, '/repo/shared/format.ts')).toBe(true);
      expect(isTypeCheckedFile(config, '/repo/pkg-other/x.ts')).toBe(true);
    });

    it('skips other files in the project root', () => {
      expect(isTypeCheckedFile(config, '/repo/pkg/stencil.config.ts')).toBe(false);
      expect(isTypeCheckedFile(config, '/repo/pkg/lib/util.ts')).toBe(false);
    });

    it('skips declarations and node_modules', () => {
      expect(isTypeCheckedFile(config, '/repo/pkg/src/components.d.ts')).toBe(false);
      expect(isTypeCheckedFile(config, '/repo/node_modules/x/index.ts')).toBe(false);
    });
  });
});
