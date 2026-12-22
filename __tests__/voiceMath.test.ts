import { formatClock, seededWaveform, seekRatio, clampMs, WAVE_BARS } from '../src/components/message/voiceMath';

describe('voice player helpers', () => {
  it('draws the same waveform for the same message and a different one for another', () => {
    expect(seededWaveform('msg-1')).toEqual(seededWaveform('msg-1'));
    expect(seededWaveform('msg-1')).not.toEqual(seededWaveform('msg-2'));
    expect(seededWaveform('msg-1')).toHaveLength(WAVE_BARS);
    seededWaveform('42').forEach(h => {
      expect(h).toBeGreaterThanOrEqual(0.2);
      expect(h).toBeLessThanOrEqual(1);
    });
  });

  it('formats elapsed and total time', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(12_400)).toBe('0:12');
    expect(formatClock(105_000)).toBe('1:45');
    expect(formatClock(NaN)).toBe('0:00');
  });

  it('keeps seeking inside the clip', () => {
    expect(seekRatio(-10, 100)).toBe(0);
    expect(seekRatio(150, 100)).toBe(1);
    expect(seekRatio(50, 0)).toBe(0);
    expect(clampMs(-5000, 10_000)).toBe(0);
    expect(clampMs(12_000, 10_000)).toBe(10_000);
  });
});
