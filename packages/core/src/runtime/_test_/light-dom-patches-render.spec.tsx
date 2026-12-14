import { Component, h } from '@stencil/core';
import { describe, expect, it } from '@stencil/vitest';

import { newSpecPage } from '../../testing';

describe('rendering with lightDomPatches', () => {
  it('renders the template and slotted content of a non-shadow component', async () => {
    @Component({ tag: 'cmp-slotted' })
    class CmpSlotted {
      render() {
        return (
          <div class='wrapper'>
            inner
            <slot />
          </div>
        );
      }
    }

    const page = await newSpecPage({
      components: [CmpSlotted],
      html: `<cmp-slotted>slotted</cmp-slotted>`,
      buildFlags: { lightDomPatches: true },
    });

    // assert on serialized DOM: patched host accessors only expose slotted nodes
    expect(page.root.outerHTML).toMatch(/<div class="wrapper">\s*inner\s*slotted\s*<\/div>/);
  });
});
