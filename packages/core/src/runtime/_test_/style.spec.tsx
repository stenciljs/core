import { Component, getMode, h, setMode } from '@stencil/core';
import { expect, describe, it } from '@stencil/vitest';

import { getHostRef, newSpecPage } from '../../testing';
import { addStyle } from '../styles';

describe('style', () => {
  it('adds a hydration id to server-rendered styles without encapsulation', async () => {
    @Component({
      tag: 'cmp-a',
      encapsulation: { type: 'none' },
      styles: 'cmp-a { color: red; }',
    })
    class CmpA {
      render() {
        return `innertext`;
      }
    }

    const { doc } = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
      hydrateServerSide: true,
    });

    const style = doc.head.querySelector('style[sty-id="sc-cmp-a"]');
    expect(style).not.toBeNull();
    expect(style.textContent).toContain('cmp-a { color: red; }');
  });

  it('reuses server-rendered styles without rewriting them during hydration', async () => {
    @Component({
      tag: 'cmp-a',
      styles: 'cmp-a { color: red; }',
    })
    class CmpA {
      render() {
        return `innertext`;
      }
    }

    const page = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a><cmp-a></cmp-a>`,
      hydrateClientSide: true,
      flushQueue: false,
    });
    const serverStyle = page.doc.createElement('style');
    serverStyle.setAttribute('sty-id', 'sc-cmp-a');
    serverStyle.textContent = 'server-rendered-style';
    page.doc.head.append(serverStyle);

    await page.waitForChanges();

    const styles = page.doc.head.querySelectorAll('style[sty-id="sc-cmp-a"]');
    expect(styles).toHaveLength(1);
    expect(styles[0].textContent).toBe('server-rendered-style');
  });

  describe('slot CSS', () => {
    const isSlotStyle = (style: Element) => style.textContent.includes('slot_fb{display:contents}');

    it('adds one shared sheet to the document, apart from component styles', async () => {
      @Component({ tag: 'cmp-a', encapsulation: { type: 'scoped' }, styles: 'div { color: red; }' })
      class CmpA {
        render() {
          return (
            <div>
              <slot />
            </div>
          );
        }
      }
      @Component({ tag: 'cmp-b', encapsulation: { type: 'none' } })
      class CmpB {
        render() {
          return <slot>fallback</slot>;
        }
      }
      @Component({ tag: 'cmp-c', encapsulation: { type: 'scoped' }, styles: 'p { color: blue; }' })
      class CmpC {
        render() {
          return <p>no slot</p>;
        }
      }

      const { doc } = await newSpecPage({
        components: [CmpA, CmpB, CmpC],
        html: `<cmp-a></cmp-a><cmp-b></cmp-b><cmp-c></cmp-c><cmp-a></cmp-a>`,
        hydrateServerSide: true,
      });

      const styles = Array.from(doc.head.querySelectorAll('style'));
      const slotStyles = styles.filter(isSlotStyle);
      expect(slotStyles).toHaveLength(1);
      expect(slotStyles[0].getAttribute('sty-id')).toBe('slot_fb');
      expect(doc.head.querySelector('style[sty-id="sc-cmp-a"]').textContent).not.toContain(
        'slot_fb',
      );
      expect(doc.head.querySelector('style[sty-id="sc-cmp-c"]').textContent).not.toContain(
        'slot_fb',
      );
    });

    it('is added when no component in the build has styles', async () => {
      @Component({ tag: 'cmp-a', encapsulation: { type: 'scoped' } })
      class CmpA {
        render() {
          return <slot>fallback</slot>;
        }
      }

      const { doc } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a>content</cmp-a>`,
        strictBuild: true,
      });

      expect(Array.from(doc.head.querySelectorAll('style')).filter(isSlotStyle)).toHaveLength(1);
    });

    it('is not added when no component relocates slots', async () => {
      @Component({ tag: 'cmp-c', encapsulation: { type: 'scoped' }, styles: 'p { color: blue; }' })
      class CmpC {
        render() {
          return <p>no slot</p>;
        }
      }

      const { doc } = await newSpecPage({ components: [CmpC], html: `<cmp-c></cmp-c>` });

      expect(Array.from(doc.querySelectorAll('style')).filter(isSlotStyle)).toHaveLength(0);
    });

    it('is added to the shadow root a scoped component renders in', async () => {
      @Component({ tag: 'cmp-a', encapsulation: { type: 'scoped' } })
      class CmpA {
        render() {
          return <slot />;
        }
      }
      @Component({
        tag: 'cmp-parent',
        encapsulation: { type: 'shadow' },
        styles: ':host { display: block; }',
      })
      class CmpParent {
        render() {
          return <cmp-a>text</cmp-a>;
        }
      }

      const { doc, root } = await newSpecPage({
        components: [CmpA, CmpParent],
        html: `<cmp-parent></cmp-parent>`,
      });

      const shadowStyles = Array.from(root.shadowRoot.querySelectorAll('style'));
      expect(shadowStyles.filter(isSlotStyle)).toHaveLength(1);
      expect(Array.from(doc.head.querySelectorAll('style')).filter(isSlotStyle)).toHaveLength(0);
    });

    it('reuses the server-rendered sheet during hydration', async () => {
      @Component({ tag: 'cmp-a', encapsulation: { type: 'scoped' } })
      class CmpA {
        render() {
          return <slot />;
        }
      }

      const page = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a></cmp-a>`,
        hydrateClientSide: true,
        flushQueue: false,
      });
      const serverStyle = page.doc.createElement('style');
      serverStyle.setAttribute('sty-id', 'slot_fb');
      serverStyle.textContent = 'server-rendered-slot-style';
      page.doc.head.append(serverStyle);

      await page.waitForChanges();

      const styles = Array.from(page.doc.head.querySelectorAll('style'));
      expect(styles.filter(isSlotStyle)).toHaveLength(0);
      expect(page.doc.head.querySelectorAll('style[sty-id="slot_fb"]')).toHaveLength(1);
    });
  });

  it('updates an existing style during HMR', async () => {
    @Component({
      tag: 'cmp-a',
      styles: 'cmp-a { color: red; }',
    })
    class CmpA {
      render() {
        return `innertext`;
      }
    }

    const page = await newSpecPage({
      components: [CmpA],
      html: `<cmp-a></cmp-a>`,
    });
    const style = page.doc.head.querySelector('style');
    style.setAttribute('sty-id', 'sc-cmp-a');
    page.build.hotModuleReplacement = true;
    page.styles.set('sc-cmp-a', 'hmr-updated-style');

    addStyle(page.doc, getHostRef(page.root).$cmpMeta$);

    expect(style.textContent).toBe('hmr-updated-style');
  });

  it('get style string', async () => {
    @Component({
      tag: 'cmp-a',
      styles: `
        div {
          color: red;
        }
      `,
    })
    class CmpA {
      render() {
        return `innertext`;
      }
    }

    const { root, styles } = await newSpecPage({
      components: [CmpA],
      includeAnnotations: true,
      html: `<cmp-a></cmp-a>`,
    });

    expect(root).toHaveClass('hydrated');
    expect(styles.get('sc-cmp-a')).toContain(`color: red;`);
  });

  it('applies the nonce value to the head style tags', async () => {
    @Component({
      tag: 'cmp-a',
      styles: `
        div {
          color: red;
        }
      `,
    })
    class CmpA {
      render() {
        return `innertext`;
      }
    }

    const { doc } = await newSpecPage({
      components: [CmpA],
      includeAnnotations: true,
      html: `<cmp-a></cmp-a>`,
      platform: {
        $nonce$: '1234',
      },
    });

    const headStyles = doc.head.querySelectorAll('style');
    expect(headStyles).toHaveLength(2);
    expect(headStyles[0].textContent).toContain('color: red;');
    headStyles.forEach((style) => expect(style.getAttribute('nonce')).toBe('1234'));
  });

  describe('mode', () => {
    it('md mode', async () => {
      setMode(() => 'md');
      @Component({
        tag: 'cmp-a',
        styles: {
          ios: `:host { color: black }`,
          md: `:host { color: red }`,
        },
      })
      class CmpA {
        render() {
          return `Hola`;
        }
      }

      const { root, styles } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a></cmp-a>`,
      });

      expect(styles.get('sc-cmp-a-md')).toEqual(':host { color: red }');
      expect(getMode(root)).toEqual('md');
    });

    it('ios mode', async () => {
      setMode(() => 'ios');
      @Component({
        tag: 'cmp-a',
        styles: {
          ios: `:host { color: black };`,
          md: `:host { color: red };`,
        },
      })
      class CmpA {
        render() {
          return `Hola`;
        }
      }
      const { root, styles } = await newSpecPage({
        components: [CmpA],
        html: `<cmp-a></cmp-a>`,
      });

      expect(styles.get('sc-cmp-a-ios')).toEqual(':host { color: black };');
      expect(getMode(root)).toEqual('ios');
    });
  });
});
