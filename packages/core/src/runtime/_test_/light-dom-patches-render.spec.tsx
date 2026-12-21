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

    // patched host accessors only expose slotted nodes, so inspect the raw child list
    const hostChildren: Node[] = Array.from(
      (page.root as any).__childNodes ?? page.root.childNodes,
    );
    const wrapper = hostChildren.find((n): n is HTMLElement =>
      (n as HTMLElement).classList?.contains('wrapper'),
    );
    expect(wrapper).toBeDefined();
    expect(wrapper.textContent).toContain('inner');
    const slotted = Array.from(wrapper.childNodes).find(
      (n) => n.nodeType === 3 && n.textContent.trim() === 'slotted',
    );
    expect(slotted).toBeDefined();
  });
});
