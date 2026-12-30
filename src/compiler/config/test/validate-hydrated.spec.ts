import * as d from '@stencil/core/declarations';

import { validateHydrated } from '../validate-hydrated';

describe('validate-hydrated', () => {
  describe('validateHydrated', () => {
    let inputConfig: d.UnvalidatedConfig;
    let inputHydrateFlagConfig: d.HydratedFlag;

    beforeEach(() => {
      inputHydrateFlagConfig = {};
      inputConfig = {
        hydratedFlag: inputHydrateFlagConfig,
      };
    });

    it.each([null, false])('returns undefined for hydratedFlag=%s', (badValue) => {
      // this test explicitly checks for a bad value in the stencil.config file, hence the type assertion
      (inputConfig.hydratedFlag as any) = badValue;
      const actual = validateHydrated(inputConfig);
      expect(actual).toBeNull();
    });

    it.each([[], true])('returns a default value when hydratedFlag=%s', (badValue) => {
      // this test explicitly checks for a bad value in the stencil.config file, hence the type assertion
      (inputConfig.hydratedFlag as any) = badValue;
      const actual = validateHydrated(inputConfig);
      expect(actual).toEqual<d.HydratedFlag>({
        hydratedValue: 'unset',
        initialValue: 'hidden',
        name: 'hydrated',
        property: 'visibility',
        selector: 'class',
      });
    });

    it('defaults hydratedValue to unset for the visibility property', () => {
      const actual = validateHydrated({ hydratedFlag: { property: 'visibility' } });
      expect(actual?.hydratedValue).toBe('unset');
    });

    it('defaults hydratedValue to inherit for other properties', () => {
      const actual = validateHydrated({ hydratedFlag: { property: 'display', initialValue: 'none' } });
      expect(actual?.hydratedValue).toBe('inherit');
    });

    it('keeps an explicitly configured hydratedValue', () => {
      const actual = validateHydrated({ hydratedFlag: { hydratedValue: 'inherit' } });
      expect(actual?.hydratedValue).toBe('inherit');
    });
  });
});
