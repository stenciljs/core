import { NODE_TYPES } from './constants';
import { MockHTMLElement, MockNode } from './node';

export class MockCustomElementRegistry implements CustomElementRegistry {
  private __registry!: Map<string, { cstr: any; options: any }>;
  private __whenDefined!: Map<string, Function[]>;

  constructor(private win: Window) {}

  define(tagName: string, cstr: any, options?: any) {
    if (tagName.toLowerCase() !== tagName) {
      throw new Error(
        `Failed to execute 'define' on 'CustomElementRegistry': "${tagName}" is not a valid custom element name`,
      );
    }

    if (this.__registry == null) {
      this.__registry = new Map();
    }
    this.__registry.set(tagName, { cstr, options });

    if (this.__whenDefined != null) {
      const whenDefinedResolveFns = this.__whenDefined.get(tagName);
      if (whenDefinedResolveFns != null) {
        whenDefinedResolveFns.forEach((whenDefinedResolveFn) => {
          whenDefinedResolveFn();
        });
        whenDefinedResolveFns.length = 0;
        this.__whenDefined.delete(tagName);
      }
    }

    const doc = this.win.document;
    if (doc != null) {
      const hosts = doc.querySelectorAll(tagName);
      hosts.forEach((host) => {
        if (upgradedElements.has(host) === false) {
          tempDisableCallbacks.add(doc);

          const upgradedCmp = createCustomElement(this, doc, tagName) as MockNode;

          const hostChildNodes = (host as unknown as MockNode)._childNodes;
          while (hostChildNodes.length) {
            upgradedCmp.appendChild(hostChildNodes[0]);
          }

          tempDisableCallbacks.delete(doc);

          if (proxyElements.has(host)) {
            proxyElements.set(host, upgradedCmp);
          }
        }

        fireConnectedCallback(host);
      });
    }
  }

  get(tagName: string) {
    if (this.__registry != null) {
      const def = this.__registry.get(tagName.toLowerCase());
      if (def != null) {
        return def.cstr;
      }
    }
    return undefined;
  }

  getName(cstr: CustomElementConstructor): string | null {
    if (this.__registry != null) {
      for (const [tagName, def] of this.__registry.entries()) {
        if (def.cstr === cstr) {
          return tagName;
        }
      }
    }
    return null;
  }

  upgrade(_rootNode: any) {
    //
  }

  initialize(_root: ShadowRoot) {
    //
  }

  clear() {
    if (this.__registry != null) {
      this.__registry.clear();
    }

    if (this.__whenDefined != null) {
      this.__whenDefined.clear();
    }
  }

  whenDefined(tagName: string): Promise<CustomElementConstructor> {
    tagName = tagName.toLowerCase();

    if (this.__registry != null && this.__registry.has(tagName) === true) {
      return Promise.resolve<CustomElementConstructor>(this.__registry.get(tagName)!.cstr);
    }

    return new Promise<CustomElementConstructor>((resolve) => {
      if (this.__whenDefined == null) {
        this.__whenDefined = new Map();
      }

      let whenDefinedResolveFns = this.__whenDefined.get(tagName);
      if (whenDefinedResolveFns == null) {
        whenDefinedResolveFns = [];
        this.__whenDefined.set(tagName, whenDefinedResolveFns);
      }

      whenDefinedResolveFns.push(resolve);
    });
  }
}

export function createCustomElement(
  customElements: MockCustomElementRegistry,
  ownerDocument: any,
  tagName: string,
) {
  const Cstr = customElements.get(tagName);

  if (Cstr != null) {
    const cmp = new Cstr(ownerDocument);
    cmp.nodeName = tagName.toUpperCase();
    upgradedElements.add(cmp);
    return cmp;
  }

  const host = new Proxy(
    {},
    {
      get(obj: any, prop: string) {
        const elm = proxyElements.get(host);
        if (elm != null) {
          return Reflect.get(elm, prop, host);
        }
        return obj[prop];
      },
      set(obj: any, prop: string, val: any) {
        const elm = proxyElements.get(host);
        if (elm != null) {
          Reflect.set(elm, prop, val, host);
        } else {
          obj[prop] = val;
        }
        return true;
      },
      has(obj: any, prop: string) {
        const elm = proxyElements.get(host);
        if (prop in elm) {
          return true;
        }
        if (prop in obj) {
          return true;
        }
        return false;
      },
      defineProperty(obj: any, prop: string, descriptor: PropertyDescriptor) {
        const elm = proxyElements.get(host);
        return Reflect.defineProperty(elm != null ? elm : obj, prop, descriptor);
      },
      deleteProperty(obj: any, prop: string) {
        const elm = proxyElements.get(host);
        return Reflect.deleteProperty(elm != null ? elm : obj, prop);
      },
      getOwnPropertyDescriptor(obj: any, prop: string) {
        const elm = proxyElements.get(host);
        return Reflect.getOwnPropertyDescriptor(elm != null ? elm : obj, prop);
      },
      ownKeys(obj: any) {
        const elm = proxyElements.get(host);
        return Reflect.ownKeys(elm != null ? elm : obj);
      },
      getPrototypeOf(obj: any) {
        const elm = proxyElements.get(host);
        return Reflect.getPrototypeOf(elm != null ? elm : obj);
      },
    },
  );

  const elm = new MockHTMLElement(ownerDocument, tagName);

  proxyElements.set(host, elm);

  return host;
}

const proxyElements = new WeakMap();

const upgradedElements = new WeakSet();

export function connectNode(ownerDocument: any, node: MockNode) {
  node.ownerDocument = ownerDocument;

  if (node.nodeType === NODE_TYPES.ELEMENT_NODE) {
    if (ownerDocument != null && node.nodeName.includes('-')) {
      const win = ownerDocument.defaultView as Window;
      if (
        win != null &&
        typeof (node as any).connectedCallback === 'function' &&
        node.isConnected
      ) {
        fireConnectedCallback(node);
      }

      const shadowRoot = (node as any as Element).shadowRoot;
      if (shadowRoot != null) {
        shadowRoot.childNodes.forEach((childNode) => {
          connectNode(ownerDocument, childNode as any);
        });
      }
    }

    // copy: callbacks may mutate the list
    [...node._childNodes].forEach((childNode) => {
      connectNode(ownerDocument, childNode);
    });
  } else {
    node._childNodes.forEach((childNode) => {
      childNode.ownerDocument = ownerDocument;
    });
  }
}

function fireConnectedCallback(node: any) {
  if (typeof (node as any).connectedCallback === 'function') {
    if (tempDisableCallbacks.has(node.ownerDocument) === false) {
      try {
        node.connectedCallback();
      } catch (e) {
        console.error(e);
      }
    }
  }
}

export function disconnectNode(node: MockNode) {
  if (node.nodeType === NODE_TYPES.ELEMENT_NODE) {
    if (node.nodeName.includes('-') === true) {
      if (
        typeof (node as any).disconnectedCallback === 'function' &&
        tempDisableCallbacks.has(node.ownerDocument) === false
      ) {
        try {
          (node as any).disconnectedCallback();
        } catch (e) {
          console.error(e);
        }
      }

      const shadowRoot = (node as any).shadowRoot as MockNode | null;
      if (shadowRoot != null) {
        [...shadowRoot._childNodes].forEach(disconnectNode);
      }
    }
    [...node._childNodes].forEach(disconnectNode);
  }
}

export function attributeChanged(
  node: MockNode,
  attrName: string,
  oldValue: string | null,
  newValue: string | null,
) {
  attrName = attrName.toLowerCase();

  const observedAttributes = (node as any).constructor.observedAttributes as string[];
  if (
    Array.isArray(observedAttributes) === true &&
    observedAttributes.some((obs) => obs.toLowerCase() === attrName) === true
  ) {
    try {
      (node as any).attributeChangedCallback(attrName, oldValue, newValue);
    } catch (e) {
      console.error(e);
    }
  }
}

export function checkAttributeChanged(node: MockNode) {
  return (
    node.nodeName.includes('-') === true &&
    typeof (node as any).attributeChangedCallback === 'function'
  );
}

const tempDisableCallbacks = new Set();
