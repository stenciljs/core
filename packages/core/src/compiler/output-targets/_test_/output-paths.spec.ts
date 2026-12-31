import { describe, expect, it } from 'vitest';

import {
  getOutputRelativePath,
  rewriteExternalImports,
  rewriteRelativePath,
} from '../output-paths';

const config = {
  srcDir: '/repo/pkg/src',
  rootDir: '/repo/pkg',
  tsCompilerOptions: { rootDir: '/repo' },
};

describe('getOutputRelativePath', () => {
  it('keeps the srcDir-relative layout for files under srcDir', () => {
    expect(getOutputRelativePath(config, '/repo/pkg/src/components/a/a.js')).toBe(
      'components/a/a.js',
    );
  });

  it('places files outside srcDir under _external, relative to the tsconfig rootDir', () => {
    expect(getOutputRelativePath(config, '/repo/shared/format.js')).toBe(
      '_external/shared/format.js',
    );
  });

  it('falls back to the Stencil rootDir without a tsconfig rootDir', () => {
    const { tsCompilerOptions: _, ...cfg } = config;
    expect(getOutputRelativePath(cfg, '/repo/pkg/lib/util.js')).toBe('_external/lib/util.js');
  });

  it('does not treat a sibling directory sharing the srcDir prefix as inside it', () => {
    expect(getOutputRelativePath(config, '/repo/pkg/src-extra/x.js')).toBe(
      '_external/pkg/src-extra/x.js',
    );
  });

  it('maps srcDir and the tsconfig rootDir themselves to their output directories', () => {
    expect(getOutputRelativePath(config, '/repo/pkg/src')).toBe('');
    expect(getOutputRelativePath(config, '/repo')).toBe('_external');
  });
});

describe('rewriteExternalImports', () => {
  it('rewrites srcDir -> external specifiers', () => {
    const code = [
      `import { a } from '../../../../shared/format';`,
      `export declare const b: import("../../../../shared/types.js").T;`,
    ].join('\n');
    expect(rewriteExternalImports(config, '/repo/pkg/src/components/a/a.tsx', code)).toBe(
      [
        `import { a } from '../../_external/shared/format';`,
        `export declare const b: import("../../_external/shared/types.js").T;`,
      ].join('\n'),
    );
  });

  it('rewrites external -> srcDir specifiers', () => {
    const code = `export * from '../pkg/src/utils/helpers';`;
    expect(rewriteExternalImports(config, '/repo/shared/index.ts', code)).toBe(
      `export * from '../../utils/helpers';`,
    );
  });

  it('leaves specifiers that do not cross the srcDir boundary untouched', () => {
    const code = [
      `import { x } from '../utils/x';`,
      `import { y } from './y';`,
      `import { z } from '@scope/pkg';`,
    ].join('\n');
    expect(rewriteExternalImports(config, '/repo/pkg/src/components/a.tsx', code)).toBe(code);
    expect(rewriteExternalImports(config, '/repo/shared/a.ts', `import { b } from './b';`)).toBe(
      `import { b } from './b';`,
    );
  });

  it.each([
    ['/repo/pkg/src/components/a/a.tsx', '../..'],
    ['/repo/pkg/src/components/a/a.tsx', '../../'],
    ['/repo/pkg/src/components/x.tsx', '../'],
    ['/repo/pkg/src/x.tsx', './'],
  ])('leaves an import of the srcDir index untouched (%s: %s)', (filePath, spec) => {
    const code = `import type { Size } from '${spec}';`;
    expect(rewriteExternalImports(config, filePath, code)).toBe(code);
  });

  it('rewrites an external import of the srcDir index', () => {
    const code = `import { Size } from '../pkg/src';`;
    expect(rewriteExternalImports(config, '/repo/shared/index.ts', code)).toBe(
      `import { Size } from '../..';`,
    );
  });

  it('rewrites directory imports outside srcDir', () => {
    const code = [
      `import { a } from '../../../../shared';`,
      `import { b } from '../../../src-extra';`,
    ].join('\n');
    expect(rewriteExternalImports(config, '/repo/pkg/src/components/a/a.tsx', code)).toBe(
      [
        `import { a } from '../../_external/shared';`,
        `import { b } from '../../_external/pkg/src-extra';`,
      ].join('\n'),
    );
  });

  it('rewrites the bare specifier of the directory above srcDir', () => {
    const code = [
      `import { x } from './x..';`,
      `import { a } from '..';`,
      `export declare const b: import("..").B; // '..'`,
    ].join('\n');
    const expected = (dir: string) =>
      [
        `import { x } from './x..';`,
        `import { a } from '${dir}';`,
        `export declare const b: import("${dir}").B; // '..'`,
      ].join('\n');
    expect(rewriteExternalImports(config, '/repo/pkg/src/x.tsx', code)).toBe(
      expected('./_external/pkg'),
    );
    const pkgRoot = { ...config, tsCompilerOptions: { rootDir: '/repo/pkg' } };
    expect(rewriteExternalImports(pkgRoot, '/repo/pkg/src/x.tsx', code)).toBe(
      expected('./_external'),
    );
  });

  it.each([
    ['/repo/pkg/src/components/a.tsx', '..'],
    ['/repo/pkg/src/components/a.tsx', '.'],
    ['/repo/pkg/src/x.tsx', '.'],
    ['/repo/shared/a/a.ts', '..'],
    ['/repo/pkg/a.ts', '.'],
  ])('leaves a bare specifier that does not cross untouched (%s: %s)', (filePath, spec) => {
    const code = `import { x } from '${spec}';`;
    expect(rewriteExternalImports(config, filePath, code)).toBe(code);
  });

  it('rewrites from a srcDir root file', () => {
    const code = `import { Greeting } from "../../shared/format";`;
    expect(rewriteExternalImports(config, '/repo/pkg/src/components.d.ts', code)).toBe(
      `import { Greeting } from "./_external/shared/format";`,
    );
  });
});

describe('rewriteRelativePath', () => {
  it('handles bare (non-dotted) relative paths', () => {
    expect(rewriteRelativePath(config, '/repo/pkg/src/a.tsx', 'a.css')).toBe('a.css');
  });

  it('rewrites a crossing path from a nested srcDir file', () => {
    expect(rewriteRelativePath(config, '/repo/pkg/src/c/a/a.tsx', '../../../../shared/s.css')).toBe(
      '../../_external/shared/s.css',
    );
  });
});
