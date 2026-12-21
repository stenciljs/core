import { describe, expect, it, vi } from 'vitest';

import { mockCompilerCtx } from '../../../testing/compiler';
import { fileLoadPlugin } from '../file-load-plugin';

// Windows path semantics, so `path.join` produces backslashes
vi.mock('path', async () => {
  const actual = await vi.importActual<typeof import('path')>('path');
  return { ...actual.win32, default: actual.win32 };
});

describe('fileLoadPlugin', () => {
  it('gives a file the same id whether it is imported relatively or by absolute path', async () => {
    const { fs } = mockCompilerCtx();
    await fs.writeFile('C:/proj/src/global/app-global.ts', 'export default () => {};');
    const plugin = fileLoadPlugin(fs);
    const resolveId = plugin.resolveId as (id: string, importer?: string) => { id: string } | null;

    const relative = resolveId('../global/app-global', 'C:/proj/src/components/cmp.tsx');
    const absolute = resolveId('C:/proj/src/global/app-global.ts');

    expect(relative).toEqual({ id: 'C:/proj/src/global/app-global.ts' });
    expect(absolute).toEqual(relative);
  });
});
