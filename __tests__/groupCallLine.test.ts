import { groupCallSystemText, parseGroupCallLine } from '../src/utils/groupCallLine';

describe('parseGroupCallLine', () => {
  it('reads the server lines', () => {
    expect(parseGroupCallLine('Raihan Sarkar started a audio call')).toEqual({ kind: 'started', name: 'Raihan Sarkar', video: false });
    expect(parseGroupCallLine('Ana started a video call')).toEqual({ kind: 'started', name: 'Ana', video: true });
    expect(parseGroupCallLine('Ana joined the call')).toEqual({ kind: 'joined', name: 'Ana' });
    expect(parseGroupCallLine('Ana left the call')).toEqual({ kind: 'left', name: 'Ana' });
    expect(parseGroupCallLine('Call ended')).toEqual({ kind: 'ended' });
  });
  it('ignores ordinary messages', () => {
    expect(parseGroupCallLine('the call ended badly')).toBeNull();
    expect(parseGroupCallLine('hello')).toBeNull();
    expect(parseGroupCallLine(undefined)).toBeNull();
  });
});

describe('groupCallSystemText', () => {
  it('says "You" for the reader', () => {
    expect(groupCallSystemText({ kind: 'joined', name: 'Ana' }, true)).toBe('You joined the call');
    expect(groupCallSystemText({ kind: 'left', name: 'Ana' }, false)).toBe('Ana left the call');
    expect(groupCallSystemText({ kind: 'started', name: 'Ana', video: false }, true)).toBe('You started a voice call');
    expect(groupCallSystemText({ kind: 'ended' }, false)).toBe('Call ended');
  });
});
