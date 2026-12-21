import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { mockValidatedConfig } from '../../../../testing';
import { rewriteCollectionPaths } from '../rewrite-collection-paths';

const config = mockValidatedConfig({
  srcDir: '/repo/pkg/src',
  rootDir: '/repo/pkg',
  tsCompilerOptions: { rootDir: '/repo' },
});
const sourceFilePath = '/repo/pkg/src/components/a/a.tsx';

const transform = (code: string) =>
  ts.transpileModule(code, {
    fileName: sourceFilePath,
    compilerOptions: { target: ts.ScriptTarget.Latest },
    transformers: { after: [rewriteCollectionPaths(config, sourceFilePath)] },
  }).outputText;

describe('rewriteCollectionPaths', () => {
  it('rewrites styleUrls and originalStyleUrls that leave srcDir', () => {
    const out = transform(`export class A {
  static get originalStyleUrls() { return { "$": ["a.scss", "../../../../shared/s.scss"] }; }
  static get styleUrls() { return { "$": ["a.css", "../../../../shared/s.css"] }; }
}`);
    expect(out).toContain(`"$": ["a.scss", "../../_external/shared/s.scss"]`);
    expect(out).toContain(`"$": ["a.css", "../../_external/shared/s.css"]`);
  });

  it('rewrites imported type reference paths that leave srcDir', () => {
    const out = transform(`export class A {
  static get properties() { return { "g": { "complexType": { "references": {
    "Shared": { "location": "import", "path": "../../../../shared/format", "id": "../shared/format.ts::Shared" },
    "Local": { "location": "import", "path": "../../utils/types", "id": "src/utils/types.ts::Local" },
    "Pkg": { "location": "import", "path": "@scope/pkg", "id": "@scope/pkg::Pkg" },
    "G": { "location": "global", "id": "global::G" }
  } } } }; }
}`);
    expect(out).toContain(`"path": "../../_external/shared/format"`);
    expect(out).toContain(`"id": "../shared/format.ts::Shared"`);
    expect(out).toContain(`"path": "../../utils/types"`);
    expect(out).toContain(`"path": "@scope/pkg"`);
  });

  it('leaves paths that stay inside srcDir untouched', () => {
    const code = `export class A {
    static get styleUrls() {
        return { "$": ["a.css", "../shared.css"] };
    }
}
`;
    expect(transform(code)).toBe(code);
  });
});
