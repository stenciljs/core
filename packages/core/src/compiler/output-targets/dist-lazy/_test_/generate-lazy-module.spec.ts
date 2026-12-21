import { describe, expect, it, beforeEach, vi } from 'vitest';
import type * as d from '@stencil/core';

import { stubComponentCompilerMeta } from '../../../types/_tests_/ComponentCompilerMeta.stub';
import {
  addStaticImports,
  getAssetsToWrite,
  sortBundleComponents,
  sortBundleModules,
} from '../generate-lazy-module';

describe('generate-lazy-module', () => {
  const permutations = <T>(items: T[]): T[][] =>
    items.length <= 1
      ? [items]
      : items.flatMap((item, i) =>
          permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [
            item,
            ...rest,
          ]),
        );

  describe('sortBundleComponents', () => {
    const PARENT_CMP_TAG = 'cmp-a';
    const CHILD_CMP_TAG = 'cmp-b';
    const GRANDCHILD_CMP_TAG = 'cmp-c';
    let parentCmp: d.ComponentCompilerMeta;
    let childCmp: d.ComponentCompilerMeta;
    let grandChildCmp: d.ComponentCompilerMeta;

    /** Asserts every input order of `cmps` sorts to `expected`. */
    const expectSortedTo = (
      cmps: d.ComponentCompilerMeta[],
      expected: d.ComponentCompilerMeta[],
    ) => {
      for (const input of permutations(cmps)) {
        expect(input.sort(sortBundleComponents)).toEqual(expected);
      }
    };

    beforeEach(() => {
      /**
       * Create a series of components with the following hierarchy:
       *  <cmp-a>
       *    <cmp-b>
       *      <cmp-c></cmp-c>
       *    </cmp-b>
       *  </cmp-a>
       *
       * Note that in the dependency arrays in each of these components, we intentionally sort non-empty arrays to
       * mirror what Stencil's dependency calculations would generate.
       */
      parentCmp = stubComponentCompilerMeta({
        componentClassName: 'ParentCmp',
        dependents: [],
        directDependents: [],
        dependencies: [CHILD_CMP_TAG, GRANDCHILD_CMP_TAG].sort(),
        directDependencies: [CHILD_CMP_TAG],
        tagName: PARENT_CMP_TAG,
      });
      childCmp = stubComponentCompilerMeta({
        componentClassName: 'ChildCmp',
        dependents: [PARENT_CMP_TAG].sort(),
        directDependents: [PARENT_CMP_TAG].sort(),
        dependencies: [GRANDCHILD_CMP_TAG].sort(),
        directDependencies: [GRANDCHILD_CMP_TAG].sort(),
        tagName: CHILD_CMP_TAG,
      });
      grandChildCmp = stubComponentCompilerMeta({
        componentClassName: 'GrandChildCmp',
        dependents: [CHILD_CMP_TAG, PARENT_CMP_TAG].sort(),
        directDependents: [CHILD_CMP_TAG].sort(),
        dependencies: [],
        directDependencies: [],
        tagName: GRANDCHILD_CMP_TAG,
      });
    });

    it('orders parents before the components they render', () => {
      expect(sortBundleComponents(parentCmp, childCmp)).toEqual(-1);
      expect(sortBundleComponents(childCmp, parentCmp)).toEqual(1);
      expectSortedTo([parentCmp, childCmp, grandChildCmp], [parentCmp, childCmp, grandChildCmp]);
    });

    const clearDependencies = () =>
      [parentCmp, childCmp, grandChildCmp].forEach((cmp) => {
        cmp.directDependents = [];
        cmp.directDependencies = [];
        cmp.dependents = [];
        cmp.dependencies = [];
      });

    it('orders unrelated components by fewest dependents first', () => {
      clearDependencies();
      parentCmp.dependents = ['unique-cmp-1', 'unique-cmp-2'];
      childCmp.dependents = ['unique-cmp-3'];
      grandChildCmp.dependents = [];

      expect(sortBundleComponents(childCmp, parentCmp)).toEqual(-1);
      expect(sortBundleComponents(parentCmp, childCmp)).toEqual(1);
      expectSortedTo([parentCmp, childCmp, grandChildCmp], [grandChildCmp, childCmp, parentCmp]);
    });

    it('orders components with as many dependents by most dependencies first', () => {
      clearDependencies();
      parentCmp.dependencies = ['unique-cmp-1'];
      childCmp.dependencies = ['unique-cmp-2', 'unique-cmp-3'];
      grandChildCmp.dependencies = [];

      expect(sortBundleComponents(childCmp, parentCmp)).toEqual(-1);
      expect(sortBundleComponents(parentCmp, childCmp)).toEqual(1);
      expectSortedTo([parentCmp, childCmp, grandChildCmp], [childCmp, parentCmp, grandChildCmp]);
    });

    it('orders components by tag name when their dependency counts match', () => {
      clearDependencies();

      expect(sortBundleComponents(parentCmp, childCmp)).toEqual(-1);
      expect(sortBundleComponents(childCmp, parentCmp)).toEqual(1);
      expect(sortBundleComponents(parentCmp, parentCmp)).toEqual(0);
      expectSortedTo([parentCmp, childCmp, grandChildCmp], [parentCmp, childCmp, grandChildCmp]);
    });

    it('orders components that render each other the same for any input order', () => {
      // <cmp-a> renders <cmp-b>, which renders <cmp-a> and <cmp-c>
      parentCmp.directDependencies = [CHILD_CMP_TAG];
      parentCmp.directDependents = [CHILD_CMP_TAG];
      parentCmp.dependencies = [PARENT_CMP_TAG, CHILD_CMP_TAG, GRANDCHILD_CMP_TAG];
      parentCmp.dependents = [PARENT_CMP_TAG, CHILD_CMP_TAG];
      childCmp.directDependencies = [PARENT_CMP_TAG, GRANDCHILD_CMP_TAG];
      childCmp.directDependents = [PARENT_CMP_TAG];
      childCmp.dependencies = [PARENT_CMP_TAG, CHILD_CMP_TAG, GRANDCHILD_CMP_TAG];
      childCmp.dependents = [PARENT_CMP_TAG, CHILD_CMP_TAG];
      grandChildCmp.dependents = [PARENT_CMP_TAG, CHILD_CMP_TAG];

      expectSortedTo([parentCmp, childCmp, grandChildCmp], [parentCmp, childCmp, grandChildCmp]);
    });
  });

  describe('sortBundleModules', () => {
    const bundle = (...cmps: Partial<d.ComponentCompilerMeta>[]) => ({
      cmps: cmps.map((cmp) => stubComponentCompilerMeta(cmp)),
    });

    /** Asserts every input order of `bundles` sorts to `expected`. */
    const expectSortedTo = (
      bundles: ReturnType<typeof bundle>[],
      expected: ReturnType<typeof bundle>[],
    ) => {
      for (const input of permutations(bundles)) {
        expect(input.sort(sortBundleModules)).toEqual(expected);
      }
    };

    it('orders bundles by fewest dependents, then most dependencies, then most components', () => {
      const fewestDependents = bundle({ tagName: 'cmp-d', dependents: ['cmp-x'] });
      const mostDependencies = bundle({
        tagName: 'cmp-e',
        dependents: ['cmp-x', 'cmp-y'],
        dependencies: ['cmp-z'],
      });
      const mostComponents = bundle(
        { tagName: 'cmp-f', dependents: ['cmp-x'] },
        { tagName: 'cmp-g', dependents: ['cmp-y'] },
      );
      const fewestComponents = bundle({ tagName: 'cmp-h', dependents: ['cmp-x', 'cmp-y'] });

      expectSortedTo(
        [fewestComponents, mostComponents, mostDependencies, fewestDependents],
        [fewestDependents, mostDependencies, mostComponents, fewestComponents],
      );
    });

    it('orders bundles by tag names when their counts match', () => {
      const a = bundle({ tagName: 'cmp-a' });
      const b = bundle({ tagName: 'cmp-b' });

      expect(sortBundleModules(a, b)).toEqual(-1);
      expect(sortBundleModules(b, a)).toEqual(1);
      expect(sortBundleModules(a, a)).toEqual(0);
    });

    it('orders related and unrelated bundles the same for any input order', () => {
      // <cmp-p> and <cmp-o1> render <cmp-c>; <cmp-o2> renders <cmp-x>
      const parent = bundle({ tagName: 'cmp-p', dependencies: ['cmp-c'] });
      const child = bundle({ tagName: 'cmp-c', dependents: ['cmp-o1', 'cmp-p'] });
      const unrelated = bundle({ tagName: 'cmp-x', dependents: ['cmp-o2'] });

      expectSortedTo([parent, child, unrelated], [parent, unrelated, child]);
    });
  });

  describe('getAssetsToWrite', () => {
    const chunk = (fileName: string) => ({ type: 'chunk', fileName }) as d.RolldownChunkResult;
    const asset = (fileName: string) =>
      ({ type: 'asset', fileName, content: '' }) as d.RolldownAssetResult;

    it('excludes the Rolldown source map of each chunk, which Stencil writes itself', () => {
      const results = [
        chunk('p-abc.js'),
        asset('p-abc.js.map'),
        chunk('p-def.entry.js'),
        asset('p-def.entry.js.map'),
      ];
      expect(getAssetsToWrite(results)).toEqual([]);
    });

    it('keeps other assets, including source maps without a matching chunk', () => {
      const other = asset('styles.css');
      const orphanMap = asset('worker.js.map');
      const results = [chunk('p-abc.js'), asset('p-abc.js.map'), other, orphanMap];
      expect(getAssetsToWrite(results)).toEqual([other, orphanMap]);
    });
  });

  describe('addStaticImports', () => {
    const loaderCode = `(function (bundleId, hmrVersionId, onLoad, onError) {
      /*!__STENCIL_STATIC_IMPORT_SWITCH__*/
      return 'fallthrough';
    })`;
    const bundleModules = [{ output: { bundleId: 'my-cmp' } }] as d.BundleModule[];
    const coreChunk = (moduleFormat: string) =>
      ({
        isCore: true,
        isComponent: false,
        moduleFormat,
        code: loaderCode,
      }) as d.RolldownChunkResult;

    it('loads cjs bundles with a bare require, needing no injected helpers', async () => {
      const chunk = coreChunk('cjs');
      addStaticImports([chunk], bundleModules);

      const cmpModule = { my_cmp: class {} };
      const require = vi.fn(() => cmpModule);
      const loader = new Function('require', 'BUILD', `return ${chunk.code}`)(require, {});
      const onError = vi.fn();

      await expect(loader('my-cmp', undefined, (m: unknown) => m, onError)).resolves.toBe(
        cmpModule,
      );
      expect(require).toHaveBeenCalledWith('./my-cmp.entry.js');
      expect(onError).not.toHaveBeenCalled();
    });

    it('loads esm bundles with a dynamic import', () => {
      const chunk = coreChunk('es');
      addStaticImports([chunk], bundleModules);
      expect(chunk.code).toContain(`case 'my-cmp':`);
      expect(chunk.code).toMatch(
        /import\(\s*\/\* webpackMode: "lazy" \*\/\s*'\.\/my-cmp\.entry\.js'\)/,
      );
    });
  });
});
