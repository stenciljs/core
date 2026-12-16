# Stencil build speedup — stylesheet transform de-duplication

Branch: `kilo/fast-anything`, rebased onto `stenciljs/core` `main` (`35281ca4c`, v4.45.6).
Originally measured on v4.31.0 (`47f8845e9`); re-verified on 4.45.6 after the rebase.

## Change

`src/compiler/bundle/ext-transforms-plugin.ts` now caches the plugin transform
(`runPluginTransformsEsmImports`, i.e. user plugins such as Sass) and the CSS transform
(`compilerCtx.worker.transformCssToEsm`) per build, keyed on the `BuildCtx`.

The caches store the **in-flight promise**, not the result: output targets are generated
concurrently, so all bundles reach the same stylesheet at roughly the same moment and a
result-only cache never hits.

A new `BuildCtx` is created for every build and rebuild, so entries cannot outlive their build
and a changed stylesheet is always re-transformed.

## Why

Every output target creates its own Rollup bundle, and every bundle walks the same component
stylesheets. Instrumented on Ionic (`@ionic/core` 9.1.0, 121 components): **471 stylesheet
transform calls for 157 unique stylesheets — exactly 3× each** (lazy, custom elements, hydrate).

CPU profile of the same build (main thread, 34.5 s CPU): TypeScript 42.3%, **Sass 25.0%**,
GC/native 15.5%, Rollup 9.9%, Stencil's own source ~2%.

## Measurements

Ionic core, `stencil build --es5 --docs-json dist/docs.json` (patch applied to its installed
`@stencil/core` 4.45.5 bundle, identical method):

| Variant | Total | Bundling phase (`generate lazy`) |
|---|---|---|
| baseline | 41.4 s / 39.2 s | 27.0 s / 25.1 s |
| with cache | 28.2 s / 28.7 s | 14.0 s / 14.6 s |

≈30% faster end to end, bundling phase roughly halved.

This repo's compiler (4.31.0-dev), 60-component sample app with realistic SCSS and four output
targets (www, dist, dist-custom-elements, hydrate), 3 runs each, compiler version string
normalized so both builds emit the same bytes:

| Variant | Total | Bundling phase |
|---|---|---|
| baseline | 8.80 / 8.85 / 8.85 s | 5.95 s |
| with cache | 6.42 / 6.53 / 6.48 s | 3.5 s |

≈27% faster end to end.

### Re-verified on v4.45.6 (after rebasing onto upstream `main`)

Same sample app, same method, 3 runs each. The upstream version added two arguments to
`transformCssToEsm` (`tags`, `addTagTransformers`); both are stable within a build, so the cache
key (`id`) is unaffected.

| Variant | Total | `generate hydrate app` |
|---|---|---|
| baseline (upstream `main`) | 8.89 / 8.90 / 9.04 s | 6.3 s |
| with cache | 6.44 / 6.72 / 6.59 s | 3.8 s |

≈26% faster end to end, outputs byte identical, unit tests and lint clean.

## Correctness

- Sample app (this repo's compiler): `diff -r` over `www/`, `dist/`, `components/`, `hydrate/`
  between baseline and patched builds — **byte identical**.
- Ionic (patched 4.45.5 bundle): full `dist/` tree identical; only `docs.json`'s `timestamp`
  field differs, which differs between any two builds.
- Unit tests: `src/compiler/bundle/test/ext-transforms-plugin.spec.ts` — 5 passed, including two
  new tests (transform once per build across bundles; transform again in a new build). The
  first of those fails without the source change.
- `tsc --noEmit`, ESLint and Prettier all clean.

## Reproduction

```sh
cd /workspace/app && npm run build
cd /tmp/kilo2/perf-sample && node /workspace/app/bin/stencil build   # sample app generator: /tmp/kilo2/gen-sample.js
```

## Not done / limits

- No cross-process cache: the win applies within one build. Repeat builds still re-compile
  stylesheets from scratch.
- Type checking (`validateTypes`) measured on Ionic made no difference (8.52 s → 8.70 s
  transpile), because `emit()` triggers the checker anyway — it is not the lever it appears to be.
- Stencil's own source is ~2% of build CPU; the remaining cost is TypeScript, Sass, Rollup and GC.
