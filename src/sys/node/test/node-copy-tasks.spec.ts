import fs from 'fs';
import os from 'os';
import path from 'path';

import { nodeCopyTasks } from '../node-copy-tasks';

/**
 * Regression tests for #5486: a copy task whose src escapes srcDir (monorepo
 * shared stylesheet) must not write into extraneous dirs outside the output
 * tree, and a self-copy (src === dest) must not raise EBUSY.
 */
describe('nodeCopyTasks (#5486)', () => {
  let tmp: string;
  let srcDir: string;
  let outDir: string;

  beforeAll(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stencil-5486-'));
    srcDir = path.join(tmp, 'packages', 'one', 'src');
    outDir = path.join(tmp, 'packages', 'one', 'dist');
    fs.mkdirSync(srcDir, { recursive: true });
    fs.mkdirSync(outDir, { recursive: true });
    // Shared stylesheet outside srcDir (monorepo root), as in the issue.
    const sharedDir = path.join(tmp, 'testme', 'assets', 'css');
    fs.mkdirSync(sharedDir, { recursive: true });
    fs.writeFileSync(path.join(sharedDir, 'shared.css'), '.shared{color:red}');
  });

  afterAll(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('clamps keepDirStructure copy of ../../../ src inside output dir', async () => {
    const results = await nodeCopyTasks(
      [
        {
          src: '../../../testme/assets/css/shared.css',
          dest: outDir,
          ignore: [],
          keepDirStructure: true,
          warn: true,
        },
      ],
      srcDir,
    );

    expect(results.diagnostics).toHaveLength(0);
    const dest = path.join(outDir, 'testme', 'assets', 'css', 'shared.css');
    expect(fs.existsSync(dest)).toBe(true);
    // Nothing extraneous outside the package output tree.
    expect(fs.existsSync(path.join(tmp, 'packages', 'testme'))).toBe(false);
    expect(fs.existsSync(path.join(tmp, 'testme', 'assets', 'css', 'shared.css'))).toBe(true); // source untouched
  });

  it('skips self-copy (src === dest) without EBUSY diagnostic', async () => {
    const file = path.join(srcDir, 'self.css');
    fs.writeFileSync(file, '.self{}');

    const results = await nodeCopyTasks(
      [{ src: file, dest: file, ignore: [], keepDirStructure: false, warn: true }],
      srcDir,
    );

    expect(results.diagnostics).toHaveLength(0);
    expect(fs.readFileSync(file, 'utf8')).toBe('.self{}');
  });
});
