import { describe, expect, it } from 'vitest';

import { MockDocument } from '../document';

// The Stencil runtime replaces `childNodes` on non-shadow slot hosts with a getter returning a filtered copy.
function patchChildNodes(elm: any) {
  Object.defineProperty(elm, 'childNodes', {
    get() {
      return Array.from(this._childNodes as any[]).filter((n) => !n.hidden);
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
    expect(host.childNodes.map((n: any) => n.nodeName)).toEqual(['A', 'C', 'B']);
    expect(a.nextSibling).toBe(c);
    expect(b.previousSibling).toBe(c);
    host.removeChild(c);
    expect(host.childNodes.map((n: any) => n.nodeName)).toEqual(['A', 'B']);
    expect(host.outerHTML).toBe('<my-host><a></a><b></b></my-host>');
  });
});
