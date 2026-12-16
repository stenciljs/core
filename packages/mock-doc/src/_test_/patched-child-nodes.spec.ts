import { describe, expect, it } from 'vitest';

import { MockDocument } from '../document';
import { MockElement, MockNode, MockTextNode } from '../node';
import { createWindow } from '../window';

// Nodes the component rendered itself; hidden from the patched accessors.
const templateNodes = new WeakSet<MockNode>();

const tpl = <T extends MockNode>(node: T) => {
  templateNodes.add(node);
  return node;
};

// The Stencil runtime replaces `childNodes` / `children` on non-shadow slot hosts with getters
// returning only the slotted nodes.
function patchChildNodes(elm: MockNode) {
  Object.defineProperty(elm, 'childNodes', {
    get(this: MockNode) {
      return this._childNodes.filter((n) => !templateNodes.has(n));
    },
  });
  Object.defineProperty(elm, 'children', {
    get(this: MockNode) {
      return this.childNodes.filter((n): n is MockElement => n.nodeType === 1);
    },
  });
}

describe('mutations when childNodes is patched', () => {
  it('appendChild / insertBefore / removeChild mutate the real list', () => {
    const doc = new MockDocument();
    const host = doc.createElement('my-host');
    doc.body.appendChild(host);
    patchChildNodes(host);
    const a = doc.createElement('a');
    const b = doc.createElement('b');
    const c = doc.createElement('c');
    host.appendChild(c);
    host.insertBefore(a, c);
    host.insertBefore(b, null);
    expect(host._childNodes.map((n) => n.nodeName)).toEqual(['A', 'C', 'B']);
    expect(a.nextSibling).toBe(c);
    expect(b.previousSibling).toBe(c);
    host.removeChild(c);
    expect(host._childNodes.map((n) => n.nodeName)).toEqual(['A', 'B']);
    expect(host.outerHTML).toBe('<my-host><a></a><b></b></my-host>');
  });
});

describe('internal traversals when childNodes is patched', () => {
  function setup() {
    const doc = new MockDocument();
    const host = doc.createElement('my-host');
    const before = tpl(doc.createElement('header'));
    const slotted = doc.createElement('span');
    const after = tpl(doc.createElement('footer'));
    const inner = doc.createElement('b');
    inner.id = 'inner';
    inner.className = 'inner';
    after.appendChild(inner);
    host.append(before, slotted, after);
    doc.body.appendChild(host);
    patchChildNodes(host);
    return { doc, host, before, slotted, after, inner };
  }

  it('connects / disconnects custom elements inside template nodes', () => {
    const win = createWindow();
    const doc = win.document as unknown as MockDocument;
    const log: string[] = [];
    win.customElements.define(
      'my-inner',
      class extends win.HTMLElement {
        connectedCallback() {
          log.push('connected');
        }
        disconnectedCallback() {
          log.push('disconnected');
        }
      },
    );
    const host = doc.createElement('my-host');
    host.appendChild(tpl(doc.createElement('my-inner')));
    patchChildNodes(host);
    doc.body.appendChild(host);
    expect(log).toEqual(['connected']);
    host.remove();
    expect(log).toEqual(['connected', 'disconnected']);
  });

  it('nextElementSibling / previousElementSibling read the real list', () => {
    const { before, slotted, after } = setup();
    expect(before.nextElementSibling).toBe(slotted);
    expect(after.previousElementSibling).toBe(slotted);
    expect(slotted.nextElementSibling).toBe(after);
    expect(slotted.previousElementSibling).toBe(before);
  });

  it('getElementById / getElementsByClassName / getElementsByTagName reach template subtrees', () => {
    const { doc, host, inner } = setup();
    expect(doc.getElementById('inner')).toBe(inner);
    expect(host.getElementsByClassName('inner')).toEqual([inner]);
    expect(doc.getElementsByTagName('b')).toEqual([inner]);
  });

  it('contains / compareDocumentPosition read the real list', () => {
    const { host, before, slotted, inner } = setup();
    expect(host.contains(inner)).toBe(true);
    expect(before.compareDocumentPosition(slotted)).toBe(4); // FOLLOWING;
    expect(slotted.compareDocumentPosition(before)).toBe(2); // PRECEDING;
  });

  it('wholeText includes template text siblings', () => {
    const doc = new MockDocument();
    const host = doc.createElement('my-host');
    const a = tpl(new MockTextNode(doc, 'a'));
    const b = new MockTextNode(doc, 'b');
    host.append(a, b);
    patchChildNodes(host);
    expect(b.wholeText).toBe('ab');
  });

  it('setOwnerDocument reaches template nodes', () => {
    const { doc, host, inner } = setup();
    const doc2 = new MockDocument();
    host.remove();
    const body = doc.createElement('body');
    body.appendChild(host);
    doc2.body = body;
    expect(inner.ownerDocument).toBe(doc2);
  });

  it('innerHTML / textContent setters clear the real list', () => {
    const { host } = setup();
    host.innerHTML = 'x';
    expect(host._childNodes.map((n) => n.nodeValue)).toEqual(['x']);
    const { host: host2 } = setup();
    host2.textContent = 'y';
    expect(host2._childNodes.map((n) => n.nodeValue)).toEqual(['y']);
  });

  it('cloneNode(true) copies template nodes', () => {
    const { doc, host } = setup();
    expect(host.cloneNode(true).outerHTML).toBe(
      '<my-host><header></header><span></span><footer><b id="inner" class="inner"></b></footer></my-host>',
    );
    const frag = doc.createDocumentFragment();
    frag.append(tpl(doc.createElement('i')), doc.createElement('u'));
    patchChildNodes(frag);
    expect(frag.cloneNode(true)._childNodes.map((n) => n.nodeName)).toEqual(['I', 'U']);
  });
});

describe('custom element upgrade', () => {
  it('moves every child into the upgraded element', () => {
    const win = createWindow();
    const doc = win.document as unknown as MockDocument;
    doc.body.innerHTML = '<late-cmp><a></a><b></b><c></c></late-cmp>';
    win.customElements.define('late-cmp', class extends win.HTMLElement {});
    const upgraded = doc.querySelector('late-cmp');
    expect(upgraded._childNodes.map((n) => n.nodeName)).toEqual(['A', 'B', 'C']);
  });
});
