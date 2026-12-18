import { describe, expect, it } from 'vitest';

import { getSsrErrorContent } from '../ssr';

describe('getSsrErrorContent', () => {
  it('escapes diagnostic messages', () => {
    const html = getSsrErrorContent([
      { level: 'error', type: 'runtime', messageText: 'a <b> & "c"', lines: [] },
    ]);
    expect(html).toContain('a &lt;b&gt; &amp; &quot;c&quot;');
    expect(html).not.toContain('<b>');
  });
});
