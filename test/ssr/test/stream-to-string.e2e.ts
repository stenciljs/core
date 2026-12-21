import { expect } from '@playwright/test';
import { test } from '@stencil/playwright';

// @ts-ignore may not be existing when project hasn't been built
type HydrateModule = typeof import('../dist/ssr/index.js');
let streamToString: HydrateModule['streamToString'];
let renderToString: HydrateModule['renderToString'];
let resetSsrDocData: HydrateModule['resetSsrDocData'];

const toStream = <T>(chunks: T[]) =>
  new ReadableStream<T>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(chunk));
      controller.close();
    },
  });

const split = <T extends string | Uint8Array>(input: T, size: number): T[] => {
  const chunks: T[] = [];
  for (let i = 0; i < input.length; i += size) chunks.push(input.slice(i, i + size) as T);
  return chunks;
};

const read = async (stream: ReadableStream<string>) => {
  let out = '';
  for await (const chunk of stream as unknown as AsyncIterable<string>) out += chunk;
  return out;
};

const render = (
  chunks: Array<string | Uint8Array>,
  options?: Parameters<typeof streamToString>[1],
) => read(streamToString(toStream(chunks), options));

test.describe('streamToString with a stream', () => {
  test.beforeEach(async () => {
    // @ts-ignore may not be existing when project hasn't been built
    const mod = await import('../dist/ssr/index.js');
    streamToString = mod.streamToString;
    renderToString = mod.renderToString;
    resetSsrDocData = mod.resetSsrDocData;
  });

  test('renders each top-level component and passes the markup around them through', async () => {
    const before = '<!doctype html><html><head><title>t</title></head><body><p>before</p>';
    const script = '<script>const s = "<cmp-dsd></cmp-dsd>";</script>';
    const after = '<p>after</p></body></html>';
    const out = await render([before, '<cmp-dsd initial-counter="3"></cmp-dsd>', script, after]);

    expect(out.startsWith(before)).toBe(true);
    expect(out.endsWith(script + after)).toBe(true);
    expect(out).toContain('<template shadowrootmode="open">');
    expect(out).toContain('Count me: 3!');
  });

  test('renders a component as the full-document render does', async () => {
    const cmp = '<cmp-dsd initial-counter="3"></cmp-dsd>';
    resetSsrDocData();
    const { html } = await renderToString(cmp, { fullDocument: false });
    expect(await render([cmp])).toBe(html);
  });

  test('gives the same output however the input is chunked', async () => {
    const page =
      '<html><body><main data-theme="dark"><p>héllo 👋</p>' +
      '<cmp-dsd initial-counter="1"></cmp-dsd><stream-context-cmp></stream-context-cmp>' +
      '<non-shadow-child><b>slotted</b></non-shadow-child></main></body></html>';
    // components completed by the same chunk render together, and their new styles go before the
    // first of them, so only where styles land depends on chunking
    const STYLE = /<style[^>]*>[^<]*<\/style>/g;
    const normalize = (html: string) => ({
      markup: html.replace(STYLE, ''),
      styles: html.match(STYLE)?.sort(),
    });
    const whole = normalize(await render([page]));
    const bytes = new TextEncoder().encode(page);
    for (const size of [1, 2, 5, 13]) {
      expect(normalize(await render(split(page, size))), `${size} chars`).toEqual(whole);
      expect(normalize(await render(split(bytes, size))), `${size} bytes`).toEqual(whole);
    }
  });

  test('numbers hydration ids across the whole stream', async () => {
    const out = await render(['<cmp-dsd></cmp-dsd>', '<div>', '<cmp-dsd></cmp-dsd>', '</div>']);
    expect(out.match(/s-id="\d+"/g)).toEqual(['s-id="1"', 's-id="2"']);
  });

  test('renders a component inside the elements it is nested in', async () => {
    const out = await render([
      '<html lang="fr"><body><div data-theme="dark">',
      '<stream-context-cmp></stream-context-cmp>',
      '</div></body></html>',
    ]);
    expect(out).toContain('theme: dark, lang: fr');
    expect(out).toMatch(/^<html lang="fr"><body><div data-theme="dark"><stream-context-cmp[^>]*>/);
  });

  test("sends a scoped component's styles once", async () => {
    const out = await render([
      '<non-shadow-child></non-shadow-child>',
      '<p>between</p>',
      '<non-shadow-child></non-shadow-child>',
    ]);
    expect(out.match(/<style /g)).toHaveLength(1);
    expect(out.indexOf('<style ')).toBeLessThan(out.indexOf('<non-shadow-child'));
  });

  test('passes a component the parser moves out of its parent through unrendered', async () => {
    const page = '<table><tr><cmp-dsd initial-counter="3"></cmp-dsd></tr></table>';
    expect(await render([page])).toBe(page);
  });

  test('reports the results of each render to `onResults`', async () => {
    const results: Array<{ html: string | null; errors: string[]; components: string[] }> = [];
    const out = await render(
      [
        '<render-ok-cmp label="a"></render-ok-cmp><render-throw-cmp></render-throw-cmp>',
        '<p>between</p>',
        '<render-ok-cmp label="b"></render-ok-cmp>',
      ],
      {
        onResults: (r) =>
          results.push({
            html: r.html,
            errors: r.diagnostics.filter((d) => d.level === 'error').map((d) => d.messageText),
            components: r.components.map((c) => c.tag).sort(),
          }),
      },
    );

    // one render per chunk that completes a component
    expect(results).toHaveLength(2);
    expect(results.map((r) => r.html)).toEqual([null, null]);
    expect(results[0].components).toEqual(['render-ok-cmp', 'render-throw-cmp']);
    expect(results[0].errors.some((m) => m.includes("reading 'name'"))).toBe(true);
    expect(results[1]).toEqual({ html: null, errors: [], components: ['render-ok-cmp'] });
    expect(out).toContain('<p>between</p>');
  });

  test('reports the whole render to `onResults` given a string', async () => {
    const results: Array<string | null> = [];
    const out = await read(
      streamToString('<render-ok-cmp label="a"></render-ok-cmp>', {
        onResults: (r) => results.push(r.html),
      }),
    );
    expect(results).toEqual([out]);
  });

  test('passes excluded components through unrendered', async () => {
    const cmp = '<cmp-dsd initial-counter="3"></cmp-dsd>';
    expect(await render([cmp], { excludeComponents: ['cmp-dsd'] })).toBe(cmp);
  });
});
