import assert from 'node:assert';
import fs from 'node:fs/promises';
import path from 'node:path';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));

console.log('Running shared-root-dir validate script');

const exists = (p) =>
  fs.access(p).then(
    () => true,
    () => false,
  );

const listFiles = async (dir, ext) =>
  (await fs.readdir(dir, { recursive: true }))
    .filter((f) => f.endsWith(ext))
    .map((f) => path.join(dir, f));

const isInside = (dir, file) => {
  const rel = path.relative(dir, file);
  return !rel.startsWith('..') && !path.isAbsolute(rel);
};

/**
 * Every relative import in `files` must resolve to a file inside `outDir`.
 */
const assertImportsResolve = async (outDir, files, exts) => {
  const importRe = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g;
  for (const file of files) {
    const src = await fs.readFile(file, 'utf8');
    for (const [, spec] of src.matchAll(importRe)) {
      const base = path.resolve(path.dirname(file), spec).replace(/\.js$/, '');
      const candidates = exts.flatMap((ext) => [`${base}${ext}`, path.join(base, `index${ext}`)]);
      const hits = await Promise.all(candidates.map(exists));
      const target = candidates[hits.indexOf(true)];
      const where = path.relative(outDir, file);
      assert(target, `${where}: unresolved import '${spec}'`);
      assert(isInside(outDir, target), `${where}: import '${spec}' resolves outside ${outDir}`);
    }
  }
};

const typesDir = path.resolve(__dirname, 'dist', 'types');
// stencil-public-runtime.d.ts is copied from core and has `import` examples in its JSDoc
const dtsFiles = (await listFiles(typesDir, '.d.ts')).filter(
  (f) => path.basename(f) !== 'stencil-public-runtime.d.ts',
);

assert(
  dtsFiles.some((f) => f.endsWith(path.join('components', 'shared-cmp', 'shared-cmp.d.ts'))),
  'missing shared-cmp.d.ts',
);
// declarations must not be nested under an absolute-path mirror of the build cache
for (const file of dtsFiles) {
  assert(!file.includes(`${path.sep}.stencil${path.sep}`), `unexpected cache path: ${file}`);
}
await assertImportsResolve(typesDir, dtsFiles, ['.d.ts']);

const collectionDir = path.resolve(__dirname, 'dist', 'collection');
const collectionFiles = await listFiles(collectionDir, '.js');
await assertImportsResolve(collectionDir, collectionFiles, ['.js']);

const cmpFile = collectionFiles.find((f) => f.endsWith('shared-cmp.js'));
const cmpSrc = await fs.readFile(cmpFile, 'utf8');
const cmpDir = path.dirname(cmpFile);

// styleUrls resolve inside the collection
const styleUrls = JSON.parse(
  cmpSrc.match(/static get styleUrls\(\) \{\s*return (\{[\s\S]*?\});/)[1],
);
const urls = Object.values(styleUrls).flat();
assert.equal(urls.length, 2, 'expected two styleUrls');
for (const url of urls) {
  const target = path.resolve(cmpDir, url);
  assert(isInside(collectionDir, target), `styleUrl '${url}' resolves outside ${collectionDir}`);
  assert(await exists(target), `styleUrl '${url}' not found`);
}

// type reference paths resolve to declarations, as a consumer extending the component does
const refPaths = [...cmpSrc.matchAll(/"location": "import",\s*"path": "(\.[^"]+)"/g)].map(
  ([, p]) => p,
);
assert(refPaths.length > 0, 'expected an imported type reference');
for (const ref of refPaths) {
  const target = path
    .resolve(cmpDir, ref)
    .replace(`${path.sep}collection${path.sep}`, `${path.sep}types${path.sep}`);
  assert(await exists(`${target}.d.ts`), `type reference '${ref}' not found in dist/types`);
}

console.log(`✅ All assertions passed`);
