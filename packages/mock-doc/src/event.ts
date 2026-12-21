import { NODE_NAMES, NODE_TYPES } from './constants';
import { MockDocument } from './document';
import { MockElement } from './node';
import { MockWindow } from './window';

// A composed event's target changes at a shadow boundary, but its path still starts at the dispatch target.
const dispatchTargets = new WeakMap<MockEvent, MockElement>();

export class MockEvent {
  bubbles = false;
  cancelBubble = false;
  cancelable = false;
  composed = false;
  currentTarget: MockElement | null = null;
  defaultPrevented = false;
  srcElement: MockElement | null = null;
  target: MockElement | null = null;
  timeStamp: number;
  type: string;

  constructor(type: string, eventInitDict?: EventInit) {
    if (typeof type !== 'string') {
      throw new Error(`Event type required`);
    }
    this.type = type;
    this.timeStamp = Date.now();

    if (eventInitDict != null) {
      Object.assign(this, eventInitDict);
    }
  }

  preventDefault() {
    this.defaultPrevented = true;
  }

  stopPropagation() {
    this.cancelBubble = true;
  }

  stopImmediatePropagation() {
    this.cancelBubble = true;
  }

  /**
   * Get the composed path of event propagation.
   * @see https://developer.mozilla.org/en-US/docs/Web/API/Event/composedPath
   * @returns a composed path of the event
   */
  composedPath(): MockElement[] {
    const composedPath: MockElement[] = [];

    let currentElement = dispatchTargets.get(this) ?? this.target;

    while (currentElement) {
      composedPath.push(currentElement);

      if (!currentElement.parentElement && currentElement.nodeName === NODE_NAMES.DOCUMENT_NODE) {
        // the current element doesn't have a parent, but we've detected it's our root document node. push the window
        // object associated with the document onto the path
        composedPath.push((currentElement as MockDocument).defaultView);
        break;
      }

      /**
       * bubble up the parent chain until we arrive to the HTML element. Here we continue
       * with the document object instead of the parent element since the parent element
       * is `null` for HTML elements.
       */
      if (currentElement.parentElement == null && currentElement.tagName === 'HTML') {
        currentElement = currentElement.ownerDocument;
      } else {
        currentElement = currentElement.parentElement;
      }
    }

    return composedPath;
  }
}

export class MockCustomEvent extends MockEvent {
  detail: any = null;

  constructor(type: string, customEventInitDic?: CustomEventInit) {
    super(type);

    if (customEventInitDic != null) {
      Object.assign(this, customEventInitDic);
    }
  }
}

export class MockKeyboardEvent extends MockEvent {
  code = '';
  key = '';
  altKey = false;
  ctrlKey = false;
  metaKey = false;
  shiftKey = false;
  location = 0;
  repeat = false;

  constructor(type: string, keyboardEventInitDic?: KeyboardEventInit) {
    super(type);

    if (keyboardEventInitDic != null) {
      Object.assign(this, keyboardEventInitDic);
    }
  }
}

export class MockMouseEvent extends MockEvent {
  screenX = 0;
  screenY = 0;
  clientX = 0;
  clientY = 0;
  ctrlKey = false;
  shiftKey = false;
  altKey = false;
  metaKey = false;
  button = 0;
  buttons = 0;
  relatedTarget: EventTarget | null = null;

  constructor(type: string, mouseEventInitDic?: MouseEventInit) {
    super(type);

    if (mouseEventInitDic != null) {
      Object.assign(this, mouseEventInitDic);
    }
  }
}

class MockUIEvent extends MockEvent {
  detail: number | null = null;
  view: MockWindow | null = null;

  constructor(type: string, uiEventInitDic?: UIEventInit) {
    super(type);

    if (uiEventInitDic != null) {
      Object.assign(this, uiEventInitDic);
    }
  }
}

export class MockFocusEvent extends MockUIEvent {
  relatedTarget: EventTarget | null = null;

  constructor(type: 'blur' | 'focus', focusEventInitDic?: FocusEventInit) {
    super(type);

    if (focusEventInitDic != null) {
      Object.assign(this, focusEventInitDic);
    }
  }
}

class MockEventListener {
  type: string;
  handler: (ev?: any) => void;
  capture: boolean;
  once: boolean;

  constructor(type: string, handler: any, options?: boolean | AddEventListenerOptions) {
    this.type = type;
    this.handler = handler;
    if (typeof options === 'boolean') {
      this.capture = options;
      this.once = false;
    } else {
      this.capture = options?.capture ?? false;
      this.once = options?.once ?? false;
    }
  }
}

/**
 * Add an event listener to an element.
 *
 * @param elm - the element to add the listener to
 * @param type - the event type to listen for
 * @param handler - the event handler function
 * @param options - `capture` and `once` are supported; `passive` and `signal` are accepted but not implemented
 */
export function addEventListener(
  elm: any,
  type: string,
  handler: any,
  options?: boolean | AddEventListenerOptions,
) {
  const target: EventTarget = elm;

  if (target.__listeners == null) {
    target.__listeners = [];
  }

  target.__listeners.push(new MockEventListener(type, handler, options));
}

/**
 * Remove an event listener from an element.
 *
 * @param elm - the element to remove the listener from
 * @param type - the event type to remove
 * @param handler - the event handler function to remove
 * @param options - only `capture` is relevant here, since listeners are keyed by type + handler + capture
 */
export function removeEventListener(
  elm: any,
  type: string,
  handler: any,
  options?: boolean | EventListenerOptions,
) {
  const target: EventTarget = elm;
  const capture = typeof options === 'boolean' ? options : (options?.capture ?? false);

  if (target != null && Array.isArray(target.__listeners) === true) {
    const elmListener = target.__listeners.find(
      (e) => e.type === type && e.handler === handler && e.capture === capture,
    );
    if (elmListener != null) {
      const index = target.__listeners.indexOf(elmListener);
      target.__listeners.splice(index, 1);
    }
  }
}

/**
 * Reset all event listeners on a target.
 *
 * @param target - the target to reset listeners on
 */
export function resetEventListeners(target: any) {
  if (target != null && (target as EventTarget).__listeners != null) {
    (target as EventTarget).__listeners = null as any;
  }
}

/**
 * Trigger an event on an element and bubble through the DOM tree.
 *
 * @param elm - the element to trigger the event on
 * @param ev - the mock event to trigger
 */
function triggerEventListener(elm: any, ev: MockEvent) {
  if (elm == null || ev.cancelBubble === true) {
    return;
  }

  const target: EventTarget = elm;
  ev.currentTarget = elm;

  if (Array.isArray(target.__listeners) === true) {
    const listeners = target.__listeners.filter((e) => e.type === ev.type);
    listeners.forEach((listener) => {
      // Remove `once` listeners before invoking, so a handler that re-enters
      // (dispatches the same event type again synchronously, directly or
      // indirectly) can't have this listener fire a second time.
      if (listener.once) {
        removeEventListener(target, listener.type, listener.handler, { capture: listener.capture });
      }
      try {
        listener.handler.call(target, ev);
      } catch (err) {
        console.error(err);
      }
    });
  }

  if (ev.bubbles === false) {
    return;
  }

  if (elm.nodeName === NODE_NAMES.DOCUMENT_NODE) {
    triggerEventListener((elm as MockDocument).defaultView, ev);
  } else if (elm.parentElement == null && elm.tagName === 'HTML') {
    triggerEventListener(elm.ownerDocument, ev);
  } else {
    const nextTarget = getNextEventTarget(elm, ev);
    triggerEventListener(nextTarget, ev);
  }
}

/**
 * Get the next event target for event bubbling.
 *
 * @param elm - the current element
 * @param ev - the mock event being bubbled
 * @returns the next target element or null
 */
function getNextEventTarget(elm: any, ev: MockEvent) {
  // If current element has a parent, bubble to parent
  if (elm.parentElement) {
    return elm.parentElement;
  }

  const root = elm.nodeType === NODE_TYPES.DOCUMENT_FRAGMENT_NODE ? elm : elm.parentNode;
  if (ev.composed && root?.nodeType === NODE_TYPES.DOCUMENT_FRAGMENT_NODE && root.host) {
    ev.target = root.host;
    return ev.target;
  }

  return null;
}

/**
 * Dispatch an event on a target element.
 *
 * @param currentTarget - the element to dispatch the event on
 * @param ev - the mock event to dispatch
 * @returns true (always returns true for compatibility)
 */
export function dispatchEvent(currentTarget: any, ev: MockEvent) {
  dispatchTargets.set(ev, currentTarget);
  ev.target = currentTarget;
  triggerEventListener(currentTarget, ev);
  return true;
}

interface EventTarget {
  __listeners: MockEventListener[];
}
