import { CarData } from '../car-list/car-data';

const vento = new CarData('VW', 'Vento', 2024);
const beetle = new CarData('VW', 'Beetle', 2023);

// @ts-ignore may not be existing when project hasn't been built
type HydrateModule = typeof import('../../hydrate');
let renderToString: HydrateModule['renderToString'];

describe('renderToString', () => {
  beforeAll(async () => {
    // @ts-ignore may not be existing when project hasn't been built
    const mod = await import('../../hydrate');
    renderToString = mod.renderToString;
  });

  it('allows to hydrate whole HTML page', async () => {
    const { html } = await renderToString(
      `<html>
      <head>
        <link rel="stylesheet" href="whatever.css" >
      </head>

      <body>
        <div class="__next">
          <main>
            <car-list cars=${JSON.stringify([vento, beetle])}></car-list>
          </main>
        </div>

        <script type="module">
            import { defineCustomElements } from "./static/loader/index.js";
            defineCustomElements().catch(console.error);
        </script>
      </body>
      </html>`,
      { fullDocument: true, serializeShadowRoot: false },
    );

    /**
     * starts with a DocType and HTML tag
     */
    expect(html.startsWith('<!doctype html><html ')).toBeTruthy();
    /**
     * renders hydration styles and custom link tag within the head tag
     */
    expect(html).toContain(
      '}</style> <link rel="stylesheet" href="whatever.css"> </head> <body> <div class="__next"> <main> <car-list',
    );
  });

  it('puts style after preconnect links in the head tag', async () => {
    const { html } = await renderToString(
      `<html>
      <head>
        <link rel="preconnect" href="https://some-url.com" />
        <style>
          .myComponent {
            display: none;
          }
        </style>
      </head>

      <body>
        <div class="__next">
          <main>
            <scoped-car-list cars=${JSON.stringify([vento, beetle])}></scoped-car-list>
          </main>
        </div>

        <script type="module">
            import { defineCustomElements } from "./static/loader/index.js";
            defineCustomElements().catch(console.error);
        </script>
      </body>
      </html>`,
      { fullDocument: true, serializeShadowRoot: false },
    );

    /**
     * expect the scoped component styles to be injected after the preconnect link
     */
    expect(html).toContain(
      '<link rel="preconnect" href="https://some-url.com"><style sty-id="sc-scoped-car-list">.sc-scoped-car-list-h',
    );
    /**
     * expect the custom style tag to be last in the head tag
     */
    expect(html.replaceAll(/\n[ ]*/g, '')).toContain(
      `.selected.sc-scoped-car-list{font-weight:bold;background:rgb(255, 255, 210)}</style> <style>.myComponent {display: none;}</style> </head> <body>`,
    );
  });

  it('puts styles before any custom styles', async () => {
    const { html } = await renderToString(
      `<html>
      <head>
        <style>
          .myComponent {
            display: none;
          }
        </style>
      </head>

      <body>
        <div class="__next">
          <main>
            <scoped-car-list cars=${JSON.stringify([vento, beetle])}></scoped-car-list>
          </main>
        </div>

        <script type="module">
            import { defineCustomElements } from "./static/loader/index.js";
            defineCustomElements().catch(console.error);
        </script>
      </body>
      </html>`,
      { fullDocument: true, serializeShadowRoot: false },
    );

    /**
     * expect the scoped component styles to be injected before custom styles
     */
    expect(html.replaceAll(/\n[ ]*/g, '')).toContain(
      '.selected.sc-scoped-car-list{font-weight:bold;background:rgb(255, 255, 210)}</style><style class="vjs-styles-defaults">.video-js {width: 300px;height: 150px;}.vjs-fluid:not(.vjs-audio-only-mode) {padding-top: 56.25%}</style> <style>.myComponent {display: none;}</style> </head>',
    );
  });

  it('allows to hydrate whole HTML page with using a scoped component', async () => {
    const { html } = await renderToString(
      `<html>
      <head>
        <link rel="stylesheet" href="whatever.css" >
      </head>

      <body>
        <div class="__next">
          <main>
            <scoped-car-list cars=${JSON.stringify([vento, beetle])}></scoped-car-list>
          </main>
        </div>

        <script type="module">
            import { defineCustomElements } from "./static/loader/index.js";
            defineCustomElements().catch(console.error);
        </script>
      </body>
      </html>`,
      { fullDocument: true, serializeShadowRoot: false },
    );
    /**
     * starts with a DocType and HTML tag
     */
    expect(html.startsWith('<!doctype html><html ')).toBeTruthy();
    /**
     * renders hydration styles and custom link tag within the head tag
     */
    expect(html.replaceAll(/\n[ ]*/g, '')).toContain(
      '<head><meta charset="utf-8"><style sty-id="sc-scoped-car-list">.sc-scoped-car-list-h{display:block;margin:10px;padding:10px;border:1px solid blue}ul.sc-scoped-car-list{display:block;margin:0;padding:0}li.sc-scoped-car-list{list-style:none;margin:0;padding:20px}.selected.sc-scoped-car-list{font-weight:bold;background:rgb(255, 255, 210)}</style><style class="vjs-styles-defaults">.video-js {width: 300px;height: 150px;}.vjs-fluid:not(.vjs-audio-only-mode) {padding-top: 56.25%}</style> <link rel="stylesheet" href="whatever.css"> </head>',
    );
  });

  it('populates style information even if we do not render the whole document', async () => {
    const { styles } = await renderToString(
      `<scoped-car-list cars=${JSON.stringify([vento, beetle])}></scoped-car-list>`,
    );
    expect(styles.length).toBe(2);
    expect(styles[0].id).toBe('sc-scoped-car-list');
    expect(styles[0].content).toContain('.sc-scoped-car-list-h{display:block;');
    expect(styles[1].content).toContain('.video-js {');
  });

  it('keeps leading script, style and link tags of a fragment in place', async () => {
    const { html, styles } = await renderToString(
      `<script>window.initFragment();</script><style>.fragment{color:red}</style><link rel="stylesheet" href="fragment.css"><scoped-car-list cars=${JSON.stringify([vento, beetle])}></scoped-car-list>`,
      { fullDocument: false, serializeShadowRoot: false, prettyHtml: false },
    );
    expect(html).toMatch(
      /^<script>window\.initFragment\(\);<\/script><style>\.fragment\{color:red\}<\/style><link rel="stylesheet" href="fragment\.css"><scoped-car-list /,
    );
    // the fragment's own style is in the html, not returned as a component style
    expect(styles.some((style: { content?: string }) => style.content?.includes('.fragment{'))).toBe(false);
    expect(styles.some((style: { id?: string }) => style.id === 'sc-scoped-car-list')).toBe(true);
  });

  it('only renders the body of a full document when fullDocument is false', async () => {
    const { html } = await renderToString(
      `<!doctype html><html><head><style>.head-style{color:red}</style></head><body><div>body content</div></body></html>`,
      { fullDocument: false, prettyHtml: false },
    );
    expect(html).not.toContain('head-style');
    expect(html).toContain('<div>body content</div>');
  });

  it('keeps element identity when rendering a fragment', async () => {
    let shadowHostIsElement: boolean | undefined;
    await renderToString('<dsd-listen-cmp></dsd-listen-cmp>', {
      fullDocument: false,
      serializeShadowRoot: true,
      afterHydrate(document: Document) {
        const elm = document.querySelector('dsd-listen-cmp');
        shadowHostIsElement = elm.shadowRoot?.host === elm;
      },
    });
    expect(shadowHostIsElement).toBe(true);
  });
});
