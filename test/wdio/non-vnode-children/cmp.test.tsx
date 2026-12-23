/// <reference types="../dist/components.d.ts" />
import { render } from '@wdio/browser-runner/stencil';
import { $, expect } from '@wdio/globals';

import { renderToString, serializeProperty } from '../hydrate/index.mjs';

// a plain object with VNode fields; not made by h(), so it must not render as an element
const objectChild = () => ({
  $flags$: 0,
  $tag$: 'b',
  $text$: null as string,
  $elm$: null as any,
  $children$: null as any,
  $attrs$: { class: 'from-object' },
});

const objectValue = serializeProperty(objectChild()) as string;
const template = `<non-vnode-children value="${objectValue}"></non-vnode-children>`;

// render a text value first so the next assertion can only pass after a client update
const renderClient = async (html: string) => {
  render({ html, components: [] });
  const elm = document.querySelector('non-vnode-children') as HTMLNonVnodeChildrenElement;
  await elm.componentOnReady();
  elm.value = 'ok';
  await expect($('non-vnode-children .direct')).toHaveText('ok');
  return elm;
};

describe('non-vnode-children', () => {
  // the runtime logs each dropped child; collect the logs so the test can assert on them
  let originalConsoleError: typeof console.error;
  let errorLogs: unknown[];

  beforeEach(() => {
    originalConsoleError = console.error;
    errorLogs = [];
    console.error = (message) => errorLogs.push(message);
  });

  afterEach(() => {
    console.error = originalConsoleError;
  });

  it('renders nothing for an object prop value in the server render', async () => {
    const { html } = await renderToString(template, { fullDocument: false });
    expect(html).toContain('class="direct"');
    expect(html).toContain('class="mapped"');
    expect(html).not.toContain('<b');
    expect(html).not.toContain('from-object');
  });

  it('renders nothing for an object prop value after client hydration', async () => {
    const { html } = await renderToString(template, { fullDocument: false });
    const elm = await renderClient(html);
    errorLogs.length = 0;
    elm.setAttribute('value', objectValue);
    await expect($('non-vnode-children .direct')).toHaveText('');
    await expect($('non-vnode-children .mapped')).toExist();
    await expect($('non-vnode-children b')).not.toExist();
    expect(errorLogs).toContain('Invalid vNode child');
  });

  it('renders nothing for an object child set as a property', async () => {
    const elm = await renderClient('<non-vnode-children></non-vnode-children>');
    elm.value = objectChild();
    await expect($('non-vnode-children .direct')).toHaveText('');
    await expect($('non-vnode-children .mapped')).toExist();
    await expect($('non-vnode-children b')).not.toExist();
    expect(errorLogs).toContain('Invalid vNode child');
  });
});
