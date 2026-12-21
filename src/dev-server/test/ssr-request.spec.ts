import { getSsrErrorContent } from '../ssr-request';
import { stubDiagnostic } from './Diagnostic.stub';

describe('getSsrErrorContent', () => {
  it('should escape diagnostic messages', () => {
    const html = getSsrErrorContent([stubDiagnostic({ messageText: 'a <b> & "c"' })]);
    expect(html).toContain('a &lt;b&gt; &amp; &quot;c&quot;');
    expect(html).not.toContain('<b>');
  });

  it('should not separate messages with commas', () => {
    const diagnostics = [stubDiagnostic({ messageText: 'one' }), stubDiagnostic({ messageText: 'two' })];
    expect(getSsrErrorContent(diagnostics)).not.toMatch(/<\/p>\s*,/);
  });
});
