import { getEventListeners } from 'events';

import { MockDocument } from '../document';
import { MockEvent, resetEventListeners } from '../event';
import { MockElement } from '../node';
import { MockWindow } from '../window';

describe('event', () => {
  let win: MockWindow;
  beforeEach(() => {
    win = new MockWindow();
  });

  it('Event() requires type', () => {
    expect(() => {
      // @ts-ignore checking that it throws when not supplied required args
      new win.Event();
    }).toThrow();
  });

  it('Event(type)', () => {
    const ev = new win.Event('click');
    expect(ev.bubbles).toBe(false);
    expect(ev.cancelBubble).toBe(false);
    expect(ev.cancelable).toBe(false);
    expect(ev.composed).toBe(false);
    expect(ev.currentTarget).toBe(null);
    expect(ev.defaultPrevented).toBe(false);
    expect(ev.srcElement).toBe(null);
    expect(ev.target).toBe(null);
    expect(typeof ev.timeStamp).toBe('number');
    expect(ev.type).toBe('click');
  });

  it('Event(type, eventInitDict)', () => {
    const eventInitDict = {
      bubbles: true,
      composed: true,
    };
    const ev = new win.Event('click', eventInitDict);
    expect(ev.bubbles).toBe(true);
    expect(ev.cancelBubble).toBe(false);
    expect(ev.cancelable).toBe(false);
    expect(ev.composed).toBe(true);
    expect(ev.currentTarget).toBe(null);
    expect(ev.defaultPrevented).toBe(false);
    expect(ev.srcElement).toBe(null);
    expect(ev.target).toBe(null);
    expect(typeof ev.timeStamp).toBe('number');
    expect(ev.type).toBe('click');
  });

  it('CustomEvent() requires type', () => {
    expect(() => {
      // @ts-ignore checking that it throws when not supplied required args
      new win.CustomEvent();
    }).toThrow();
  });

  it('CustomEvent(type)', () => {
    const ev = new win.CustomEvent('click');
    expect(ev.bubbles).toBe(false);
    expect(ev.cancelBubble).toBe(false);
    expect(ev.cancelable).toBe(false);
    expect(ev.composed).toBe(false);
    expect(ev.currentTarget).toBe(null);
    expect(ev.defaultPrevented).toBe(false);
    expect(ev.srcElement).toBe(null);
    expect(ev.target).toBe(null);
    expect(typeof ev.timeStamp).toBe('number');
    expect(ev.type).toBe('click');
    expect(ev.detail).toBe(null);
  });

  it('CustomEvent(type, eventInitDict)', () => {
    const eventInitDict = {
      bubbles: true,
      composed: true,
      detail: 88,
    };
    const ev = new win.CustomEvent('click', eventInitDict);
    expect(ev.bubbles).toBe(true);
    expect(ev.cancelBubble).toBe(false);
    expect(ev.cancelable).toBe(false);
    expect(ev.composed).toBe(true);
    expect(ev.currentTarget).toBe(null);
    expect(ev.defaultPrevented).toBe(false);
    expect(ev.srcElement).toBe(null);
    expect(ev.target).toBe(null);
    expect(typeof ev.timeStamp).toBe('number');
    expect(ev.type).toBe('click');
    expect(ev.detail).toBe(88);
  });

  it('FocusEvent() requires type', () => {
    expect(() => {
      // @ts-ignore checking that it throws when not supplied required arguments
      new win.FocusEvent();
    }).toThrow();
  });

  const focusEventTypes: ('blur' | 'focus')[] = ['blur', 'focus'];
  it.each(focusEventTypes)('creates a %s-type MockFocusEvent', (focusType) => {
    const ev = new win.FocusEvent(focusType);
    expect(ev.bubbles).toBe(false);
    expect(ev.cancelBubble).toBe(false);
    expect(ev.cancelable).toBe(false);
    expect(ev.composed).toBe(false);
    expect(ev.currentTarget).toBe(null);
    expect(ev.defaultPrevented).toBe(false);
    expect(ev.srcElement).toBe(null);
    expect(ev.target).toBe(null);
    expect(typeof ev.timeStamp).toBe('number');
    expect(ev.type).toBe(focusType);
    expect(ev.relatedTarget).toBe(null);
  });

  it('FocusEvent(type, focusEventInitDic)', () => {
    const focusEventInitDic = {
      bubbles: true,
      composed: true,
      relatedTarget: null as EventTarget | null,
    };
    const ev = new win.FocusEvent('blur', focusEventInitDic);
    expect(ev.bubbles).toBe(true);
    expect(ev.cancelBubble).toBe(false);
    expect(ev.cancelable).toBe(false);
    expect(ev.composed).toBe(true);
    expect(ev.currentTarget).toBe(null);
    expect(ev.defaultPrevented).toBe(false);
    expect(ev.srcElement).toBe(null);
    expect(ev.target).toBe(null);
    expect(typeof ev.timeStamp).toBe('number');
    expect(ev.type).toBe('blur');
    expect(ev.relatedTarget).toBe(null);
  });

  it('KeyboardEvent() requires type', () => {
    expect(() => {
      // @ts-ignore checking that it throws when not supplied required arguments
      new win.KeyboardEvent();
    }).toThrow();
  });

  it('KeyboardEvent(type)', () => {
    const ev = new win.KeyboardEvent('keyup');
    expect(ev.bubbles).toBe(false);
    expect(ev.cancelBubble).toBe(false);
    expect(ev.cancelable).toBe(false);
    expect(ev.composed).toBe(false);
    expect(ev.currentTarget).toBe(null);
    expect(ev.defaultPrevented).toBe(false);
    expect(ev.srcElement).toBe(null);
    expect(ev.target).toBe(null);
    expect(typeof ev.timeStamp).toBe('number');
    expect(ev.type).toBe('keyup');
    expect(ev.code).toBe('');
    expect(ev.key).toBe('');
    expect(ev.altKey).toBe(false);
    expect(ev.ctrlKey).toBe(false);
    expect(ev.metaKey).toBe(false);
    expect(ev.shiftKey).toBe(false);
    expect(ev.location).toBe(0);
    expect(ev.repeat).toBe(false);
  });

  it('KeyboardEvent(type, eventInitDict)', () => {
    const eventInitDict = {
      bubbles: true,
      composed: true,
      code: 'KeyA',
      key: 'A',
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: true,
      location: 0,
      repeat: true,
    };
    const ev = new win.KeyboardEvent('keyup', eventInitDict);
    expect(ev.bubbles).toBe(true);
    expect(ev.cancelBubble).toBe(false);
    expect(ev.cancelable).toBe(false);
    expect(ev.composed).toBe(true);
    expect(ev.currentTarget).toBe(null);
    expect(ev.defaultPrevented).toBe(false);
    expect(ev.srcElement).toBe(null);
    expect(ev.target).toBe(null);
    expect(typeof ev.timeStamp).toBe('number');
    expect(ev.type).toBe('keyup');
    expect(ev.code).toBe('KeyA');
    expect(ev.key).toBe('A');
    expect(ev.altKey).toBe(false);
    expect(ev.ctrlKey).toBe(false);
    expect(ev.metaKey).toBe(false);
    expect(ev.shiftKey).toBe(true);
    expect(ev.location).toBe(0);
    expect(ev.repeat).toBe(true);
  });

  it('MouseEvent() requires type', () => {
    expect(() => {
      // @ts-ignore checking that it throws when not supplied required args
      new win.MouseEvent();
    }).toThrow();
  });

  it('MouseEvent(type)', () => {
    const ev = new win.MouseEvent('onclick');
    expect(ev.bubbles).toBe(false);
    expect(ev.cancelBubble).toBe(false);
    expect(ev.cancelable).toBe(false);
    expect(ev.composed).toBe(false);
    expect(ev.currentTarget).toBe(null);
    expect(ev.defaultPrevented).toBe(false);
    expect(ev.srcElement).toBe(null);
    expect(ev.target).toBe(null);
    expect(typeof ev.timeStamp).toBe('number');
    expect(ev.type).toBe('onclick');
    expect(ev.screenX).toBe(0);
    expect(ev.screenY).toBe(0);
    expect(ev.clientX).toBe(0);
    expect(ev.clientY).toBe(0);
    expect(ev.ctrlKey).toBe(false);
    expect(ev.shiftKey).toBe(false);
    expect(ev.altKey).toBe(false);
    expect(ev.metaKey).toBe(false);
    expect(ev.button).toBe(0);
    expect(ev.buttons).toBe(0);
    expect(ev.relatedTarget).toBe(null);
  });

  it('MouseEvent(type, eventInitDict)', () => {
    const eventInitDict: MouseEventInit = {
      bubbles: true,
      composed: true,
      screenX: 99,
      screenY: 99,
      clientX: 99,
      clientY: 99,
      ctrlKey: false,
      shiftKey: true,
      altKey: false,
      metaKey: false,
      button: 0,
      buttons: 99,
      relatedTarget: null,
    };
    const ev = new win.MouseEvent('onmousedown', eventInitDict);
    expect(ev.bubbles).toBe(true);
    expect(ev.cancelBubble).toBe(false);
    expect(ev.cancelable).toBe(false);
    expect(ev.composed).toBe(true);
    expect(ev.currentTarget).toBe(null);
    expect(ev.defaultPrevented).toBe(false);
    expect(ev.srcElement).toBe(null);
    expect(ev.target).toBe(null);
    expect(typeof ev.timeStamp).toBe('number');
    expect(ev.type).toBe('onmousedown');
    expect(ev.screenX).toBe(99);
    expect(ev.screenY).toBe(99);
    expect(ev.clientX).toBe(99);
    expect(ev.clientY).toBe(99);
    expect(ev.ctrlKey).toBe(false);
    expect(ev.shiftKey).toBe(true);
    expect(ev.altKey).toBe(false);
    expect(ev.metaKey).toBe(false);
    expect(ev.button).toBe(0);
    expect(ev.buttons).toBe(99);
    expect(ev.relatedTarget).toBe(null);
  });

  describe('composedPath', () => {
    let doc: MockDocument;

    beforeEach(() => {
      doc = win.document as unknown as MockDocument;
    });

    it('returns an empty path with no target', () => {
      const event = new MockEvent('onclick', { bubbles: true });
      expect(event.composedPath()).toHaveLength(0);
    });

    it('returns the correct path for a simple div element', () => {
      const event = new MockEvent('onclick', { bubbles: true });

      const divElm = new MockElement(doc, 'div');
      divElm.textContent = 'simple div text';
      doc.body.appendChild(divElm);

      divElm.dispatchEvent(event);

      const composedPath = event.composedPath();

      expect(composedPath).toHaveLength(5);
      expect(composedPath[0]).toBe(divElm);
      expect(composedPath[1]).toBe(doc.body);
      expect(composedPath[2]).toBe(doc.documentElement);
      expect(composedPath[3]).toBe(doc);
      expect(composedPath[4]).toBe(win);
    });

    it('returns the correct path for a nested element', () => {
      const event = new MockEvent('onclick', { bubbles: true });

      const divElm = new MockElement(doc, 'div');
      doc.body.appendChild(divElm);

      const pElm = new MockElement(doc, 'p');
      pElm.textContent = 'simple p text';
      divElm.appendChild(pElm);

      pElm.dispatchEvent(event);

      const composedPath = event.composedPath();

      expect(composedPath).toHaveLength(6);
      expect(composedPath[0]).toBe(pElm);
      expect(composedPath[1]).toBe(divElm);
      expect(composedPath[2]).toBe(doc.body);
      expect(composedPath[3]).toBe(doc.documentElement);
      expect(composedPath[4]).toBe(doc);
      expect(composedPath[5]).toBe(win);
    });
  });

  describe('addEventListener options', () => {
    let doc: MockDocument;
    let elm: MockElement;

    beforeEach(() => {
      doc = win.document as unknown as MockDocument;
      elm = new MockElement(doc, 'div');
      doc.body.appendChild(elm);
    });

    describe('once', () => {
      it('calls the listener only once', () => {
        let calls = 0;
        elm.addEventListener('click', () => calls++, { once: true });

        elm.dispatchEvent(new MockEvent('click'));
        elm.dispatchEvent(new MockEvent('click'));

        expect(calls).toBe(1);
      });

      it.each([undefined, true, false, {}, { once: false }, { capture: true }])(
        'keeps calling the listener when options is %j',
        (options) => {
          let calls = 0;
          elm.addEventListener('click', () => calls++, options);

          elm.dispatchEvent(new MockEvent('click'));
          elm.dispatchEvent(new MockEvent('click'));

          expect(calls).toBe(2);
        },
      );

      it('keeps the other listeners', () => {
        const calls: string[] = [];
        elm.addEventListener('click', () => calls.push('once'), { once: true });
        elm.addEventListener('click', () => calls.push('always'));
        elm.addEventListener('keydown', () => calls.push('other type'), { once: true });

        elm.dispatchEvent(new MockEvent('click'));
        elm.dispatchEvent(new MockEvent('click'));
        elm.dispatchEvent(new MockEvent('keydown'));
        elm.dispatchEvent(new MockEvent('keydown'));

        expect(calls).toEqual(['once', 'always', 'always', 'other type']);
      });

      it('removes the listener before it runs', () => {
        let calls = 0;
        elm.addEventListener(
          'click',
          () => {
            calls++;
            elm.dispatchEvent(new MockEvent('click'));
          },
          { once: true },
        );

        elm.dispatchEvent(new MockEvent('click'));

        expect(calls).toBe(1);
      });

      it('does not run again when a nested dispatch already ran it', () => {
        const calls: string[] = [];
        let nested = false;
        elm.addEventListener('click', () => {
          if (!nested) {
            nested = true;
            elm.dispatchEvent(new MockEvent('click'));
          }
        });
        elm.addEventListener('click', () => calls.push('once'), { once: true });

        elm.dispatchEvent(new MockEvent('click'));

        expect(calls).toEqual(['once']);
      });

      it('still removes the listener when it throws', () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
        try {
          let calls = 0;
          elm.addEventListener(
            'click',
            () => {
              calls++;
              throw new Error('boom');
            },
            { once: true },
          );

          elm.dispatchEvent(new MockEvent('click'));
          elm.dispatchEvent(new MockEvent('click'));

          expect(calls).toBe(1);
        } finally {
          consoleError.mockRestore();
        }
      });

      it('can still be removed before it runs', () => {
        let calls = 0;
        const handler = () => calls++;
        elm.addEventListener('click', handler, { once: true });
        elm.removeEventListener('click', handler);

        elm.dispatchEvent(new MockEvent('click'));

        expect(calls).toBe(0);
      });

      it('works for listeners on ancestors, the document and the window', () => {
        const calls: string[] = [];
        doc.body.addEventListener('click', () => calls.push('body'), { once: true });
        doc.addEventListener('click', () => calls.push('document'), { once: true });
        win.addEventListener('click', () => calls.push('window'), { once: true });

        elm.dispatchEvent(new MockEvent('click', { bubbles: true }));
        elm.dispatchEvent(new MockEvent('click', { bubbles: true }));

        expect(calls).toEqual(['body', 'document', 'window']);
      });
    });

    describe('signal', () => {
      it('removes the listener when the signal is aborted', () => {
        const controller = new AbortController();
        let calls = 0;
        elm.addEventListener('click', () => calls++, { signal: controller.signal });

        elm.dispatchEvent(new MockEvent('click'));
        controller.abort();
        elm.dispatchEvent(new MockEvent('click'));

        expect(calls).toBe(1);
      });

      it('does not add the listener when the signal is already aborted', () => {
        const controller = new AbortController();
        controller.abort();
        let calls = 0;
        elm.addEventListener('click', () => calls++, { signal: controller.signal });

        elm.dispatchEvent(new MockEvent('click'));

        expect(calls).toBe(0);
      });

      it('removes every listener added with the signal and keeps the others', () => {
        const controller = new AbortController();
        const calls: string[] = [];
        elm.addEventListener('click', () => calls.push('a'), { signal: controller.signal });
        elm.addEventListener('keydown', () => calls.push('b'), { signal: controller.signal });
        doc.body.addEventListener('click', () => calls.push('c'), { signal: controller.signal });
        elm.addEventListener('click', () => calls.push('d'));
        elm.addEventListener('click', () => calls.push('e'), { signal: new AbortController().signal });

        controller.abort();
        elm.dispatchEvent(new MockEvent('click', { bubbles: true }));
        elm.dispatchEvent(new MockEvent('keydown'));

        expect(calls).toEqual(['d', 'e']);
      });

      it('works on the document and the window', () => {
        const controller = new AbortController();
        const calls: string[] = [];
        doc.addEventListener('click', () => calls.push('document'), { signal: controller.signal });
        win.addEventListener('click', () => calls.push('window'), { signal: controller.signal });

        elm.dispatchEvent(new MockEvent('click', { bubbles: true }));
        controller.abort();
        elm.dispatchEvent(new MockEvent('click', { bubbles: true }));

        expect(calls).toEqual(['document', 'window']);
      });

      it('does nothing when the signal is aborted after a once listener ran', () => {
        const controller = new AbortController();
        let calls = 0;
        elm.addEventListener('click', () => calls++, { once: true, signal: controller.signal });
        elm.addEventListener('click', () => calls++);

        elm.dispatchEvent(new MockEvent('click'));
        controller.abort();
        elm.dispatchEvent(new MockEvent('click'));

        expect(calls).toBe(3);
      });

      it('does not register the listener when the signal is invalid', () => {
        let calls = 0;

        expect(() => {
          elm.addEventListener('click', () => calls++, { signal: {} as AbortSignal });
        }).toThrow(TypeError);
        elm.dispatchEvent(new MockEvent('click'));

        expect(calls).toBe(0);
      });

      it('does not keep listening to the signal once the listener is gone', () => {
        const controller = new AbortController();
        const handler = () => {};
        const abortListeners = () => getEventListeners(controller.signal, 'abort').length;

        elm.addEventListener('click', handler, { signal: controller.signal });
        expect(abortListeners()).toBe(1);
        elm.removeEventListener('click', handler);
        expect(abortListeners()).toBe(0);

        elm.addEventListener('click', handler, { once: true, signal: controller.signal });
        elm.dispatchEvent(new MockEvent('click'));
        expect(abortListeners()).toBe(0);

        elm.addEventListener('click', handler, { signal: controller.signal });
        elm.addEventListener('keydown', handler, { signal: controller.signal });
        controller.abort();
        expect(abortListeners()).toBe(0);
      });

      it('does not keep listening to the signal after the listeners are reset', () => {
        const controller = new AbortController();
        elm.addEventListener('click', () => {}, { signal: controller.signal });

        resetEventListeners(elm);

        expect(getEventListeners(controller.signal, 'abort')).toHaveLength(0);
      });

      it('works together with once', () => {
        const controller = new AbortController();
        let calls = 0;
        elm.addEventListener('click', () => calls++, { once: true, signal: controller.signal });
        elm.addEventListener('keydown', () => calls++, { once: true, signal: controller.signal });

        elm.dispatchEvent(new MockEvent('click'));
        elm.dispatchEvent(new MockEvent('click'));
        controller.abort();
        elm.dispatchEvent(new MockEvent('keydown'));

        expect(calls).toBe(1);
      });
    });
  });
});
