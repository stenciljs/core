import { afterEach, describe, expect, it } from '@stencil/vitest';

import { getTagTransformer, setTagTransformer, transformTag } from '../tag-transform';

describe('tag transformer', () => {
  afterEach(() => {
    setTagTransformer(undefined as any);
  });

  it('returns undefined when no transformer is set', () => {
    expect(getTagTransformer()).toBeUndefined();
  });

  it('returns the transformer that was set', () => {
    const transformer = (tag: string) => `new-${tag}`;
    setTagTransformer(transformer);
    expect(getTagTransformer()).toBe(transformer);
  });

  it('lets a transformer compose with the one already set', () => {
    setTagTransformer((tag) => (tag.startsWith('a-') ? `lib-a-${tag}` : tag));
    const previous = getTagTransformer()!;
    setTagTransformer((tag) => (tag.startsWith('b-') ? `lib-b-${tag}` : previous(tag)));

    expect(transformTag('a-button')).toBe('lib-a-a-button');
    expect(transformTag('b-card')).toBe('lib-b-b-card');
    expect(transformTag('c-other')).toBe('c-other');
  });
});
