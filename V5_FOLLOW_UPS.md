# v5 Follow-ups

Open work left over from v5. User-facing changes are recorded in [BREAKING_CHANGES.md](BREAKING_CHANGES.md) and the docs site; this file is only for what's still to do. Delete items when done.

## Decisions needed

- **SSR child waiting on a parent that's never defined.** With `hydrateClientSide`, a child queues its first render on the nearest un-upgraded SSR ancestor (`runtime/connected-callback.ts`). If that ancestor is never defined, the child's render, `connectedCallback` and `componentOnReady` never run. Options: accept it (the autoloader behaves this way already), `customElements.whenDefined()` + timeout, or an opt-out.
- **Mixed Stencil runtimes.** A host upgraded by a runtime whose `registerHost` overwrites `s-p`/`s-rc` would drop a queued child render. Decide whether older runtimes matter.
- **`signalBacking` default.** Flip to `true` once there's adoption feedback.
- **Islands / streaming SSR.** `streamToString` (`server/runner/render.ts`) renders the whole page then enqueues it once. Proposal pending sign-off.

## Clean-up

- `serverPlugin` (`compiler/bundle/server-plugin.ts`): the branch that leaves node modules imported from `.server` files external never runs, because the hook filter only passes IDs containing `.server` or a listed external. Those modules are bundled. Fix the filter or drop the branch.
- `CompilerSystem` remote-module leftovers: `getRemoteModuleUrl`, `compiler/sys/fetch/*`, `isRemoteUrl` branches in `core-resolve-plugin.ts`, `stencil-sys.ts`, `typescript-sys.ts`. The browser build is only the single-file transpiler (`compiler/browser.ts`), which doesn't fetch modules.
- `lazyRequire` only covers `workbox-build` now; replace with a plain dynamic import.
- `src/utils/index.ts` barrel (~280 importers). Not currently leaking into runtime/server bundles, but direct imports would stop that regressing.
- `*.sys.` patterns in ~40 files: assess whether moving to TypeScript incremental APIs is still worth it.
- `test-perf-ssr.yml` pins `runs-on: ubuntu-24.04` because CodSpeed's runner (action v5.0.3) rejects Ubuntu 26.04. Drop the pin when bumping the action to a release that supports 26.04 (v5.8.0+ looks likely; unconfirmed).
- `<slot_s>` fallback CSS can't see a slot holding text plus an empty forwarded slot (`<slot_s>text<slot_s></slot_s></slot_s>`): its fallback still shows. CSS can't select text nodes; a fix needs the runtime to flag such slots. Workaround: wrap the text in an element (`<my-card><span>Label:</span><slot /></my-card>`).
- Scoped CSS: author selectors for the slot element itself (`slot { … }`) don't match `<slot_s>`. Consider rewriting `slot` type selectors to `slot_s` in the scoped CSS transform, so shared shadow / scoped styles keep working...either that or users just manually target `slot_s`

## Features

- Watch-mode fast path: reuse the watch `Program` in `transpileModule`; full rebuild only when component API changes, docs-only regen for JSDoc changes, module hot-swap otherwise.
- CSS-only components: no compile-time equivalent of `setTagTransformer()`.
- Vue/Angular output targets: wrap complex props in `ssrProp()` in generated wrappers.
- unplugin: confirm a component `.css` edit hot-updates the component under each bundler (Vite's `handleHotUpdate` only refreshes docs for `.css`).
- `create-stencil`: publish the shim that runs `npx @stencil/cli@latest init` (npm `latest` is still 4.0.2).
- `@stencil/storybook-plugin` (separate repo): show CEM `tags` in the docs panel; tests for `parseLiteralValues()` / `inferSBType()` / `inferControlType()`; migration guide from the community plugin.
- Build chain: tsgo.
- SSR render speed (measured on Ionic: -16% to -49% per render together): memoize `scopeCss` / `expandPartSelectors` across renders (`runtime/initialize-component.ts`); a single-pass mock-doc serializer in place of the generator one; `MockAttributeMap` lookups without the Proxy round trips and `find`; loops instead of `filter` for `children` / `childElementCount` / `firstElementChild`; cache nwsapi's selector parse across documents. Add an SSR benchmark to CodSpeed first.
- SSR peak memory: ~445 MB vs ~279 MB for Stencil 4 rendering Ionic's pages. Investigate.
- Inheritance: `Mixin` and parent classes are matched by their local name, so `import { Mixin as compose }` and `import { Base as B }` inherit nothing.
- SSR custom states: `:state(x)` can't match before hydration (no HTML serialization for custom states), so `:host(:state(open))` styles flash until the client runs `states.add()`. Serialize all active states (`initialValue` and any `states.add()` during server lifecycle hooks) to a host marker attribute (e.g. `data-state-open`) and have the compiler emit a fallback selector beside each `:state()` selector. Needs mock-doc `ElementInternals.states` to record adds (see #6960). Emit fallbacks as separate rules, not one selector list (an unsupported `:state()` drops the whole list). Remove the marker once the client applies states.

## Docs gaps (stencil-site)

- Hydrate app memory: Node's young generation grows to 128 MB under SSR load. `--max-semi-space-size=16` cut peak RSS ~47% on the SSR benchmark (median +6-12%, p95 -9-15%)
- Hydrate app: `module.enableCompileCache()` and a warm-up render before serving (cold first render 55 ms -> 10 ms on a small page)
- `config.modes`
- `docs-readme` `customColumns`
- `jsMinifier` (oxc default vs terser)
- unplugin `componentExport` and the per-bundler support matrix for `stencil-*` virtual CSS imports

## Tests

- `validatePublicName` (`compiler/transformers/reserved-public-members.ts`): no unit tests.
- `generate-types.ts` (`generateLoaderTypes`, `generateStandaloneApiTypes`): no tests that the `.d.ts` matches the JS entry's exports.
- Export maps: only `./custom-elements.json` / `./package.json` are resolved end to end (`test/build/docs-json`). Resolve `.`, `./loader`, `./standalone`, `./<tag>`, `./ssr` from a consumer.
- `ssr-wasm.e2e.ts`: `setTagTransformer` only checks the host tag; add a nested tag.
- Bundle size: `test/build/build-size/*` pin `jsMinifier: 'terser'`, so oxc output isn't budgeted. CodSpeed A/B of oxc vs terser not done.
- `ssr` `external`: no e2e test renders a component with an external through the ESM and CJS outputs (incl. a bundled CJS dependency that `require()`s one).
- Granular `lightDomPatches`: `test/runtime` is a dev build, so every patch flag is on. Nothing covers a prod build with a single flag (e.g. `{ domMutations: true }` alone, which must also patch the `innerHTML` / `innerText` setters).

## Decided against

Kept so they aren't re-proposed without new information.

- Restoring host classes / `hydrated` after an external `className` write (#6994): native behavior, and re-adding would override intentional removals. Use `classList`, the React output-target wrappers, or `hydratedFlag: { selector: 'attribute' }`.
- Auto-reflecting props to attributes during SSR: primitives only, adds unreflected attributes that go stale, conflicts with `"false"`-is-truthy booleans.
- `transferProps` SSR option: top-level JSON only, not in `ssr-wasm`, a second path alongside `@PropSerialize`/`@AttrDeserialize`.
- `devalue` in core: components pick their format in `@PropSerialize`.
- Wrapping `render()` in `effect()` to track `.value` reads: a third reactivity channel; render-time writes trip cycle detection.
- Native decorators (dropping `experimentalDecorators`): churn with no payoff, Stencil transpiles regardless.
- Typed multi-token class lists via template-literal types: combinatorial unions, poor completion. Single-token `KnownClass | (string & {})` is the ceiling.

## Post-v5 ideas

- Manual slot assignment for all encapsulation types: `encapsulation: { …, slotAssignment: 'manual' }` plus a declarative `<slot assign={node | nodes} />`, so a component can build its own structure (e.g. `<table>` rows / cells) and place host children without `slot` attributes. `scoped` / `none`: relocate assigned nodes into that `<slot_s>`. `shadow`: native `attachShadow({ slotAssignment: 'manual' })` + `slot.assign()` on the client; DSD can declare the mode but not the assignments, so always SSR these as `scoped` (as closed shadow roots are) and have hydration move each `<slot_s>`'s children back to the host and `assign()` them to its replacement `<slot>`. (Alternative: generated named slots, `<slot name="s-a0">` + `slot="s-a0"` on the node, but that writes onto the user's nodes and needs names stable between server and client.) Open:
  - hiding unassigned host children in `scoped` / `none` (match how nodes for a missing named slot are handled);
  - re-rendering on light DOM changes (`slotchange` doesn't fire for unassigned nodes): opt-in children observer;
  - relocation keyed by node → slot instead of slot name, including moving nodes when assignments change;
  - scoped → shadow hydration recovers slots by name today; manual needs assignment by position (each `<slot_s>`'s children);
  - warn when `serializeShadowRoot` asks for DSD on a manual-assignment component.
  - Once it lands, point the `<slot_s>` table / `<select>` breaking-change note at it as the workaround.

- Source maps for the `ssr` / `ssr-wasm` targets (none today). Needs the factory build's map passed into the runner build, `postProcessSsrCode`'s string edits moved to a `renderChunk` hook, and the optional minify chained; add `ssr` to `test/build/sourcemaps` once done.
- Manifest/typing for styled native elements (`<button class="btn-primary">`, `<progress class="ring">`). Reuse CSS-only component discovery/parsing; relax the custom-element tag gates in `parse-css-component.ts`; needs a manifest shape (CEM hardcodes `customElement: true`). Typing via compiler-generated `JSXBase` augmentation using the `class` object-map form. Open: attributes, `data-*` only, or either with a lint nudge.
