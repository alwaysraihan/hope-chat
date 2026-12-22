/**
 * @format
 */
import { buildDocumentWire, isTrustedDocumentUrl, parseDocumentWire, validateDocument } from '../src/services/v2/documentWire';
import { retryPlan } from '../src/utils/messageRetry';

describe('chat documents', () => {
  it('round-trips the name and size', () => {
    const wire = buildDocumentWire('https://cdn.test/a', 'রিপোর্ট final.pdf', 1234);
    expect(parseDocumentWire(wire)).toEqual({ url: 'https://cdn.test/a', name: 'রিপোর্ট final.pdf', size: 1234, mime: 'application/pdf' });
  });

  it('leaves ordinary links and unsafe names as text', () => {
    expect(parseDocumentWire('https://cdn.test/a.pdf')).toBeNull();
    expect(parseDocumentWire('https://cdn.test/a#hcfile=1&n=app.apk')).toBeNull();
    expect(parseDocumentWire('see https://cdn.test/a#hcfile=1&n=a.pdf')).toBeNull();
    expect(parseDocumentWire('https://cdn.test/a#hcfile=1&n=..%2F..%2Fx.pdf')?.name).toBe('x.pdf');
  });

  it('rejects wrong type, oversize and empty files', () => {
    expect(validateDocument('a.exe', 10)).toBe('type');
    expect(validateDocument('a.pdf', 100 * 1024 * 1024 + 1)).toBe('size');
    expect(validateDocument('a.pdf', 0)).toBe('empty');
    expect(validateDocument('A.DOCX', 10)).toBeNull();
  });

  it('downloads only https documents from our own CDN', () => {
    expect(isTrustedDocumentUrl('https://cdn.hopenity.com/files/7-1.pdf')).toBe(true);
    expect(isTrustedDocumentUrl('https://hopenity.nikolacdn.com/files/7-1.docx?v=2')).toBe(true);
    for (const bad of [
      'http://cdn.hopenity.com/a.pdf',
      'https://evil.test/a.pdf',
      'https://cdn.hopenity.com.evil.test/a.pdf',
      'https://cdn.hopenity.com@evil.test/a.pdf',
      'https://cdn.hopenity.com/a.apk',
      'https://evil.test/?u=https://cdn.hopenity.com/a.pdf',
    ]) {
      expect(isTrustedDocumentUrl(bad)).toBe(false);
    }
  });

  it('never retries a document as a text message', () => {
    expect(retryPlan({ text: '📎 File · a.pdf', kind: 'file', kindMeta: {} })).toEqual({ kind: 'missing' });
    expect(retryPlan({ text: 'x', kind: 'file', kindMeta: { localUri: 'file:///a.pdf', name: 'a.pdf', size: 1, mime: 'application/pdf' } }).kind).toBe('document');
  });
});
