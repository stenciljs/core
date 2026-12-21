import { describe, expect, it } from '@stencil/vitest';

import { hoistImports } from '../generate-ssr-app';

describe('hoistImports', () => {
  it('lifts the imports out of the chunk and drops its exports', () => {
    const chunk = [
      'import { createRequire } from "node:module";',
      'import { existsSync } from "fs";',
      'import nodePath from "path";',
      'var __require = createRequire(import.meta.url);',
      'const ssrApp = () => [existsSync, nodePath];',
      'export { ssrApp };',
      '',
    ].join('\n');

    const { imports, body } = hoistImports(chunk);

    expect(imports).toBe(
      [
        'import { createRequire } from "node:module";',
        'import { existsSync } from "fs";',
        'import nodePath from "path";',
        '',
      ].join('\n'),
    );
    expect(body).not.toContain('import ');
    expect(body).not.toContain('export');
    expect(body).toContain('var __require = createRequire(import.meta.url);');
    expect(body).toContain('const ssrApp = () => [existsSync, nodePath];');
  });

  it('leaves a chunk without imports as it is, less its exports', () => {
    const { imports, body } = hoistImports('const ssrApp = () => {};\nexport { ssrApp };\n');

    expect(imports).toBe('');
    expect(body.trim()).toBe('const ssrApp = () => {};');
  });

  it('keeps import-like text that is not an import statement', () => {
    const { imports, body } = hoistImports(
      'const s = "import x from \\"y\\"";\nconst m = import("z");\nexport { s };\n',
    );

    expect(imports).toBe('');
    expect(body).toContain('const s = "import x from \\"y\\"";');
    expect(body).toContain('const m = import("z");');
  });
});
