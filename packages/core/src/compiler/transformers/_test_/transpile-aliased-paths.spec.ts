import { join, relative } from 'path';
import { describe, expect, it } from 'vitest';

import { transpile } from '../../transpile';

const fixturesDir = join(__dirname, 'fixtures');

describe('transpile() with transformAliasedImportPaths', () => {
  it('rewrites a relative `paths` alias without a `baseUrl`', async () => {
    // relative `paths` entries resolve from the working directory when there's no tsconfig
    const fromCwd = relative(process.cwd(), fixturesDir).split('\\').join('/');

    const results = await transpile(
      `
      import { Component } from '@stencil/core';
      import { ExtendsBase } from '@fixtures/extends-base';

      @Component({ tag: 'my-component' })
      export class MyComponent extends ExtendsBase {}
      `,
      {
        file: join(fixturesDir, 'my-component.tsx'),
        target: 'es2022',
        paths: { '@fixtures/*': [`./${fromCwd}/*`] },
        transformAliasedImportPaths: true,
      },
    );

    expect(results.diagnostics.filter((d) => d.level === 'error')).toEqual([]);
    expect(results.code).toMatch(/from ["']\.\/extends-base["']/);
    expect(results.code).not.toContain('@fixtures/extends-base');
  });
});
