import { flushAll, flushLoadModule, getHostRef, registerInstance, registerModule, win } from '@platform';

import { LazyBundlesRuntimeData } from '../../internal';
import { CMP_FLAGS, HOST_FLAGS } from '../../utils';
import { bootstrapLazy } from '../bootstrap-lazy';
import { LAZY_LOAD_RETRY_INTERVAL_MS, MAX_LAZY_LOAD_RETRIES } from '../runtime-constants';

describe('lazy-load failure recovery', () => {
  const bundleId = 'cmp-retry-bundle';
  let lazyBundles: LazyBundlesRuntimeData;
  let timeoutSpy: jest.SpyInstance;

  beforeEach(() => {
    lazyBundles = [[bundleId, [[0, 'cmp-retry', {}]]]];
    // The retry backoff (connected-callback.ts) is driven by a plain global
    // `setTimeout`. Rather than pulling in fake-timer machinery (which
    // conflicts with this project's custom Jest environment and the
    // `process.nextTick`-driven testing task queue), the retry callback is
    // invoked synchronously here so reconnect-triggered retries can be
    // asserted deterministically. The delay itself is still verified via
    // `timeoutSpy.mock.calls`.
    timeoutSpy = jest.spyOn(global, 'setTimeout').mockImplementation(((cb: () => void) => {
      cb();
      return 0 as any;
    }) as any);
  });

  afterEach(() => {
    timeoutSpy.mockRestore();
  });

  it('clears HOST_FLAGS.hasInitializedComponent when the lazy module fails to load', async () => {
    bootstrapLazy(lazyBundles);

    const elm = win.document.createElement('cmp-retry');
    win.document.body.appendChild(elm);

    // No `registerModule(bundleId, ...)` call was made, so the testing
    // platform's `loadModule()` resolves to `undefined` here -- simulating a
    // failed dynamic import() of the real `*.entry.js` chunk.
    await flushLoadModule(bundleId);
    await flushAll().catch(() => {
      /* initializeComponent's internal catch already logs/handles this */
    });

    const hostRef = getHostRef(elm);
    expect(hostRef?.$lazyInstance$).toBeUndefined();
    expect((hostRef?.$flags$ ?? 0) & HOST_FLAGS.hasInitializedComponent).toBe(0);
    // A retry is still available, so the failure should be marked as recoverable.
    expect((hostRef?.$flags$ ?? 0) & HOST_FLAGS.hasFailedLoad).toBe(HOST_FLAGS.hasFailedLoad);
  });

  it('retries initialization when the host element is reconnected after a failed load, backing off by LAZY_LOAD_RETRY_INTERVAL_MS', async () => {
    bootstrapLazy(lazyBundles);

    const elm = win.document.createElement('cmp-retry');
    win.document.body.appendChild(elm);

    // First attempt fails (module never registered).
    await flushLoadModule(bundleId);
    await flushAll().catch(() => {});

    expect(getHostRef(elm)?.$lazyInstance$).toBeUndefined();

    // "Network recovers": the module becomes available, then the element is
    // reconnected (disconnect + reconnect is the retry trigger).
    class CmpRetry {
      constructor(hostRef: any) {
        registerInstance(this, hostRef);
      }
      render() {
        return null;
      }
    }
    registerModule(bundleId, CmpRetry as any);

    elm.remove();
    win.document.body.appendChild(elm);

    // The retry should be scheduled with the standard backoff delay.
    expect(timeoutSpy).toHaveBeenCalledWith(expect.any(Function), LAZY_LOAD_RETRY_INTERVAL_MS);

    await flushLoadModule(bundleId);
    await flushAll().catch(() => {});

    const hostRef = getHostRef(elm);
    expect(hostRef?.$lazyInstance$).toBeInstanceOf(CmpRetry);
    expect((hostRef?.$flags$ ?? 0) & HOST_FLAGS.hasInitializedComponent).toBe(HOST_FLAGS.hasInitializedComponent);
  });

  it(`gives up after ${MAX_LAZY_LOAD_RETRIES} failed attempts and stops retrying on further reconnects`, async () => {
    bootstrapLazy(lazyBundles);

    const elm = win.document.createElement('cmp-retry');
    win.document.body.appendChild(elm);

    // First attempt (module never registered, so every attempt fails).
    await flushLoadModule(bundleId);
    await flushAll().catch(() => {});

    // Reconnect enough times to exhaust the remaining retries.
    for (let attempt = 1; attempt < MAX_LAZY_LOAD_RETRIES; attempt++) {
      expect((getHostRef(elm)?.$flags$ ?? 0) & HOST_FLAGS.hasFailedLoad).toBe(HOST_FLAGS.hasFailedLoad);
      elm.remove();
      win.document.body.appendChild(elm);
      await flushLoadModule(bundleId);
      await flushAll().catch(() => {});
    }

    const hostRef = getHostRef(elm);
    // Retries are exhausted: no more attempts should be scheduled going forward.
    expect((hostRef?.$flags$ ?? 0) & HOST_FLAGS.hasFailedLoad).toBe(0);

    // A further reconnect should NOT queue another load attempt.
    const callsBeforeFinalReconnect = timeoutSpy.mock.calls.length;
    elm.remove();
    win.document.body.appendChild(elm);
    await flushAll().catch(() => {});

    expect(timeoutSpy.mock.calls.length).toBe(callsBeforeFinalReconnect);
    expect(getHostRef(elm)?.$lazyInstance$).toBeUndefined();
  });

  it('does not resolve componentOnReady() while a retry is still pending, and resolves once the retry succeeds', async () => {
    bootstrapLazy(lazyBundles);

    const elm: any = win.document.createElement('cmp-retry');
    win.document.body.appendChild(elm);

    let resolved = false;
    elm.componentOnReady().then(() => {
      resolved = true;
    });

    // First attempt fails -- a retry is still available, so callers awaiting
    // componentOnReady() should NOT be notified with the un-hydrated element yet.
    await flushLoadModule(bundleId);
    await flushAll().catch(() => {});
    expect(resolved).toBe(false);

    class CmpRetry {
      constructor(hostRef: any) {
        registerInstance(this, hostRef);
      }
      render() {
        return null;
      }
    }
    registerModule(bundleId, CmpRetry as any);

    elm.remove();
    win.document.body.appendChild(elm);
    await flushLoadModule(bundleId);
    await flushAll().catch(() => {});

    expect(resolved).toBe(true);
  });

  it(`resolves componentOnReady() once retries are exhausted after ${MAX_LAZY_LOAD_RETRIES} failed attempts`, async () => {
    bootstrapLazy(lazyBundles);

    const elm: any = win.document.createElement('cmp-retry');
    win.document.body.appendChild(elm);

    let resolved = false;
    elm.componentOnReady().then(() => {
      resolved = true;
    });

    await flushLoadModule(bundleId);
    await flushAll().catch(() => {});

    for (let attempt = 1; attempt < MAX_LAZY_LOAD_RETRIES; attempt++) {
      expect(resolved).toBe(false);
      elm.remove();
      win.document.body.appendChild(elm);
      await flushLoadModule(bundleId);
      await flushAll().catch(() => {});
    }

    expect(resolved).toBe(true);
  });

  it('does not call a form callback in an endless loop once retries are exhausted', async () => {
    bootstrapLazy([[bundleId, [[CMP_FLAGS.formAssociated, 'cmp-retry-form', {}]]]]);

    const elm: any = win.document.createElement('cmp-retry-form');
    win.document.body.appendChild(elm);

    // An endless loop of microtasks would hang the test run, so the calls passed on are limited.
    const { formAssociatedCallback } = elm;
    const callbackSpy = jest.fn((form: HTMLFormElement | null) => {
      if (callbackSpy.mock.calls.length < 10) {
        formAssociatedCallback.call(elm, form);
      }
    });
    Object.defineProperty(elm, 'formAssociatedCallback', { value: callbackSpy });

    // The browser calls this before the module has loaded.
    elm.formAssociatedCallback(null);

    await flushLoadModule(bundleId);
    await flushAll().catch(() => {});

    for (let attempt = 1; attempt < MAX_LAZY_LOAD_RETRIES; attempt++) {
      elm.remove();
      win.document.body.appendChild(elm);
      await flushLoadModule(bundleId);
      await flushAll().catch(() => {});
    }

    await elm.componentOnReady();
    expect(getHostRef(elm)?.$lazyInstance$).toBeUndefined();
    expect(callbackSpy).toHaveBeenCalledTimes(1);
  });
});
