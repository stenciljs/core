/**
 * Production setAccessor() function based on Preact by
 * Jason Miller (@developit)
 * Licensed under the MIT License
 * https://github.com/developit/preact/blob/master/LICENSE
 *
 * Modified for Stencil's compiler and vdom
 */

import { BUILD } from 'virtual:app-data';
import { getHostRef, isMemberInElement, plt, win } from 'virtual:platform';
import type * as d from '@stencil/core';

import { isComplexType } from '../../utils/helpers';
import { NODE_TYPE, VNODE_FLAGS, XLINK_NS } from '../runtime-constants';
import { effect } from '../signals';
import { isSignalLike } from '../signals';
import { queueRefAttachment } from './vdom-render';

/** Per-element, per-attribute signal subscription disposers. */
const signalAttrDisposers = new WeakMap<Node, Map<string, () => void>>();

export const disposeAllSignalAttrs = (elm: Node) => {
  if (!BUILD.vdomSignals) return;
  const map = signalAttrDisposers.get(elm);
  if (map) {
    map.forEach((d) => d());
    signalAttrDisposers.delete(elm);
  }
};

/**
 * When running a VDom render set properties present on a VDom node onto the
 * corresponding HTML element.
 *
 * Note that this function has special functionality for the `class`,
 * `style`, `key`, and `ref` attributes, as well as event handlers (like
 * `onClick`, etc). All others are just passed through as-is.
 *
 * @param elm the HTMLElement onto which attributes should be set
 * @param memberName the name of the attribute to set
 * @param oldValue the old value for the attribute
 * @param newValue the new value for the attribute
 * @param isSvg whether we're in an svg context or not
 * @param flags bitflags for Vdom variables
 * @param initialRender whether this is the first render of the VDom
 */
export const setAccessor = (
  elm: d.RenderNode,
  memberName: string,
  oldValue: any,
  newValue: any,
  isSvg: boolean,
  flags: number,
  initialRender?: boolean,
) => {
  if (oldValue === newValue) {
    return;
  }

  if (BUILD.vdomSignals && isSignalLike(newValue)) {
    // New value is a signal - dispose any old signal subscription and re-subscribe.
    const attrMap = signalAttrDisposers.get(elm) ?? new Map<string, () => void>();
    attrMap.get(memberName)?.();
    if (!signalAttrDisposers.has(elm)) signalAttrDisposers.set(elm, attrMap);
    // Start prevVal at oldValue so the initial effect run detects a change and sets the attr.
    let prevVal: any = oldValue;
    attrMap.set(
      memberName,
      effect(() => {
        const curVal = newValue.value;
        setAccessor(elm, memberName, prevVal, curVal, isSvg, flags);
        prevVal = curVal;
      }),
    );
    return;
  }

  if (BUILD.vdomSignals && isSignalLike(oldValue)) {
    // Old value was a signal, new is a plain value - dispose subscription and fall through.
    const attrMap = signalAttrDisposers.get(elm);
    if (attrMap) {
      attrMap.get(memberName)?.();
      attrMap.delete(memberName);
    }
  }

  let isProp = isMemberInElement(elm, memberName);
  let ln = memberName.toLowerCase();
  if (BUILD.vdomClass && memberName === 'class') {
    const classList = elm.classList;
    const oldClasses = parseClassList(oldValue);
    let newClasses = parseClassList(newValue);

    if (BUILD.hydrateClientSide && (elm['s-si'] || elm['s-sc']) && initialRender) {
      // for `scoped: true` components, new nodes after initial hydration
      // from SSR don't have the slotted class added. Let's add that now
      const scopeId = elm['s-sc'] || elm['s-si'];
      newClasses.push(scopeId);
      oldClasses.forEach((c) => {
        if (c.startsWith(scopeId)) newClasses.push(c);
      });
      newClasses = [...new Set(newClasses)].filter((c) => c);
      classList.add(...newClasses);
    } else {
      classList.remove(...oldClasses.filter((c) => c && !newClasses.includes(c)));
      classList.add(...newClasses.filter((c) => c && !oldClasses.includes(c)));
    }
  } else if (BUILD.vdomStyle && memberName === 'style') {
    // update style attribute, css properties and values
    if (BUILD.updatable) {
      for (const prop in oldValue) {
        if (!newValue || newValue[prop] == null) {
          if (!BUILD.hydrateServerSide && prop.includes('-')) {
            elm.style.removeProperty(prop);
          } else {
            (elm as any).style[prop] = '';
          }
        }
      }
    }

    for (const prop in newValue) {
      const value = newValue[prop];
      if (!oldValue || value !== oldValue[prop]) {
        if (!BUILD.hydrateServerSide && typeof value === 'string' && importantRegex.test(value)) {
          // browsers ignore a value containing `!important`, so pass it as the priority instead
          elm.style.setProperty(
            toCssPropertyName(prop),
            value.replace(importantRegex, ''),
            'important',
          );
        } else if (!BUILD.hydrateServerSide && prop.includes('-')) {
          elm.style.setProperty(prop, value);
        } else {
          (elm as any).style[prop] = value;
        }
      }
    }
  } else if (BUILD.vdomKey && memberName === 'key') {
    // minifier will clean this up
  } else if (BUILD.vdomRef && memberName === 'ref') {
    // minifier will clean this up
    if (newValue) {
      queueRefAttachment(newValue, elm);
    }
  } else if (
    BUILD.vdomListener &&
    (BUILD.lazyLoad ? !isProp : !(elm as any).__lookupSetter__(memberName)) &&
    memberName[0] === 'o' &&
    memberName[1] === 'n'
  ) {
    // Event Handlers
    // so if the member name starts with "on" and the 3rd characters is
    // a capital letter, and it's not already a member on the element,
    // then we're assuming it's an event listener
    if (memberName[2] === '-') {
      // on- prefixed events
      // allows to be explicit about the dom event to listen without any magic
      // under the hood:
      // <my-cmp on-click> // listens for "click"
      // <my-cmp on-Click> // listens for "Click"
      // <my-cmp on-ionChange> // listens for "ionChange"
      // <my-cmp on-EVENTS> // listens for "EVENTS"
      memberName = memberName.slice(3);
    } else if (isMemberInElement(win, ln)) {
      // standard event
      // the JSX attribute could have been "onMouseOver" and the
      // member name "onmouseover" is on the window's prototype
      // so let's add the listener "mouseover", which is all lowercased
      memberName = ln.slice(2);
    } else if (
      memberName.endsWith(CAPTURE_EVENT_SUFFIX) &&
      isMemberInElement(win, ln.slice(0, -CAPTURE_EVENT_SUFFIX.length))
    ) {
      // standard event with "Capture" suffix: "onKeyDownCapture" listens for "keydown"
      memberName = ln.slice(2, -CAPTURE_EVENT_SUFFIX.length) + CAPTURE_EVENT_SUFFIX;
    } else {
      // custom event
      // the JSX attribute could have been "onMyCustomEvent"
      // so let's trim off the "on" prefix and lowercase the first character
      // and add the listener "myCustomEvent"
      // except for the first character, we keep the event name case
      memberName = ln[2] + memberName.slice(3);
    }
    if (oldValue || newValue) {
      // Need to account for "capture" events.
      // If the event name ends with "Capture", we'll update the name to remove
      // the "Capture" suffix and make sure the event listener is setup to handle the capture event.
      const capture = memberName.endsWith(CAPTURE_EVENT_SUFFIX);
      // Make sure we only replace the last instance of "Capture"
      memberName = memberName.replace(/*@__PURE__*/ new RegExp(CAPTURE_EVENT_SUFFIX + '$'), '');

      if (oldValue) {
        plt.rel(elm, memberName, oldValue, capture);
      }
      if (newValue) {
        plt.ael(elm, memberName, newValue, capture);
      }
    }
  } else if (
    BUILD.vdomPropOrAttrPrefix &&
    memberName[0] === 'a' &&
    memberName.startsWith('attr:')
  ) {
    // Explicit attr: prefix - always set as attribute, bypass heuristic
    const propName = memberName.slice(5);
    // Look up the actual attribute name from component metadata
    // Component metadata stores [flags, attributeName] for each member
    let attrName: string | undefined;
    if (BUILD.member) {
      const hostRef = getHostRef(elm);
      if (hostRef && hostRef.$cmpMeta$ && hostRef.$cmpMeta$.$members$) {
        const memberMeta = hostRef.$cmpMeta$.$members$[propName];
        if (memberMeta && memberMeta[1]) {
          attrName = memberMeta[1];
        }
      }
    }
    // Fallback: convert camelCase to kebab-case if no metadata found
    if (!attrName) {
      attrName = propName.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    }
    if (newValue == null || newValue === false) {
      // null or undefined or false (and no value) - remove attribute
      if (newValue !== false || elm.getAttribute(attrName) === '') {
        elm.removeAttribute(attrName);
      }
    } else {
      elm.setAttribute(attrName, newValue === true ? '' : newValue);
    }
    return;
  } else if (
    BUILD.vdomPropOrAttrPrefix &&
    memberName[0] === 'p' &&
    memberName.startsWith('prop:')
  ) {
    // Explicit prop: prefix - always set as property, bypass heuristic
    const propName = memberName.slice(5);
    try {
      (elm as any)[propName] = newValue;
    } catch {
      /**
       * in case someone tries to set a read-only property, we just ignore it
       */
    }
    return;
  } else if (BUILD.vdomPropOrAttr) {
    // Set property if it exists and it's not a SVG
    const isComplex = isComplexType(newValue);

    // Check if this is an undefined custom element (tag contains '-' but not registered yet).
    // For these elements, we queue the prop values to be applied when the element upgrades.
    // This handles the case where parent components render child components before the child
    // module is loaded (e.g., with lazy-loading custom-elements).
    // We only queue props, not standard HTML attributes like aria-*, data-*, etc.
    // which should be set directly as attributes.
    // Note: This only applies to non-lazy-load builds (custom-elements bundle) since
    // lazy-load builds handle component loading differently.
    if (!BUILD.lazyLoad) {
      const isStandardAttr = ln.startsWith('aria-') || ln.startsWith('data-');
      const isUndefinedCE =
        !isProp &&
        !isStandardAttr &&
        elm.tagName?.includes('-') &&
        elm.tagName !== 'SLOT-FB' &&
        !customElements.get(elm.tagName.toLowerCase());

      if (isUndefinedCE) {
        // Queue the prop for when the element is defined and upgraded
        if (!(elm as any)['s-pp']) {
          (elm as any)['s-pp'] = new Map();
        }
        (elm as any)['s-pp'].set(memberName, newValue);

        // If this must be set as a property (i.e isn't simple or is camelCase)
        // return now - don't set as an attribute (below)
        if (isComplex || /[A-Z]/.test(memberName)) {
          return;
        }
      }
    }

    if ((isProp || (isComplex && newValue !== null)) && !isSvg) {
      try {
        if (!elm.tagName.includes('-')) {
          const n = newValue == null ? '' : newValue;

          // Workaround for Safari, moving the <input> caret when re-assigning the same valued
          if (memberName === 'list') {
            isProp = false;
          } else if (oldValue == null || (elm as any)[memberName] !== n) {
            if (typeof (elm as any).__lookupSetter__(memberName) === 'function') {
              (elm as any)[memberName] = n;
            } else {
              elm.setAttribute(memberName, n);
            }
          }
        } else if ((elm as any)[memberName] !== newValue) {
          (elm as any)[memberName] = newValue;
        }
      } catch {
        /**
         * in case someone tries to set a read-only property, e.g. "namespaceURI", we just ignore it
         */
      }
    }

    /**
     * Need to manually update attribute if:
     * - memberName is not an attribute
     * - if we are rendering the host element in order to reflect attribute
     * - if it's a SVG, since properties might not work in <svg>
     * - if the newValue is null/undefined or 'false'.
     * - if a complex value is set on the host element, so a reflected attribute doesn't go stale
     */
    let xlink = false;
    if (BUILD.vdomXlink) {
      if (ln !== (ln = ln.replace(/^xlink:?/, ''))) {
        memberName = ln;
        xlink = true;
      }
    }
    if (newValue == null || newValue === false || (isComplex && flags & VNODE_FLAGS.isHost)) {
      if (
        newValue !== false ||
        elm.getAttribute(memberName) === '' ||
        (flags & VNODE_FLAGS.isHost && !isEnumeratedAttribute(memberName))
      ) {
        const hostRef =
          isComplex && newValue !== null && flags & VNODE_FLAGS.isHost && getHostRef(elm);
        if (BUILD.vdomXlink && xlink) {
          elm.removeAttributeNS(XLINK_NS, memberName);
        } else if (hostRef) {
          // lets `attributeChangedCallback()` recognize the runtime's own removal
          const outerAttr = hostRef.$removingAttr$;
          hostRef.$removingAttr$ = memberName;
          try {
            elm.removeAttribute(memberName);
          } finally {
            hostRef.$removingAttr$ = outerAttr;
          }
        } else {
          elm.removeAttribute(memberName);
        }
      }
    } else if (
      (!isProp || flags & VNODE_FLAGS.isHost || isSvg) &&
      !isComplex &&
      elm.nodeType === NODE_TYPE.ElementNode
    ) {
      newValue = newValue === true ? '' : newValue;
      if (BUILD.vdomXlink && xlink) {
        elm.setAttributeNS(XLINK_NS, memberName, newValue);
      } else {
        elm.setAttribute(memberName, newValue);
      }
    }
  }
};

/**
 * Attribute names that are enumerated (tri-state true/false/unset) rather than
 * plain boolean-presence attributes. An explicit `"false"` string on one of
 * these is semantically different from the attribute being absent, so a
 * reflected `false` value must not clear a pre-existing literal value.
 */
const ENUMERATED_ATTRIBUTES = /*@__PURE__*/ new Set(['draggable', 'contenteditable', 'spellcheck']);

const isEnumeratedAttribute = (attrName: string): boolean =>
  ENUMERATED_ATTRIBUTES.has(attrName) || attrName.startsWith('aria-');

const parseClassListRegex = /\s/;
/**
 * Parsed a string of classnames into an array
 * @param value className string, e.g. "foo bar baz"
 * @returns list of classes, e.g. ["foo", "bar", "baz"]
 */
export const parseClassList = /*@__PURE__*/ (
  value: string | SVGAnimatedString | undefined | null,
): string[] => {
  // Can't use `value instanceof SVGAnimatedString` because it'll break in non-browser environments
  // see https://developer.mozilla.org/docs/Web/API/SVGAnimatedString for more information
  if (typeof value === 'object' && value && 'baseVal' in value) {
    value = value.baseVal;
  }

  if (!value || typeof value !== 'string') {
    return [];
  }

  return value.split(parseClassListRegex);
};
const CAPTURE_EVENT_SUFFIX = 'Capture';
// matches a trailing `!important` in a style value, e.g. `{ color: 'red !important' }`
const importantRegex = /\s*!\s*important\s*$/i;

/**
 * Converts a style object key to the property name `style.setProperty()` expects.
 * Dash-case keys and custom properties pass through unchanged.
 * @param prop the style key, e.g. `paddingLeft`, `webkitTransform` or `cssFloat`
 * @returns the CSS property name, e.g. `padding-left`, `-webkit-transform` or `float`
 */
const toCssPropertyName = (prop: string) =>
  prop.includes('-')
    ? prop
    : prop === 'cssFloat'
      ? 'float'
      : prop.replace(/^webkit(?=[A-Z])|[A-Z]/g, '-$&').toLowerCase();
