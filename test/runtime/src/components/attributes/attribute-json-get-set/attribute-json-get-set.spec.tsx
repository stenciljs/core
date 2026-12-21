import { render, h, describe, it, expect } from '@stencil/vitest';

describe('attribute-json-get-set', () => {
  it('reads back a value set on a get / set prop', async () => {
    const { root, waitForChanges } = await render<HTMLAttributeJsonGetSetElement>(
      <attribute-json-get-set></attribute-json-get-set>,
    );
    expect(root.items).toEqual(['default']);

    root.items = ['a', 'b'];
    expect(root.items).toEqual(['a', 'b']);
    await waitForChanges();

    expect(root.items).toEqual(['a', 'b']);
    expect(root.textContent).toBe('a,b');
    // reflecting the serialized value doesn't write back through the class setter
    expect(await root.getSetterCalls()).toEqual([['a', 'b']]);
  });

  it('deserializes the attribute into a get / set prop', async () => {
    const { root, waitForChanges } = await render<HTMLAttributeJsonGetSetElement>(
      `<attribute-json-get-set items='["x"]'></attribute-json-get-set>`,
    );
    expect(root.items).toEqual(['x']);

    root.setAttribute('items', '["y","z"]');
    await waitForChanges();
    expect(root.items).toEqual(['y', 'z']);
    expect(root.textContent).toBe('y,z');

    root.items = ['a'];
    await waitForChanges();
    expect(root.items).toEqual(['a']);
    expect(root.textContent).toBe('a');
  });
});
