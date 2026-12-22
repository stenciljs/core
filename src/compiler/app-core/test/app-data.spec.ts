import { getBuildFeatures } from '../app-data';
import { stubComponentCompilerMeta } from '../../types/tests/ComponentCompilerMeta.stub';

describe('getBuildFeatures - slotRelocationSelect', () => {
  it('sets slotRelocationSelect for a scoped component with select and slot', () => {
    const cmp = stubComponentCompilerMeta({
      encapsulation: 'scoped',
      htmlTagNames: ['select', 'slot'],
    });

    expect(getBuildFeatures([cmp]).slotRelocationSelect).toBe(true);
  });

  it('sets slotRelocationSelect for a none component with select and slot', () => {
    const cmp = stubComponentCompilerMeta({
      encapsulation: 'none',
      htmlTagNames: ['select', 'slot'],
    });

    expect(getBuildFeatures([cmp]).slotRelocationSelect).toBe(true);
  });

  it('sets slotRelocationSelect for a scoped component with optgroup and slot', () => {
    const cmp = stubComponentCompilerMeta({
      encapsulation: 'scoped',
      htmlTagNames: ['optgroup', 'slot'],
    });

    expect(getBuildFeatures([cmp]).slotRelocationSelect).toBe(true);
  });

  it('does not set slotRelocationSelect for a shadow component with select and slot', () => {
    const cmp = stubComponentCompilerMeta({
      encapsulation: 'shadow',
      htmlTagNames: ['select', 'slot'],
    });

    expect(getBuildFeatures([cmp]).slotRelocationSelect).toBe(false);
  });

  it('does not set slotRelocationSelect for a scoped component with only slot', () => {
    const cmp = stubComponentCompilerMeta({
      encapsulation: 'scoped',
      htmlTagNames: ['slot'],
    });

    expect(getBuildFeatures([cmp]).slotRelocationSelect).toBe(false);
  });

  it('does not set slotRelocationSelect for a scoped component with only select', () => {
    const cmp = stubComponentCompilerMeta({
      encapsulation: 'scoped',
      htmlTagNames: ['select'],
    });

    expect(getBuildFeatures([cmp]).slotRelocationSelect).toBe(false);
  });

  it('does not set slotRelocationSelect when slot and select are in separate components', () => {
    const slotCmp = stubComponentCompilerMeta({
      encapsulation: 'scoped',
      htmlTagNames: ['slot'],
    });
    const selectCmp = stubComponentCompilerMeta({
      encapsulation: 'scoped',
      htmlTagNames: ['select'],
    });

    expect(getBuildFeatures([slotCmp, selectCmp]).slotRelocationSelect).toBe(false);
  });

  it('does not set slotRelocationSelect for an empty component list', () => {
    expect(getBuildFeatures([]).slotRelocationSelect).toBe(false);
  });
});
