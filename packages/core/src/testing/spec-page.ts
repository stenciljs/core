import { BUILD } from 'virtual:app-data';
import type {
  ComponentCompilerMeta,
  ComponentRuntimeMeta,
  ComponentTestingConstructor,
  HostRef,
  LazyBundlesRuntimeData,
  NewSpecPageOptions,
  SpecPage,
} from '@stencil/core';

import { getBuildFeatures } from '../compiler/app-core/app-data';
import { rootAppliedStyles } from '../runtime/styles';
import { formatLazyBundleRuntimeMeta } from '../utils';
import { CMP_FLAGS } from '../utils/constants';
import {
  bootstrapLazy,
  flushAll,
  flushLoadModule,
  flushQueue,
  getHostRef,
  insertVdomAnnotations,
  registerComponents,
  registerModule,
  renderVdom,
  resetPlatform,
  startAutoApplyChanges,
  styles,
  win,
  writeTask,
} from './platform';
import { resetBuildConditionals } from './reset-build-conditionals';

/**
 * Generates a random number for use in generating a bundle id
 * @returns a random number between 100000 and 999999
 */
const generateRandBundleId = () => Math.round(Math.random() * 899999) + 100000;

/**
 * Creates a new spec page for unit testing
 * @param opts the options to apply to the spec page that influence its configuration and operation
 * @returns the created spec page
 */
export async function newSpecPage(opts: NewSpecPageOptions): Promise<SpecPage> {
  if (opts == null) {
    throw new Error(`NewSpecPageOptions required`);
  }

  // reset the platform for this new test
  resetPlatform(opts.platform ?? {});
  resetBuildConditionals(BUILD);
  // the reset document keeps its `<head>` element, so forget the styles applied to it
  rootAppliedStyles.delete(win.document.head);

  if (Array.isArray(opts.components)) {
    registerComponents(opts.components);
  }

  if (opts.hydrateClientSide) {
    opts.includeAnnotations = true;
  }
  if (opts.hydrateServerSide) {
    opts.includeAnnotations = true;
  } else {
    opts.includeAnnotations = !!opts.includeAnnotations;
  }
  BUILD.cssAnnotations = opts.includeAnnotations;

  const cmpTags = new Set<string>();

  (win as any)['__stencil_spec_options'] = opts;
  const doc = win.document;

  const page: SpecPage = {
    win: win,
    doc: doc,
    body: doc.body as any,
    build: BUILD,
    styles: styles as Map<string, string>,
    setContent: (html) => {
      doc.body.innerHTML = html;
      return flushAll();
    },
    waitForChanges: flushAll,
    flushLoadModule: flushLoadModule,
    flushQueue: flushQueue,
  };

  const lazyBundles: LazyBundlesRuntimeData = opts.components.map(
    (Cstr: ComponentTestingConstructor) => {
      /**
       * just pass through functional components that don't have styles nor any other metadata
       */
      if (Cstr.COMPILER_META == null) {
        /**
         * the bundleId can be arbitrary, but must be unique
         */
        const arbitraryBundleId = `fc.${generateRandBundleId()}`;
        return formatLazyBundleRuntimeMeta(arbitraryBundleId, []);
      }

      cmpTags.add(Cstr.COMPILER_META.tagName);
      Cstr.isProxied = false;

      proxyComponentLifeCycles(Cstr);

      const bundleId = `${Cstr.COMPILER_META.tagName}.${generateRandBundleId()}`;
      const stylesMeta = Cstr.COMPILER_META.styles;
      if (Array.isArray(stylesMeta)) {
        if (stylesMeta.length > 1) {
          const styleModes: any = {};
          stylesMeta.forEach((style) => {
            styleModes[style.modeName] = style.styleStr;
          });
          Cstr.style = styleModes;
        } else if (stylesMeta.length === 1) {
          Cstr.style = stylesMeta[0].styleStr;
        }
      }
      registerModule(bundleId, Cstr);

      const lazyBundleRuntimeMeta = formatLazyBundleRuntimeMeta(bundleId, [Cstr.COMPILER_META]);
      return lazyBundleRuntimeMeta;
    },
  );

  const cmpCompilerMeta = opts.components
    .filter((Cstr) => Cstr.COMPILER_META != null)
    .map((Cstr) => Cstr.COMPILER_META as ComponentCompilerMeta);
  const cmpBuild = getBuildFeatures(cmpCompilerMeta);
  if (opts.strictBuild) {
    Object.assign(BUILD, cmpBuild);
  } else {
    Object.keys(cmpBuild).forEach((key) => {
      if ((cmpBuild as any)[key] === true) {
        (BUILD as any)[key] = true;
      }
    });
  }
  BUILD.asyncLoading = true;
  if (opts.hydrateClientSide) {
    BUILD.hydrateClientSide = true;
    BUILD.hydrateServerSide = false;
  } else if (opts.hydrateServerSide) {
    BUILD.hydrateServerSide = true;
    BUILD.hydrateClientSide = false;
  }
  BUILD.slotCloneNode = false;

  if (opts.buildFlags) {
    Object.assign(BUILD, opts.buildFlags);
  }

  if (typeof opts.url === 'string') {
    page.win.location.href = opts.url;
  }

  if (typeof opts.direction === 'string') {
    page.doc.documentElement.setAttribute('dir', opts.direction);
  }

  if (typeof opts.language === 'string') {
    page.doc.documentElement.setAttribute('lang', opts.language);
  }

  if (typeof opts.cookie === 'string') {
    try {
      page.doc.cookie = opts.cookie;
    } catch {}
  }

  if (typeof opts.referrer === 'string') {
    try {
      (page.doc as any).referrer = opts.referrer;
    } catch {}
  }

  if (typeof opts.userAgent === 'string') {
    try {
      (page.win.navigator as any).userAgent = opts.userAgent;
    } catch {}
  }

  if (opts.hydrateServerSide && opts.serializeShadowRoot === 'scoped') {
    for (const [, cmps] of lazyBundles) {
      for (const cmp of cmps) {
        if (cmp[0] & CMP_FLAGS.shadowDomEncapsulation) {
          cmp[0] |= CMP_FLAGS.shadowNeedsScopedCss;
        }
      }
    }
  }

  bootstrapLazy(lazyBundles);

  if (typeof opts.template === 'function') {
    const cmpMeta: ComponentRuntimeMeta = {
      $flags$: 0,
      $tagName$: 'body',
    };
    const ref: HostRef = {
      $ancestorComponent$: undefined,
      $flags$: 0,
      $modeName$: undefined,
      $cmpMeta$: cmpMeta,
      $hostElement$: page.body,
    };
    renderVdom(ref, opts.template());
  } else if (typeof opts.html === 'string') {
    page.body.innerHTML = opts.html;
  }

  if (opts.flushQueue !== false) {
    await page.waitForChanges();
  }

  let rootComponent: any = null;
  Object.defineProperty(page, 'root', {
    get() {
      if (rootComponent == null) {
        rootComponent = findRootComponent(cmpTags, page.body);
      }
      if (rootComponent != null) {
        return rootComponent;
      }
      const firstElementChild = page.body.firstElementChild;
      if (firstElementChild != null) {
        return firstElementChild as any;
      }
      return null;
    },
  });

  Object.defineProperty(page, 'rootInstance', {
    get() {
      const hostRef = getHostRef(page.root);
      if (hostRef != null) {
        return hostRef.$lazyInstance$;
      }
      return null;
    },
  });

  if (opts.hydrateServerSide) {
    insertVdomAnnotations(doc, []);
  }

  if (opts.autoApplyChanges) {
    startAutoApplyChanges();
    page.waitForChanges = () => {
      console.error(
        'waitForChanges() cannot be used manually if the "startAutoApplyChanges" option is enabled',
      );
      return Promise.resolve();
    };
  }
  return page;
}

/**
 * A helper method that proxies Stencil lifecycle methods by mutating the provided component class
 * @param Cstr the component class whose lifecycle methods will be proxied
 */
function proxyComponentLifeCycles(Cstr: ComponentTestingConstructor): void {
  // we may have called this function on the class before, reset the state of the class
  if (typeof Cstr.prototype?.__componentWillLoad === 'function') {
    Cstr.prototype.componentWillLoad = Cstr.prototype.__componentWillLoad;
    Cstr.prototype.__componentWillLoad = null;
  }
  if (typeof Cstr.prototype?.__componentWillUpdate === 'function') {
    Cstr.prototype.componentWillUpdate = Cstr.prototype.__componentWillUpdate;
    Cstr.prototype.__componentWillUpdate = null;
  }
  if (typeof Cstr.prototype?.__componentWillRender === 'function') {
    Cstr.prototype.componentWillRender = Cstr.prototype.__componentWillRender;
    Cstr.prototype.__componentWillRender = null;
  }

  // the class should be in a known 'good' state to proxy functions
  if (typeof Cstr.prototype?.componentWillLoad === 'function') {
    Cstr.prototype.__componentWillLoad = Cstr.prototype.componentWillLoad;
    /** @returns the result from the original componentWillLoad */
    Cstr.prototype.componentWillLoad = function () {
      const result = this.__componentWillLoad();
      if (result != null && typeof result.then === 'function') {
        writeTask(() => result);
      } else {
        writeTask(() => Promise.resolve());
      }
      return result;
    };
  }

  if (typeof Cstr.prototype?.componentWillUpdate === 'function') {
    Cstr.prototype.__componentWillUpdate = Cstr.prototype.componentWillUpdate;
    /** @returns the result from the original componentWillUpdate */
    Cstr.prototype.componentWillUpdate = function () {
      const result = this.__componentWillUpdate();
      if (result != null && typeof result.then === 'function') {
        writeTask(() => result);
      } else {
        writeTask(() => Promise.resolve());
      }
      return result;
    };
  }

  if (typeof Cstr.prototype?.componentWillRender === 'function') {
    Cstr.prototype.__componentWillRender = Cstr.prototype.componentWillRender;
    /** @returns the result from the original componentWillRender */
    Cstr.prototype.componentWillRender = function () {
      const result = this.__componentWillRender();
      if (result != null && typeof result.then === 'function') {
        writeTask(() => result);
      } else {
        writeTask(() => Promise.resolve());
      }
      return result;
    };
  }
}

/**
 * Return the first Element whose {@link Element#nodeName} property matches a tag found in the provided `cmpTags`
 * argument.
 *
 * If the `nodeName` property on the element matches any of the names found in the provided `cmpTags` argument, that
 * element is returned. If no match is found on the current element, the children will be inspected in a depth-first
 * search manner. This process continues until either:
 * - an element is found (and execution ends)
 * - no element is found after an exhaustive search
 *
 * @param cmpTags component tag names to use in the match criteria
 * @param node the node whose children are to be inspected
 * @returns An element whose name matches one of the strings in the provided `cmpTags`. If no match is found, `null` is
 * returned
 */
function findRootComponent(cmpTags: Set<string>, node: Element): Element | null {
  if (node != null) {
    const children = node.children;
    const childrenLength = children.length;

    for (let i = 0; i < childrenLength; i++) {
      const elm = children[i];
      if (cmpTags.has(elm.nodeName.toLowerCase())) {
        return elm;
      }
    }

    for (let i = 0; i < childrenLength; i++) {
      const r = findRootComponent(cmpTags, children[i]);
      if (r != null) {
        return r;
      }
    }
  }
  return null;
}
