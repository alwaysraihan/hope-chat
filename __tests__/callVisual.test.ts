import { callFromText, callOutcomeOfRecord, callVisual, parseMissedCallAlert, type CallOutcome } from '../src/components/call/callVisual';
import { describeAudioControl } from '../src/components/call/callAudioRoute';
import { callControlLayout } from '../src/components/call/callControlLayout';
import { translations } from '../src/i18n/translations';

// lucide ships ESM only; each icon becomes its own name, which is all these tests compare.
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => name }));

const ALL: CallOutcome[] = ['missed', 'cancelled', 'declined', 'noAnswer', 'incoming', 'outgoing'];

describe('callVisual', () => {
  it('gives every outcome its own icon and colour, voice and video', () => {
    for (const media of ['audio', 'video'] as const) {
      const seen = ALL.map(o => callVisual(o, media, false));
      expect(new Set(seen.map(v => v.color)).size).toBe(ALL.length);
      seen.forEach((a, i) => seen.slice(i + 1).forEach(b => expect(a.Icon === b.Icon && a.badge === b.badge).toBe(false)));
    }
  });
  it('reads call lines', () => {
    expect(callFromText('Missed voice call', false)).toEqual({ outcome: 'missed', media: 'audio' });
    expect(callFromText('📹 Missed video call', true)).toEqual({ outcome: 'noAnswer', media: 'video' });
    expect(callFromText('Voice call · 25:53', true)?.outcome).toBe('outgoing');
    expect(callFromText('Video call · Declined', false)?.outcome).toBe('declined');
    expect(callFromText('Voice call · Cancelled', true)?.outcome).toBe('cancelled');
    expect(callFromText('Sent a video', false)).toBeNull();
  });
  it('reads history rows', () => {
    expect(callOutcomeOfRecord({ missed: false, direction: 'outgoing', status: 'no_answer' })).toBe('noAnswer');
    expect(callOutcomeOfRecord({ missed: true, direction: 'incoming', status: 'missed' })).toBe('missed');
    expect(callOutcomeOfRecord({ missed: false, direction: 'incoming', status: 'declined' })).toBe('declined');
    expect(callOutcomeOfRecord({ missed: false, direction: 'incoming' })).toBe('incoming');
  });
  it('reads the missed-call alert and reorders it', () => {
    const p = parseMissedCallAlert('*Raihan Sarkar* missed call')!;
    expect(p).toEqual({ name: 'Raihan Sarkar', media: 'audio' });
    expect(translations.en.alert_missed_call.replace('{name}', p.name)).toBe('Missed call from Raihan Sarkar');
    expect(parseMissedCallAlert('You have a new Chithi')).toBeNull();
  });
});

describe('speaker control', () => {
  const t = translations.en;
  it('is a speaker control for earpiece and speaker', () => {
    expect(describeAudioControl('earpiece', undefined, t)).toMatchObject({ icon: 'speaker', label: 'Speaker', on: false });
    expect(describeAudioControl('speaker', undefined, t)).toMatchObject({ icon: 'speaker', label: 'Speaker', on: true });
    expect(describeAudioControl(null, undefined, t).on).toBe(false);
  });
  it('names a Bluetooth device', () => {
    expect(describeAudioControl('bluetooth', 'AirPods Pro', t)).toMatchObject({ icon: 'bluetooth', label: 'AirPods Pro' });
  });
});

describe('callControlLayout', () => {
  it('keeps a 10pt gap and 44pt targets from 320pt to tablets', () => {
    for (const width of [320, 360, 390, 430, 520]) {
      for (const n of [1, 4, 5, 6]) {
        const l = callControlLayout(width, n);
        expect(l.size).toBeGreaterThanOrEqual(44);
        expect(l.gap).toBeGreaterThanOrEqual(10);
        expect(n * l.size + (n - 1) * l.gap + 2 * (l.marginH + l.padH)).toBeLessThanOrEqual(width);
      }
    }
  });
});
