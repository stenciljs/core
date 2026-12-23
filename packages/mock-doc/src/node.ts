import {
  createAttributeProxy,
  isValidAttributeName,
  MockAttr,
  MockAttributeMap,
} from './attribute';
import { getPrefixForNamespace, NODE_NAMES, NODE_TYPES } from './constants';
import { createCSSStyleDeclaration, MockCSSStyleDeclaration } from './css-style-declaration';
import {
  attributeChanged,
  checkAttributeChanged,
  connectNode,
  disconnectNode,
} from './custom-element-registry';
import { dataset } from './dataset';
import {
  addEventListener,
  dispatchEvent,
  MockEvent,
  MockFocusEvent,
  removeEventListener,
  resetEventListeners,
} from './event';
import { parseFragmentUtil } from './parse-util';
import {
  NON_ESCAPABLE_CONTENT,
  serializeNodeToHtml,
  SerializeNodeToHtmlOptions,
} from './serialize-node';
import { MockTokenList } from './token-list';
import type { MockDocument } from './document';

export class MockNode {
  private _nodeValue: string | null;
  nodeName: string | null;
  nodeType: number;
  ownerDocument: any;
  parentNode: MockNode | null;
  /** @internal backing list; mutate this, not `childNodes`, which the runtime may patch */
  _childNodes: MockNode[] = [];

  constructor(
    ownerDocument: any,
    nodeType: number,
    nodeName: string | null,
    nodeValue: string | null,
  ) {
    this.ownerDocument = ownerDocument;
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this._nodeValue = nodeValue;
    this.parentNode = null;
  }

  get childNodes(): MockNode[] {
    return this._childNodes;
  }
  set childNodes(value: MockNode[]) {
    this._childNodes = value;
  }

  appendChild(newNode: MockNode) {
    if (newNode.nodeType === NODE_TYPES.DOCUMENT_FRAGMENT_NODE) {
      const nodes = newNode.childNodes.slice();
      for (const child of nodes) {
        this.appendChild(child);
      }
    } else {
      newNode.remove();
      newNode.parentNode = this;
      this._childNodes.push(newNode);
      connectNode(this.ownerDocument, newNode);
    }
    return newNode;
  }

  append(...items: (MockNode | string)[]) {
    items.forEach((item) => {
      const isNode = typeof item === 'object' && item !== null && 'nodeType' in item;
      this.appendChild(isNode ? item : this.ownerDocument.createTextNode(String(item)));
    });
  }

  prepend(...items: (MockNode | string)[]) {
    const firstChild = this.firstChild;
    items.forEach((item) => {
      const isNode = typeof item === 'object' && item !== null && 'nodeType' in item;
      this.insertBefore(
        isNode ? item : this.ownerDocument.createTextNode(String(item)),
        firstChild,
      );
    });
  }

  cloneNode(deep?: boolean): MockNode {
    throw new Error(`invalid node type to clone: ${this.nodeType}, deep: ${deep}`);
  }

  compareDocumentPosition(other: MockNode): number {
    // https://developer.mozilla.org/en-US/docs/Web/API/Node/compareDocumentPosition
    const DOCUMENT_POSITION_DISCONNECTED = 1;
    const DOCUMENT_POSITION_PRECEDING = 2;
    const DOCUMENT_POSITION_FOLLOWING = 4;
    const DOCUMENT_POSITION_CONTAINS = 8;
    const DOCUMENT_POSITION_CONTAINED_BY = 16;

    if (this === other) {
      return 0;
    }

    // Check if either node is disconnected
    let thisRoot: MockNode = this;
    while (thisRoot.parentNode) {
      thisRoot = thisRoot.parentNode;
    }

    let otherRoot: MockNode = other;
    while (otherRoot.parentNode) {
      otherRoot = otherRoot.parentNode;
    }

    if (thisRoot !== otherRoot) {
      // Disconnected - return disconnected with arbitrary but consistent ordering
      return DOCUMENT_POSITION_DISCONNECTED | DOCUMENT_POSITION_PRECEDING;
    }

    // Check if one contains the other
    let node: MockNode | null = other;
    while (node) {
      if (node === this) {
        return DOCUMENT_POSITION_CONTAINS | DOCUMENT_POSITION_PRECEDING;
      }
      node = node.parentNode;
    }

    node = this as MockNode;
    while (node) {
      if (node === other) {
        return DOCUMENT_POSITION_CONTAINED_BY | DOCUMENT_POSITION_FOLLOWING;
      }
      node = node.parentNode;
    }

    // Determine document order by walking the tree
    const getAncestors = (n: MockNode): MockNode[] => {
      const ancestors: MockNode[] = [];
      while (n) {
        ancestors.unshift(n);
        n = n.parentNode as MockNode;
      }
      return ancestors;
    };

    const thisAncestors = getAncestors(this);
    const otherAncestors = getAncestors(other);

    // Find the common ancestor and compare positions
    let i = 0;
    while (thisAncestors[i] === otherAncestors[i]) {
      i++;
    }

    // Find which comes first among siblings
    const commonParent = thisAncestors[i - 1];
    const thisChild = thisAncestors[i];
    const otherChild = otherAncestors[i];

    for (const child of commonParent._childNodes) {
      if (child === thisChild) {
        return DOCUMENT_POSITION_FOLLOWING;
      }
      if (child === otherChild) {
        return DOCUMENT_POSITION_PRECEDING;
      }
    }

    // Should not reach here
    return DOCUMENT_POSITION_DISCONNECTED;
  }

  get firstChild(): MockNode | null {
    return this._childNodes[0] || null;
  }

  insertBefore(newNode: MockNode, referenceNode: MockNode | null) {
    if (newNode.nodeType === NODE_TYPES.DOCUMENT_FRAGMENT_NODE) {
      for (let i = 0, ii = newNode.childNodes.length; i < ii; i++) {
        insertBefore(this, newNode.childNodes[i], referenceNode);
      }
    } else {
      insertBefore(this, newNode, referenceNode);
    }

    return newNode;
  }

  get isConnected() {
    let node = this as any;
    while (node != null) {
      if (node.nodeType === NODE_TYPES.DOCUMENT_NODE) {
        return true;
      }

      node = node.parentNode;

      if (node != null && node.nodeType === NODE_TYPES.DOCUMENT_FRAGMENT_NODE) {
        node = node.host;
      }
    }

    return false;
  }

  isSameNode(node: any) {
    return this === node;
  }

  get lastChild(): MockNode | null {
    return this._childNodes[this._childNodes.length - 1] || null;
  }

  get nextSibling(): MockNode | null {
    if (this.parentNode != null) {
      const selfIndex = this.parentNode._childNodes.indexOf(this);
      if (selfIndex === -1) {
        return null;
      }
      return this.parentNode._childNodes[selfIndex + 1] || null;
    }
    return null;
  }

  get nodeValue() {
    return this._nodeValue ?? '';
  }
  set nodeValue(value: string) {
    this._nodeValue = value;
  }

  get parentElement() {
    return (this.parentNode as any as MockElement) || null;
  }
  set parentElement(value: any) {
    this.parentNode = value;
  }

  get previousSibling(): MockNode | null {
    if (this.parentNode != null) {
      const index = this.parentNode._childNodes.indexOf(this) - 1;
      return this.parentNode._childNodes[index] || null;
    }
    return null;
  }

  contains(otherNode: MockNode): boolean {
    if (otherNode === this) {
      return true;
    }
    return this._childNodes.some((node) => node.contains(otherNode));
  }

  removeChild(childNode: MockNode) {
    const index = this._childNodes.indexOf(childNode);
    if (index > -1) {
      this._childNodes.splice(index, 1);

      if (this.nodeType === NODE_TYPES.ELEMENT_NODE) {
        const wasConnected = this.isConnected;

        childNode.parentNode = null;

        if (wasConnected === true) {
          disconnectNode(childNode);
        }
      } else {
        childNode.parentNode = null;
      }
    } else {
      throw new Error(`node not found within childNodes during removeChild`);
    }
    return childNode;
  }

  remove() {
    if (this.parentNode != null) {
      if ((this as any).__parentNode) {
        (this as any).__parentNode.removeChild(this);
      } else {
        this.parentNode.removeChild(this);
      }
    }
  }

  replaceChild(newChild: MockNode, oldChild: MockNode) {
    if (oldChild.parentNode === this) {
      this.insertBefore(newChild, oldChild);
      oldChild.remove();
      return newChild;
    }
    return null;
  }

  get textContent() {
    return this._nodeValue ?? '';
  }
  set textContent(value: string) {
    this._nodeValue = String(value);
  }

  addEventListener(
    type: string,
    handler: (ev?: any) => void,
    options?: boolean | AddEventListenerOptions,
  ) {
    addEventListener(this, type, handler, options);
  }

  removeEventListener(type: string, handler: any, options?: boolean | EventListenerOptions) {
    removeEventListener(this, type, handler, options);
  }

  dispatchEvent(ev: MockEvent) {
    return dispatchEvent(this, ev);
  }

  static ELEMENT_NODE = 1;
  static TEXT_NODE = 3;
  static PROCESSING_INSTRUCTION_NODE = 7;
  static COMMENT_NODE = 8;
  static DOCUMENT_NODE = 9;
  static DOCUMENT_TYPE_NODE = 10;
  static DOCUMENT_FRAGMENT_NODE = 11;
}

export class MockNodeList {
  childNodes: MockNode[];
  length: number;
  ownerDocument: any;

  constructor(ownerDocument: any, childNodes: MockNode[], length: number) {
    this.ownerDocument = ownerDocument;
    this.childNodes = childNodes;
    this.length = length;
  }
}

/**
 * Just enough of `ElementInternals` for form-associated components to run without throwing.
 * There is no form, validation or accessibility tree to update, so the methods do nothing.
 */
class MockElementInternals {
  states = new Set<string>();
  setFormValue() {}
  setValidity() {}
  checkValidity() {
    return true;
  }
  reportValidity() {
    return true;
  }
}

export class MockElement extends MockNode {
  __namespaceURI: string | null;
  __localName: string | null;
  __attributeMap: MockAttributeMap | null | undefined;
  __shadowRoot: ShadowRoot | null | undefined;
  __style: MockCSSStyleDeclaration | null | undefined;

  attachInternals(): MockElementInternals {
    return new MockElementInternals();
  }

  constructor(ownerDocument: any, nodeName: string | null, namespaceURI: string | null = null) {
    super(
      ownerDocument,
      NODE_TYPES.ELEMENT_NODE,
      typeof nodeName === 'string' ? nodeName : null,
      null,
    );
    this.__namespaceURI = namespaceURI;
    // Store original case-sensitive local name (important for SVG elements like foreignObject)
    this.__localName = typeof nodeName === 'string' ? nodeName : null;
    this.__shadowRoot = null;
    this.__attributeMap = null;
  }

  override addEventListener(
    type: string,
    handler: (ev?: any) => void,
    options?: boolean | AddEventListenerOptions,
  ) {
    addEventListener(this, type, handler, options);
  }

  // `referenceTarget` is not yet in TypeScript's DOM lib
  attachShadow(_opts: ShadowRootInit & { referenceTarget?: string }) {
    const shadowRoot = this.ownerDocument.createDocumentFragment();
    shadowRoot.mode = _opts.mode ?? 'open';
    shadowRoot.delegatesFocus = _opts.delegatesFocus ?? false;
    shadowRoot.clonable = _opts.clonable ?? false;
    shadowRoot.serializable = _opts.serializable ?? false;
    shadowRoot.referenceTarget = _opts.referenceTarget ?? null;
    this.shadowRoot = shadowRoot;
    return shadowRoot;
  }

  blur() {
    // Prevent infinite recursion when blur event handlers call blur()
    // on the same element while it's already processing a blur event
    if (isCurrentlyDispatching(this, 'blur')) {
      return;
    }

    markAsDispatching(this, 'blur');
    try {
      dispatchEvent(
        this,
        new MockFocusEvent('blur', {
          relatedTarget: null,
          bubbles: true,
          cancelable: true,
          composed: true,
        }),
      );
    } finally {
      unmarkAsDispatching(this, 'blur');
    }
  }

  get localName() {
    // Use stored localName if available, otherwise derive from nodeName
    const name = this.__localName ?? this.nodeName;
    if (!name) {
      throw new Error(`Can't get element's localName - not set`);
    }
    // HTML elements have lowercase localName, SVG/XML elements preserve case
    if (this.__namespaceURI === 'http://www.w3.org/1999/xhtml' || this.__namespaceURI === null) {
      return name.toLowerCase();
    }
    return name;
  }

  get namespaceURI() {
    return this.__namespaceURI;
  }

  get shadowRoot() {
    return this.__shadowRoot || null;
  }

  /**
   * Set shadow root for element
   * @param shadowRoot - ShadowRoot to set
   */
  set shadowRoot(shadowRoot: any) {
    if (shadowRoot != null) {
      shadowRoot.host = this;
      this.__shadowRoot = shadowRoot;
    } else {
      /**
       * There are use cases where we want to render a component with `shadow: true` as
       * a scoped component. In this case, we don't want to have a shadow root attached
       * to the element. This is why we need to be able to remove the shadow root.
       *
       * For example:
       * calling `renderToString('<my-component></my-component>', {
       *   serializeShadowRoot: 'scoped'
       * })`
       */
      delete this.__shadowRoot;
    }
  }

  get attributes(): MockAttributeMap {
    if (this.__attributeMap == null) {
      const attrMap = createAttributeProxy(false);
      this.__attributeMap = attrMap;
      return attrMap;
    }
    return this.__attributeMap;
  }

  set attributes(attrs: MockAttributeMap) {
    this.__attributeMap = attrs;
  }

  get children() {
    const nodes = this.childNodes;
    const elements: MockElement[] = [];
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].nodeType === NODE_TYPES.ELEMENT_NODE) elements.push(nodes[i] as MockElement);
    }
    return elements;
  }

  get childElementCount() {
    const nodes = this.childNodes;
    let count = 0;
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].nodeType === NODE_TYPES.ELEMENT_NODE) count++;
    }
    return count;
  }

  get className() {
    return this.getAttributeNS(null, 'class') || '';
  }
  set className(value: string) {
    this.setAttributeNS(null, 'class', value);
  }

  get classList() {
    return new MockTokenList(this as any, 'class');
  }

  get part() {
    return new MockTokenList(this as any, 'part');
  }

  set part(value: string | MockTokenList) {
    this.setAttributeNS(null, 'part', String(value));
  }

  click() {
    dispatchEvent(
      this,
      new MockEvent('click', { bubbles: true, cancelable: true, composed: true }),
    );
  }

  override cloneNode(_deep?: boolean): MockElement {
    // implemented on MockElement.prototype from within element.ts
    // @ts-ignore - implemented on MockElement.prototype from within element.ts
    return null;
  }

  closest<K extends keyof HTMLElementTagNameMap>(selector: K): HTMLElementTagNameMap[K] | null;
  closest<K extends keyof SVGElementTagNameMap>(selector: K): SVGElementTagNameMap[K] | null;
  closest<E extends Element = Element>(selector: string): E | null;
  closest(selector: string) {
    const doc = (this.ownerDocument ?? this) as MockDocument;
    return doc._getDOMSelector().closest(selector, this as unknown as Element);
  }

  get dataset() {
    return dataset(this);
  }

  get dir() {
    return this.getAttributeNS(null, 'dir') || '';
  }
  set dir(value: string) {
    this.setAttributeNS(null, 'dir', value);
  }

  override dispatchEvent(ev: MockEvent) {
    return dispatchEvent(this, ev);
  }

  get firstElementChild(): MockElement | null {
    const nodes = this.childNodes;
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].nodeType === NODE_TYPES.ELEMENT_NODE) return nodes[i] as MockElement;
    }
    return null;
  }

  focus(_options?: { preventScroll?: boolean }) {
    dispatchEvent(
      this,
      new MockFocusEvent('focus', {
        relatedTarget: null,
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
  }

  getAttribute(attrName: string) {
    if (attrName === 'style') {
      if (this.__style != null && this.__style.length > 0) {
        return this.style.cssText;
      }
      return null;
    }
    const attr = this.attributes.getNamedItem(attrName);
    if (attr != null) {
      return attr.value;
    }
    return null;
  }

  getAttributeNS(namespaceURI: string | null, attrName: string) {
    const attr = this.attributes.getNamedItemNS(namespaceURI, attrName);
    if (attr != null) {
      return attr.value;
    }
    return null;
  }

  getAttributeNode(attrName: string): MockAttr | null {
    if (!this.hasAttribute(attrName)) {
      return null;
    }

    return new MockAttr(attrName, this.getAttribute(attrName));
  }

  getAttributeNames(): string[] {
    const attrNames: string[] = [];
    for (let i = 0; i < this.attributes.length; i++) {
      const attr = this.attributes.item(i);
      if (attr) {
        attrNames.push(attr.name);
      }
    }
    return attrNames;
  }

  getBoundingClientRect() {
    return { bottom: 0, height: 0, left: 0, right: 0, top: 0, width: 0, x: 0, y: 0 };
  }

  getRootNode(opts?: { composed?: boolean; [key: string]: any }) {
    const isComposed = opts != null && opts.composed === true;

    let node: Node = this as any;

    while (node.parentNode != null) {
      node = node.parentNode;

      if (isComposed === true && node.parentNode == null && (node as any).host != null) {
        node = (node as any).host;
      }
    }

    return node;
  }

  get draggable() {
    return this.getAttributeNS(null, 'draggable') === 'true';
  }
  set draggable(value: boolean) {
    this.setAttributeNS(null, 'draggable', value);
  }

  hasChildNodes() {
    return this.childNodes.length > 0;
  }

  get id() {
    return this.getAttributeNS(null, 'id') || '';
  }
  set id(value: string) {
    this.setAttributeNS(null, 'id', value);
  }

  get innerHTML() {
    if (this.childNodes.length === 0) {
      return '';
    }
    return serializeNodeToHtml(this as any, {
      newLines: false,
      indentSpaces: 0,
    });
  }

  set innerHTML(html: string) {
    if (NON_ESCAPABLE_CONTENT.has(this.nodeName ?? '') === true) {
      setTextContent(this, html);
    } else {
      for (let i = this._childNodes.length - 1; i >= 0; i--) {
        this.removeChild(this._childNodes[i]);
      }

      if (typeof html === 'string') {
        const frag = parseFragmentUtil(this.ownerDocument, html);
        while (frag.childNodes.length > 0) {
          this.appendChild(frag.childNodes[0]);
        }
      }
    }
  }

  get innerText() {
    const text: string[] = [];
    getTextContent(this.childNodes, text);
    return text.join('');
  }

  set innerText(value: string) {
    setTextContent(this, value);
  }

  insertAdjacentElement(
    position: 'beforebegin' | 'afterbegin' | 'beforeend' | 'afterend',
    elm: MockHTMLElement,
  ) {
    if (position === 'beforebegin' && this.parentNode) {
      insertBefore(this.parentNode, elm, this);
    } else if (position === 'afterbegin') {
      this.prepend(elm);
    } else if (position === 'beforeend') {
      this.appendChild(elm);
    } else if (position === 'afterend' && this.parentNode) {
      insertBefore(this.parentNode, elm, this.nextSibling);
    }
    return elm;
  }

  insertAdjacentHTML(
    position: 'beforebegin' | 'afterbegin' | 'beforeend' | 'afterend',
    html: string,
  ) {
    const frag = parseFragmentUtil(this.ownerDocument, html);
    if (position === 'beforebegin') {
      while (frag.childNodes.length > 0) {
        if (this.parentNode) {
          insertBefore(this.parentNode, frag.childNodes[0], this);
        }
      }
    } else if (position === 'afterbegin') {
      while (frag.childNodes.length > 0) {
        this.prepend(frag.childNodes[frag.childNodes.length - 1]);
      }
    } else if (position === 'beforeend') {
      while (frag.childNodes.length > 0) {
        this.appendChild(frag.childNodes[0]);
      }
    } else if (position === 'afterend') {
      while (frag.childNodes.length > 0) {
        if (this.parentNode) {
          insertBefore(
            this.parentNode,
            frag.childNodes[frag.childNodes.length - 1],
            this.nextSibling,
          );
        }
      }
    }
  }

  insertAdjacentText(
    position: 'beforebegin' | 'afterbegin' | 'beforeend' | 'afterend',
    text: string,
  ) {
    const elm = this.ownerDocument.createTextNode(text);
    if (position === 'beforebegin' && this.parentNode) {
      insertBefore(this.parentNode, elm, this);
    } else if (position === 'afterbegin') {
      this.prepend(elm);
    } else if (position === 'beforeend') {
      this.appendChild(elm);
    } else if (position === 'afterend' && this.parentNode) {
      insertBefore(this.parentNode, elm, this.nextSibling);
    }
  }

  hasAttribute(attrName: string) {
    if (attrName === 'style') {
      return this.__style != null && this.__style.length > 0;
    }
    return this.getAttribute(attrName) !== null;
  }

  hasAttributeNS(namespaceURI: string | null, name: string) {
    return this.getAttributeNS(namespaceURI, name) !== null;
  }

  get hidden() {
    return this.hasAttributeNS(null, 'hidden');
  }
  set hidden(isHidden: boolean | 'until-found') {
    if (isHidden === 'until-found') {
      this.setAttributeNS(null, 'hidden', 'until-found');
    } else if (isHidden === true) {
      this.setAttributeNS(null, 'hidden', '');
    } else {
      this.removeAttributeNS(null, 'hidden');
    }
  }

  get lang() {
    return this.getAttributeNS(null, 'lang') || '';
  }
  set lang(value: string) {
    this.setAttributeNS(null, 'lang', value);
  }

  get lastElementChild(): MockElement | null {
    const children = this.children;
    return children[children.length - 1] || null;
  }

  matches(selector: string) {
    const doc = (this.ownerDocument ?? this) as MockDocument;
    return doc._getDOMSelector().match(selector, this as unknown as Element);
  }

  get nextElementSibling() {
    const parentNode = this.parentNode;
    if (
      parentNode != null &&
      (parentNode.nodeType === NODE_TYPES.ELEMENT_NODE ||
        parentNode.nodeType === NODE_TYPES.DOCUMENT_FRAGMENT_NODE ||
        parentNode.nodeType === NODE_TYPES.DOCUMENT_NODE)
    ) {
      const children = elementChildren(parentNode);
      const selfIndex = children.indexOf(this);
      if (selfIndex === -1) {
        return null;
      }
      return children[selfIndex + 1] || null;
    }
    return null;
  }

  get outerHTML() {
    return serializeNodeToHtml(this as any, {
      newLines: false,
      outerHtml: true,
      indentSpaces: 0,
    });
  }

  get previousElementSibling() {
    const parentNode = this.parentNode;
    if (
      parentNode != null &&
      (parentNode.nodeType === NODE_TYPES.ELEMENT_NODE ||
        parentNode.nodeType === NODE_TYPES.DOCUMENT_FRAGMENT_NODE ||
        parentNode.nodeType === NODE_TYPES.DOCUMENT_NODE)
    ) {
      const children = elementChildren(parentNode);
      const selfIndex = children.indexOf(this);
      if (selfIndex === -1) {
        return null;
      }
      return children[selfIndex - 1] || null;
    }
    return null;
  }

  getElementsByClassName(classNames: string) {
    const classes = classNames.split(/[ \t\n\f\r]+/).filter((c) => c.length > 0);
    const results: MockElement[] = [];
    if (classes.length > 0) {
      getElementsByClassName(this, classes, results);
    }
    return results;
  }

  getElementsByTagName(tagName: string) {
    const results: MockElement[] = [];
    getElementsByTagName(this, tagName.toLowerCase(), results);
    return results;
  }

  // Overloads for tag name with optional class/id/attribute/pseudo selectors
  querySelector<K extends keyof HTMLElementTagNameMap>(
    selectors: K | `${K}.${string}` | `${K}#${string}` | `${K}[${string}` | `${K}:${string}`,
  ): HTMLElementTagNameMap[K] | null;
  querySelector<K extends keyof SVGElementTagNameMap>(
    selectors: K | `${K}.${string}` | `${K}#${string}` | `${K}[${string}` | `${K}:${string}`,
  ): SVGElementTagNameMap[K] | null;
  querySelector<E extends Element = Element>(selectors: string): E | null;
  querySelector(selector: string) {
    const doc = (this.ownerDocument ?? this) as MockDocument;
    // Use select()[0] instead of first() to ensure proper document ordering
    // for comma-separated selectors
    return doc._getDOMSelector().select(selector, this as unknown as Element)[0] ?? null;
  }

  querySelectorAll<K extends keyof HTMLElementTagNameMap>(selectors: K): HTMLElementTagNameMap[K][];
  querySelectorAll<K extends keyof SVGElementTagNameMap>(selectors: K): SVGElementTagNameMap[K][];
  querySelectorAll<E extends Element = Element>(selectors: string): E[];
  querySelectorAll(selector: string) {
    const doc = (this.ownerDocument ?? this) as MockDocument;
    return doc._getDOMSelector().select(selector, this as unknown as Element);
  }

  removeAttribute(attrName: string) {
    if (attrName === 'style') {
      delete this.__style;
    } else {
      const attr = this.attributes.getNamedItem(attrName);
      if (attr != null) {
        this.attributes.removeNamedItemNS(attr);
        if (checkAttributeChanged(this) === true) {
          attributeChanged(this, attrName, attr.value, null);
        }
      }
    }
  }

  removeAttributeNS(namespaceURI: string | null, attrName: string) {
    const attr = this.attributes.getNamedItemNS(namespaceURI, attrName);
    if (attr != null) {
      this.attributes.removeNamedItemNS(attr);
      if (checkAttributeChanged(this) === true) {
        attributeChanged(this, attrName, attr.value, null);
      }
    }
  }

  override removeEventListener(
    type: string,
    handler: any,
    options?: boolean | EventListenerOptions,
  ) {
    removeEventListener(this, type, handler, options);
  }

  setAttribute(attrName: string, value: any) {
    if (!isValidAttributeName(attrName)) {
      return;
    }
    if (attrName === 'style') {
      this.style = value;
    } else {
      const attributes = this.attributes;
      let attr = attributes.getNamedItem(attrName);
      const checkAttrChanged = checkAttributeChanged(this);

      if (attr != null) {
        if (checkAttrChanged === true) {
          const oldValue = attr.value;
          attr.value = value;

          if (oldValue !== attr.value) {
            attributeChanged(this, attr.name, oldValue, attr.value);
          }
        } else {
          attr.value = value;
        }
      } else {
        if (attributes.caseInsensitive) {
          attrName = attrName.toLowerCase();
        }
        attr = new MockAttr(attrName, value);
        attributes.__items.push(attr);

        if (checkAttrChanged === true) {
          attributeChanged(this, attrName, null, attr.value);
        }
      }
    }
  }

  setAttributeNS(namespaceURI: string | null, attrName: string, value: any) {
    if (!isValidAttributeName(attrName)) {
      return;
    }
    const attributes = this.attributes;

    // Parse localName and prefix from attrName
    let localName: string;
    let prefix: string | null;
    if (attrName.includes(':')) {
      const [parsedPrefix, ...rest] = attrName.split(':');
      prefix = parsedPrefix;
      localName = rest.join(':');
    } else {
      localName = attrName;
      // Get standard prefix from namespace if not provided in attrName
      prefix = getPrefixForNamespace(namespaceURI);
    }

    let attr = attributes.getNamedItemNS(namespaceURI, localName);
    const checkAttrChanged = checkAttributeChanged(this);

    if (attr != null) {
      if (checkAttrChanged === true) {
        const oldValue = attr.value;
        attr.value = value;

        if (oldValue !== attr.value) {
          attributeChanged(this, attr.name, oldValue, attr.value);
        }
      } else {
        attr.value = value;
      }
    } else {
      attr = new MockAttr(localName, value, namespaceURI, prefix);
      attributes.__items.push(attr);

      if (checkAttrChanged === true) {
        attributeChanged(this, attr.name, null, attr.value);
      }
    }
  }

  get style() {
    if (this.__style == null) {
      this.__style = createCSSStyleDeclaration();
    }
    return this.__style;
  }
  set style(val: any) {
    if (typeof val === 'string') {
      if (this.__style == null) {
        this.__style = createCSSStyleDeclaration();
      }
      this.__style.cssText = val;
    } else {
      this.__style = val;
    }
  }

  get tabIndex() {
    return parseInt(this.getAttributeNS(null, 'tabindex') || '-1', 10);
  }
  set tabIndex(value: number) {
    this.setAttributeNS(null, 'tabindex', value);
  }

  get tagName() {
    return this.nodeName ?? '';
  }
  set tagName(value: string) {
    this.nodeName = value;
  }

  override get textContent() {
    const text: string[] = [];
    getTextContent(this.childNodes, text);
    return text.join('');
  }
  override set textContent(value: string) {
    setTextContent(this, value);
  }

  get title() {
    return this.getAttributeNS(null, 'title') || '';
  }
  set title(value: string) {
    this.setAttributeNS(null, 'title', value);
  }

  toggleAttribute(attrName: string, force?: boolean) {
    if (!isValidAttributeName(attrName)) {
      return false;
    }
    const has = this.hasAttribute(attrName);
    if (force ?? !has) {
      if (!has) {
        this.setAttribute(attrName, '');
      }
      return true;
    }
    if (has) {
      this.removeAttribute(attrName);
    }
    return false;
  }

  animate() {
    /**/
  }
  onanimationstart() {
    /**/
  }
  onanimationend() {
    /**/
  }
  onanimationiteration() {
    /**/
  }
  onabort() {
    /**/
  }
  onauxclick() {
    /**/
  }
  onbeforecopy() {
    /**/
  }
  onbeforecut() {
    /**/
  }
  onbeforepaste() {
    /**/
  }
  onblur() {
    /**/
  }
  oncancel() {
    /**/
  }
  oncanplay() {
    /**/
  }
  oncanplaythrough() {
    /**/
  }
  onchange() {
    /**/
  }
  onclick() {
    /**/
  }
  onclose() {
    /**/
  }
  oncontextmenu() {
    /**/
  }
  oncopy() {
    /**/
  }
  oncuechange() {
    /**/
  }
  oncut() {
    /**/
  }
  ondblclick() {
    /**/
  }
  ondrag() {
    /**/
  }
  ondragend() {
    /**/
  }
  ondragenter() {
    /**/
  }
  ondragleave() {
    /**/
  }
  ondragover() {
    /**/
  }
  ondragstart() {
    /**/
  }
  ondrop() {
    /**/
  }
  ondurationchange() {
    /**/
  }
  onemptied() {
    /**/
  }
  onended() {
    /**/
  }
  onerror() {
    /**/
  }
  onfocus() {
    /**/
  }
  onfocusin() {
    /**/
  }
  onfocusout() {
    /**/
  }
  onformdata() {
    /**/
  }
  onfullscreenchange() {
    /**/
  }
  onfullscreenerror() {
    /**/
  }
  ongotpointercapture() {
    /**/
  }
  oninput() {
    /**/
  }
  oninvalid() {
    /**/
  }
  onkeydown() {
    /**/
  }
  onkeypress() {
    /**/
  }
  onkeyup() {
    /**/
  }
  onload() {
    /**/
  }
  onloadeddata() {
    /**/
  }
  onloadedmetadata() {
    /**/
  }
  onloadstart() {
    /**/
  }
  onlostpointercapture() {
    /**/
  }
  onmousedown() {
    /**/
  }
  onmouseenter() {
    /**/
  }
  onmouseleave() {
    /**/
  }
  onmousemove() {
    /**/
  }
  onmouseout() {
    /**/
  }
  onmouseover() {
    /**/
  }
  onmouseup() {
    /**/
  }
  onmousewheel() {
    /**/
  }
  onpaste() {
    /**/
  }
  onpause() {
    /**/
  }
  onplay() {
    /**/
  }
  onplaying() {
    /**/
  }
  onpointercancel() {
    /**/
  }
  onpointerdown() {
    /**/
  }
  onpointerenter() {
    /**/
  }
  onpointerleave() {
    /**/
  }
  onpointermove() {
    /**/
  }
  onpointerout() {
    /**/
  }
  onpointerover() {
    /**/
  }
  onpointerup() {
    /**/
  }
  onprogress() {
    /**/
  }
  onratechange() {
    /**/
  }
  onreset() {
    /**/
  }
  onresize() {
    /**/
  }
  onscroll() {
    /**/
  }
  onsearch() {
    /**/
  }
  onseeked() {
    /**/
  }
  onseeking() {
    /**/
  }
  onselect() {
    /**/
  }
  onselectstart() {
    /**/
  }
  onstalled() {
    /**/
  }
  onsubmit() {
    /**/
  }
  onsuspend() {
    /**/
  }
  ontimeupdate() {
    /**/
  }
  ontoggle() {
    /**/
  }
  onvolumechange() {
    /**/
  }
  onwaiting() {
    /**/
  }
  onwebkitfullscreenchange() {
    /**/
  }
  onwebkitfullscreenerror() {
    /**/
  }
  onwheel() {
    /**/
  }
  requestFullscreen() {
    /**/
  }
  scrollBy() {
    /**/
  }
  scrollTo() {
    /**/
  }
  scrollIntoView() {
    /**/
  }

  override toString(opts?: SerializeNodeToHtmlOptions) {
    return serializeNodeToHtml(this as any, opts);
  }
}

/**
 * Element children from the real child list, ignoring patched accessors.
 * @param node the parent node
 * @returns its element children
 */
export function elementChildren(node: MockNode): MockElement[] {
  return node._childNodes.filter((n): n is MockElement => n.nodeType === NODE_TYPES.ELEMENT_NODE);
}

function getElementsByClassName(elm: MockElement, classNames: string[], foundElms: MockElement[]) {
  const children = elementChildren(elm);
  for (let i = 0, ii = children.length; i < ii; i++) {
    const childElm = children[i];
    if (classNames.every((className) => childElm.classList.contains(className))) {
      foundElms.push(childElm);
    }
    getElementsByClassName(childElm, classNames, foundElms);
  }
}

function getElementsByTagName(elm: MockElement, tagName: string, foundElms: MockElement[]) {
  const children = elementChildren(elm);
  for (let i = 0, ii = children.length; i < ii; i++) {
    const childElm = children[i];
    if (tagName === '*' || (childElm.nodeName ?? '').toLowerCase() === tagName) {
      foundElms.push(childElm);
    }
    getElementsByTagName(childElm, tagName, foundElms);
  }
}

export function resetElement(elm: MockElement) {
  resetEventListeners(elm);
  delete elm.__attributeMap;
  delete elm.__shadowRoot;
  delete elm.__style;
}

function insertBefore(parentNode: MockNode, newNode: MockNode, referenceNode: MockNode | null) {
  if (newNode !== referenceNode) {
    newNode.remove();
    newNode.parentNode = parentNode;
    newNode.ownerDocument = parentNode.ownerDocument;

    if (referenceNode != null) {
      const index = parentNode._childNodes.indexOf(referenceNode);
      if (index > -1) {
        parentNode._childNodes.splice(index, 0, newNode);
      } else {
        throw new Error(`referenceNode not found in parentNode.childNodes`);
      }
    } else {
      parentNode._childNodes.push(newNode);
    }

    connectNode(parentNode.ownerDocument, newNode);
  }

  return newNode;
}

export class MockHTMLElement extends MockElement {
  override __namespaceURI = 'http://www.w3.org/1999/xhtml';

  constructor(ownerDocument: any, nodeName: string | null) {
    super(ownerDocument, nodeName ? nodeName.toUpperCase() : null);
  }

  override get tagName() {
    return this.nodeName ?? '';
  }
  override set tagName(value: string) {
    this.nodeName = value;
  }

  /**
   * A node’s parent of type Element is known as its parent element.
   * If the node has a parent of a different type, its parent element
   * is null.
   * @returns MockElement
   */
  override get parentElement() {
    if (this.nodeName === 'HTML') {
      return null;
    }
    return super.parentElement;
  }

  override get attributes(): MockAttributeMap {
    if (this.__attributeMap == null) {
      const attrMap = createAttributeProxy(true);
      this.__attributeMap = attrMap;
      return attrMap;
    }
    return this.__attributeMap;
  }

  override set attributes(attrs: MockAttributeMap) {
    this.__attributeMap = attrs;
  }
}

export class MockTextNode extends MockNode {
  constructor(ownerDocument: any, text: string) {
    super(ownerDocument, NODE_TYPES.TEXT_NODE, NODE_NAMES.TEXT_NODE, text);
  }

  override cloneNode(_deep?: boolean) {
    return new MockTextNode(null, this.nodeValue);
  }

  override get textContent() {
    return this.nodeValue;
  }
  override set textContent(text) {
    this.nodeValue = text;
  }

  get data() {
    return this.nodeValue;
  }
  set data(text) {
    this.nodeValue = text;
  }

  get wholeText() {
    if (this.parentNode != null) {
      const text: string[] = [];
      for (const childNode of this.parentNode._childNodes) {
        if (childNode.nodeType === NODE_TYPES.TEXT_NODE) {
          text.push(childNode.nodeValue);
        }
      }
      return text.join('');
    }

    return this.nodeValue;
  }
}

function getTextContent(childNodes: MockNode[], text: string[]) {
  for (let i = 0, ii = childNodes.length; i < ii; i++) {
    const childNode = childNodes[i];
    if (childNode.nodeType === NODE_TYPES.TEXT_NODE) {
      text.push(childNode.nodeValue);
    } else if (childNode.nodeType === NODE_TYPES.ELEMENT_NODE) {
      getTextContent(childNode.childNodes, text);
    }
  }
}

function setTextContent(elm: MockElement, text: string) {
  for (let i = elm._childNodes.length - 1; i >= 0; i--) {
    elm.removeChild(elm._childNodes[i]);
  }
  const textNode = new MockTextNode(elm.ownerDocument, text);
  elm.appendChild(textNode);
}

// Track currently dispatching events to prevent infinite recursion
const currentlyDispatching = new WeakMap<any, Set<string>>();

/**
 * @param target - The element that is currently dispatching an event.
 * @param eventType - The type of event that is currently dispatching.
 * @returns True if the element is currently dispatching the event, false otherwise.
 */
function isCurrentlyDispatching(target: any, eventType: string): boolean {
  const dispatchingEvents = currentlyDispatching.get(target);
  return dispatchingEvents != null && dispatchingEvents.has(eventType);
}

/**
 * @param target - The element that is currently dispatching an event.
 * @param eventType - The type of event that is currently dispatching.
 */
function markAsDispatching(target: any, eventType: string): void {
  let dispatchingEvents = currentlyDispatching.get(target);
  if (dispatchingEvents == null) {
    dispatchingEvents = new Set<string>();
    currentlyDispatching.set(target, dispatchingEvents);
  }
  dispatchingEvents.add(eventType);
}

/**
 * @param target - The element that is currently dispatching an event.
 * @param eventType - The type of event that is currently dispatching.
 */
function unmarkAsDispatching(target: any, eventType: string): void {
  const dispatchingEvents = currentlyDispatching.get(target);
  if (dispatchingEvents != null) {
    dispatchingEvents.delete(eventType);
    if (dispatchingEvents.size === 0) {
      currentlyDispatching.delete(target);
    }
  }
}
