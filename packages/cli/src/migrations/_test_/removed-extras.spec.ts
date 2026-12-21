import ts from 'typescript';
import { describe, it, expect } from 'vitest';

import { removedExtrasRule } from '../rules/removed-extras';

const parse = (source: string) =>
  ts.createSourceFile('test.ts', source, ts.ScriptTarget.Latest, true);

const migrate = (source: string) => {
  const sourceFile = parse(source);
  return removedExtrasRule.transform(sourceFile, removedExtrasRule.detect(sourceFile));
};

describe('removed-extras migration', () => {
  describe('detect', () => {
    it('detects each removed option under extras', () => {
      const source = `export const config: Config = {
  extras: {
    experimentalScopedSlotChanges: true,
    experimentalImportInjection: true,
    tagNameTransform: true,
    scriptDataOpts: false,
  },
};`;
      const matches = removedExtrasRule.detect(parse(source));
      expect(matches.map((m) => m.message.split("'")[1])).toEqual([
        'extras.experimentalScopedSlotChanges',
        'extras.experimentalImportInjection',
        'extras.tagNameTransform',
        'extras.scriptDataOpts',
      ]);
    });

    it('detects removed options already moved under compat', () => {
      const source = `export const config: Config = {
  compat: { experimentalScopedSlotChanges: true },
};`;
      expect(removedExtrasRule.detect(parse(source))).toHaveLength(1);
    });

    it('detects the legacy browser shims', () => {
      const source = `export const config: Config = {
  extras: { __deprecated__cssVarsShim: true, __deprecated__shadowDomShim: false },
};`;
      expect(removedExtrasRule.detect(parse(source)).map((m) => m.message)).toEqual([
        "'extras.__deprecated__cssVarsShim' was removed in v5: legacy browser support was removed",
        "'extras.__deprecated__shadowDomShim' was removed in v5: legacy browser support was removed",
      ]);
    });

    it('does not match the same names outside extras / compat', () => {
      const source = `export const config: Config = {
  outputTargets: [{ type: 'www', tagNameTransform: true }],
};`;
      expect(removedExtrasRule.detect(parse(source))).toHaveLength(0);
    });
  });

  describe('transform', () => {
    it('removes the options and keeps the rest', () => {
      const result = migrate(`export const config: Config = {
  extras: {
    experimentalScopedSlotChanges: true,
    lifecycleDOMEvents: true,
    tagNameTransform: true,
  },
};`);
      expect(result).not.toContain('experimentalScopedSlotChanges');
      expect(result).not.toContain('tagNameTransform');
      expect(result).toContain('lifecycleDOMEvents: true');
      expect(
        () => new Function(result.replace('export const config: Config =', 'return')),
      ).not.toThrow();
    });

    it('removes extras when nothing is left in it', () => {
      const result = migrate(`export const config: Config = {
  namespace: 'app',
  extras: { experimentalScopedSlotChanges: true },
};`);
      expect(result).not.toContain('extras');
      expect(result).toContain("namespace: 'app'");
    });
  });
});
