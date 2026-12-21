import ts from 'typescript';
import { describe, it, expect } from 'vitest';

import { removedConfigOptionsRule } from '../rules/removed-config-options';

const parse = (source: string) =>
  ts.createSourceFile('test.ts', source, ts.ScriptTarget.Latest, true);

const migrate = (source: string) => {
  const sourceFile = parse(source);
  return removedConfigOptionsRule.transform(
    sourceFile,
    removedConfigOptionsRule.detect(sourceFile),
  );
};

const syntaxErrors = (source: string) =>
  ts.transpileModule(source, { reportDiagnostics: true }).diagnostics;

describe('removed-config-options migration', () => {
  it('detects each removed top-level option', () => {
    const matches = removedConfigOptionsRule.detect(
      parse(`export const config: Config = {
  buildEs5: 'prod',
  validatePrimaryPackageOutputTarget: true,
  testing: { browserHeadless: 'shell' },
  commonjs: { include: /node_modules/ },
};`),
    );
    expect(matches.map((m) => m.message.split("'")[1])).toEqual([
      'buildEs5',
      'validatePrimaryPackageOutputTarget',
      'testing',
      'commonjs',
    ]);
  });

  it('ignores same-named options nested inside another option', () => {
    const matches = removedConfigOptionsRule.detect(
      parse(`export const config: Config = {
  outputTargets: [{ type: 'custom', testing: true }],
  devServer: { buildEs5: true },
};`),
    );
    expect(matches).toEqual([]);
  });

  it('removes the options and their comments, keeping the config valid', () => {
    const result = migrate(`export const config: Config = {
  namespace: 'app',
  // legacy browsers
  buildEs5: 'prod',
  taskQueue: 'async',
  validatePrimaryPackageOutputTarget: true
};`);
    expect(syntaxErrors(result)).toEqual([]);
    expect(result).toBe(`export const config: Config = {
  namespace: 'app',
  taskQueue: 'async'
};`);
  });

  it('handles a config wrapped in `satisfies`', () => {
    const result = migrate(
      `export const config = { buildEs5: false, namespace: 'app' } satisfies Config;`,
    );
    expect(result).toBe(`export const config = { namespace: 'app' } satisfies Config;`);
  });
});
