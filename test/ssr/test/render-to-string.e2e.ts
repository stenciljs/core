import { expect } from '@playwright/test';
import { test } from '@stencil/playwright';

import { CarData } from '../src/components/car-list/car-data';

const vento = new CarData('VW', 'Vento', 2024);
const beetle = new CarData('VW', 'Beetle', 2023);

async function readableToString(stream: ReadableStream<string>): Promise<string> {
  const reader = stream.getReader();
  let result = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      result += value;
    }
  } finally {
    reader.releaseLock();
  }
  return result;
}

// @ts-ignore may not be existing when project hasn't been built
type HydrateModule = typeof import('../dist/ssr/index.js');
let renderToString: HydrateModule['renderToString'];
let streamToString: HydrateModule['streamToString'];
let resetSsrDocData: HydrateModule['resetSsrDocData'];

test.describe('renderToString API', () => {
  test.beforeEach(async () => {
    // @ts-ignore may not be existing when project hasn't been built
    const mod = await import('../dist/ssr/index.js');
    renderToString = mod.renderToString;
    streamToString = mod.streamToString;
    resetSsrDocData = mod.resetSsrDocData;
    resetSsrDocData();
  });

  test('resolves to a Promise<SsrResults> by default', async () => {
    const renderedString = renderToString('<div>Hello World</div>');
    expect(typeof renderedString.then).toBe('function');
    renderedString.then((result) => result.html);
  });

  test('can render a simple dom node', async () => {
    const { html } = await renderToString('<div>Hello World</div>');
    expect(html).toContain('<body><div>Hello World</div></body>');
  });

  test('can render a simple dom node (stream)', async () => {
    const input = '<div>Hello World</div>';
    const renderedHTML = '<body><div>Hello World</div></body>';
    expect(await readableToString(streamToString(input))).toContain(renderedHTML);
  });

  test('only returns the element if we render to DSD with fullDocument: false', async () => {
    const { html } = await renderToString('<div>Hello World</div>', {
      serializeShadowRoot: true,
      fullDocument: false,
    });
    expect(html).toBe('<div>Hello World</div>');
  });

  test('can render a simple shadow component', async () => {
    const { html } = await renderToString('<another-car-detail></another-car-detail>', {
      serializeShadowRoot: true,
      fullDocument: false,
      prettyHtml: true,
      clientSsrAnnotations: false,
    });
    expect(html).toMatchSnapshot();
  });

  test.describe('hydration ids', () => {
    const page = () =>
      `<another-car-list cars='${JSON.stringify([vento, beetle])}'></another-car-list>`;
    const hostIds = (html: string | null) =>
      [...(html || '').matchAll(/\ss-id="(\d+)"/g)].map((m) => Number(m[1]));

    test('full-document renders start from 1 every time, without a reset', async () => {
      const first = await renderToString(page(), { buildId: 'fixed' });
      const second = await renderToString(page(), { buildId: 'fixed' });
      expect(hostIds(first.html)[0]).toBe(1);
      expect(second.html).toBe(first.html);
    });

    test('concurrent full-document renders each get their own ids', async () => {
      const results = await Promise.all(
        Array.from({ length: 5 }, () => renderToString(page(), { buildId: 'fixed' })),
      );
      const expected = hostIds(results[0].html);
      expect(new Set(expected).size).toBe(expected.length);
      for (const { html } of results) {
        expect(html).toBe(results[0].html);
      }
    });

    test('fragment renders keep counting across calls until resetSsrDocData()', async () => {
      const fragment = async () =>
        hostIds((await renderToString(page(), { fullDocument: false })).html);
      const a = await fragment();
      const b = await fragment();
      // fragments of one page must not collide
      expect(Math.min(...b)).toBeGreaterThan(Math.max(...a));
      // a full-document render in between doesn't disturb the sequence
      await renderToString(page());
      const c = await fragment();
      expect(Math.min(...c)).toBeGreaterThan(Math.max(...b));

      resetSsrDocData();
      expect(await fragment()).toEqual(a);
    });
  });

  test('can render nested components', async () => {
    const { html } = await renderToString(
      `<another-car-list cars='${JSON.stringify([vento, beetle])}'></another-car-list>`,
      {
        serializeShadowRoot: true,
        fullDocument: false,
        prettyHtml: true,
        clientSsrAnnotations: false,
      },
    );
    expect(html).toMatchSnapshot();
    expect(html).toContain('2024 VW Vento');
    expect(html).toContain('2023 VW Beetle');
  });

  test('can render a scoped component within a shadow component', async () => {
    const { html } = await renderToString(
      `<car-list cars='${JSON.stringify([vento, beetle])}'></car-list>`,
      {
        serializeShadowRoot: true,
        fullDocument: false,
        clientSsrAnnotations: false,
      },
    );
    expect(html).toMatchSnapshot();
    expect(html).toContain(
      `<car-detail custom-hydrate-flag=""><!----><section>2024 VW Vento</section></car-detail>`,
    );
  });

  test('can render a scoped component within a shadow component (stream)', async () => {
    const input = `<car-list cars=${JSON.stringify([vento, beetle])}></car-list>`;
    const opts = {
      serializeShadowRoot: true,
      fullDocument: false,
      clientSsrAnnotations: false,
    };

    const result = await readableToString(streamToString(input, opts));
    expect(result).toContain(
      '<car-detail custom-hydrate-flag=""><!----><section>2024 VW Vento</section></car-detail>',
    );
  });

  test('does not render a shadow component if serializeShadowRoot is false', async () => {
    const { html } = await renderToString('<another-car-detail></another-car-detail>', {
      serializeShadowRoot: false,
      fullDocument: false,
      clientSsrAnnotations: false,
    });
    expect(html).toBe('<another-car-detail custom-hydrate-flag=""><!----></another-car-detail>');
  });

  test('does not render a shadow component but its light dom', async () => {
    const { html } = await renderToString('<cmp-with-slot>Hello World</cmp-with-slot>', {
      serializeShadowRoot: false,
      fullDocument: false,
      clientSsrAnnotations: false,
    });
    expect(html).toBe('<cmp-with-slot custom-hydrate-flag=""><!---->Hello World</cmp-with-slot>');
  });

  for (const tag of ['shadow-child', 'non-shadow-child']) {
    test(`keeps a template slotted into ${tag}`, async () => {
      const { html } = await renderToString(
        `<${tag}><template id="a"></template><template id="b"><i>c</i></template></${tag}>`,
        { fullDocument: false },
      );
      expect(html).toContain('<template id="a"');
      expect(html).toMatch(/<template id="b"[^>]*><i>c<\/i><\/template>/);
    });
  }

  test('does not render the shadow root twice', async () => {
    const { html } = await renderToString(
      `
      <nested-cmp-parent>
        <nested-child-cmp custom-hydrate-flag="" s-id="3">
          <template shadowrootmode="open">
            <div c-id="3.0.0.0" class="some-other-class">
              <slot c-id="3.1.1.0"></slot>
            </div>
          </template>
          <!--r.3-->
          Hello World
        </nested-child-cmp>
      </nested-cmp-parent>
    `,
      {
        fullDocument: false,
        prettyHtml: true,
      },
    );
    expect(html).toMatchSnapshot();
  });

  test('checks perf when loading lots of the same component', async () => {
    const startDsd = performance.now();

    await renderToString(
      Array(50)
        .fill(0)
        .map((_, i) => `<ssr-shadow-cmp>Value ${i}</ssr-shadow-cmp>`)
        .join(''),
      {
        fullDocument: true,
        serializeShadowRoot: 'declarative-shadow-dom',
        constrainTimeouts: false,
      },
    );

    const dsdRenderTime = performance.now() - startDsd;
    expect(dsdRenderTime).toBeLessThan(500);

    const startScoped = performance.now();

    await renderToString(
      Array(50)
        .fill(0)
        .map((_, i) => `<ssr-shadow-cmp>Value ${i}</ssr-shadow-cmp>`)
        .join(''),
      {
        fullDocument: true,
        serializeShadowRoot: 'scoped',
        constrainTimeouts: false,
      },
    );

    const scopedRenderTime = performance.now() - startScoped;
    expect(scopedRenderTime).toBeLessThan(500);
  });

  test.describe('closed shadow DOM', () => {
    test('can render a component with closed shadow DOM', async () => {
      const { html } = await renderToString('<shadow-closed></shadow-closed>', {
        serializeShadowRoot: true,
        fullDocument: false,
        prettyHtml: true,
        clientSsrAnnotations: false,
      });
      expect(html).toMatchSnapshot();
      expect(html).toContain('Closed Shadow DOM Content');
    });

    test('closed shadow DOM includes styles in serialized output', async () => {
      const { html } = await renderToString('<shadow-closed></shadow-closed>', {
        serializeShadowRoot: true,
        fullDocument: false,
        clientSsrAnnotations: false,
      });
      expect(html).toContain('border: 3px solid purple');
      expect(html).toContain('background: rgb(128, 0, 128)');
    });

    test('closed shadow DOM renders slot content correctly', async () => {
      const { html } = await renderToString(
        '<shadow-closed><span>Custom slotted content</span></shadow-closed>',
        {
          serializeShadowRoot: true,
          fullDocument: false,
          prettyHtml: true,
          clientSsrAnnotations: false,
        },
      );
      expect(html).toMatchSnapshot();
      expect(html).toContain('Custom slotted content');
    });

    test('closed shadow DOM renders fallback slot content when no slot provided', async () => {
      const { html } = await renderToString('<shadow-closed></shadow-closed>', {
        serializeShadowRoot: true,
        fullDocument: false,
        clientSsrAnnotations: false,
      });
      expect(html).toContain('Fallback slot content');
      // the host's inlined `<style>` isn't slotted content, so it doesn't hide the fallback
      expect(html).toMatch(/<slot-fb(?![^>]*hidden)[^>]*>/);
    });

    test('closed shadow DOM works with stream rendering', async () => {
      const result = await readableToString(
        streamToString('<shadow-closed></shadow-closed>', {
          serializeShadowRoot: true,
          fullDocument: false,
          clientSsrAnnotations: false,
        }),
      );
      expect(result).toContain('Closed Shadow DOM Content');
      expect(result).toContain('border: 3px solid purple');
    });
  });

  test.describe('fragments', () => {
    test('keeps leading script, style and link tags of a fragment in place', async () => {
      const { html, styles } = await renderToString(
        `<script>window.initFragment();</script><style>.fragment{color:red}</style><link rel="stylesheet" href="fragment.css"><scoped-car-list cars=${JSON.stringify([vento, beetle])}></scoped-car-list>`,
        { fullDocument: false, serializeShadowRoot: false, prettyHtml: false },
      );
      expect(html).toContain(
        '<script>window.initFragment();</script><style>.fragment{color:red}</style><link rel="stylesheet" href="fragment.css"><scoped-car-list ',
      );
      // the fragment's own style is in the html, not returned as a component style
      expect(
        styles.some((style: { content?: string }) => style.content?.includes('.fragment{')),
      ).toBe(false);
    });

    test('only renders the body of a full document when fullDocument is false', async () => {
      const { html } = await renderToString(
        `<!doctype html><html><head><style>.head-style{color:red}</style></head><body><div>body content</div></body></html>`,
        { fullDocument: false, prettyHtml: false },
      );
      expect(html).not.toContain('head-style');
      expect(html).toContain('<div>body content</div>');
    });

    test('keeps element identity when rendering a fragment', async () => {
      let shadowHostIsElement: boolean | undefined;
      await renderToString('<dsd-listen-cmp></dsd-listen-cmp>', {
        fullDocument: false,
        serializeShadowRoot: true,
        afterSsr(document: Document) {
          const elm = document.querySelector('dsd-listen-cmp')!;
          shadowHostIsElement = elm.shadowRoot?.host === elm;
        },
      });
      expect(shadowHostIsElement).toBe(true);
    });

    test('retargets a composed lifecycle event to the shadow host during server rendering', async () => {
      const { html, diagnostics } = await renderToString('<dsd-listen-cmp></dsd-listen-cmp>', {
        beforeSsr(document: Document) {
          const host = document.querySelector('dsd-listen-cmp')!;
          host.addEventListener('slot-ready', (event: Event) => {
            host.setAttribute('data-from-host', String(event.target === host));
            host.setAttribute('data-source', (event.composedPath()[0] as Element).localName);
          });
        },
        clientSsrAnnotations: false,
        fullDocument: false,
        serializeShadowRoot: true,
      });
      expect(diagnostics).toEqual([]);
      expect(html).toContain('data-from-host="true"');
      expect(html).toContain('data-source="slot"');
    });
  });
});
