import { copyableText } from '../copyableText';
import { locationText } from '../../services/location/geo';
import { buildDocumentWire } from '../../services/v2/documentWire';

describe('copyableText', () => {
  it('keeps typed text', () => {
    expect(copyableText({ text: 'hello' })).toBe('hello');
  });
  it('has nothing for empty text or media', () => {
    expect(copyableText({ text: '  ' })).toBeNull();
    expect(copyableText({ text: 'https://cdn/x.jpg', media: { type: 'image' } })).toBeNull();
    expect(copyableText({ text: '', media: { type: 'audio' } })).toBeNull();
  });
  it('has nothing for documents and locations', () => {
    expect(copyableText({ text: 'a.pdf', kind: 'file' })).toBeNull();
    expect(copyableText({ text: 'x', kind: 'location_live' })).toBeNull();
    expect(copyableText({ text: locationText({ lat: 23.78, lng: 90.41 }) })).toBeNull();
    expect(copyableText({ text: buildDocumentWire('https://cdn.hopenity.com/a.pdf', 'a.pdf', 10) })).toBeNull();
  });
});
