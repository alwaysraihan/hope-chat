import React from 'react';
import renderer, { act } from 'react-test-renderer';
import MessageField, { type MessageFieldHandle } from '../src/components/message/MessageField';
import { createDoubleTap, insertAtCaret } from '../src/utils/composerText';

const setup = () => {
  const ref = React.createRef<MessageFieldHandle>();
  const onText = jest.fn();
  const onDoubleTapEmpty = jest.fn();
  const same = { onText, onDoubleTapEmpty, onHeight: () => undefined, onFocus: () => undefined, placeholder: 'Message', placeholderColor: '#999', color: '#000', style: {} };
  let bars = 0;
  const Bar = () => { bars++; return <MessageField ref={ref} {...same} />; };
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<Bar />); });
  const input = () => tree.root.findAll(n => typeof n.props.onChangeText === 'function')[0]!;
  return {
    ref, onText, onDoubleTapEmpty, bars: () => bars,
    type: (t: string) => act(() => input().props.onChangeText(t)),
    caret: (start: number, end = start) => act(() => input().props.onSelectionChange({ nativeEvent: { selection: { start, end } } })),
    tap: () => act(() => tree.root.findAll(n => typeof n.props.onTouchEnd === 'function')[0]!.props.onTouchEnd({ nativeEvent: { pageX: 5, pageY: 5 } })),
    value: () => input().props.value as string,
  };
};

it('keeps every letter of fast typing, Bangla and long pastes, without redrawing the bar', () => {
  const f = setup();
  let t = '';
  for (const ch of [...'আমি বাংলায় গান গাই, and I type very fast 😀🇧🇩'.repeat(5)]) {
    t += ch;
    f.type(t);
    expect(f.value()).toBe(t);
  }
  f.type('long '.repeat(4000));
  expect(f.value()).toHaveLength(20000);
  expect(f.onText).toHaveBeenLastCalledWith('long '.repeat(4000));
  expect(f.bars()).toBe(1);
});

it('drops the sent words when Android still reports them with new letters', () => {
  const f = setup();
  f.type('Quick2');
  act(() => f.ref.current!.set(''));
  f.type('Quick2Q');
  f.type('Quick2Qu');
  expect(f.value()).toBe('Qu');
  f.type('Qui');
  expect(f.value()).toBe('Qui');
});

it('puts an emoji where the caret is, two in one frame too', () => {
  const f = setup();
  f.type('hello world');
  f.caret(5);
  act(() => { f.ref.current!.insert('😀'); f.ref.current!.insert('🎉'); });
  expect(f.value()).toBe('hello😀🎉 world');
  act(() => f.ref.current!.set(''));
  act(() => f.ref.current!.insert('👍'));
  expect(f.value()).toBe('👍');
});

it('opens quick reactions on two quick taps, only while empty', () => {
  const f = setup();
  f.tap(); f.tap();
  expect(f.onDoubleTapEmpty).toHaveBeenCalledTimes(1);
  f.type('word');
  f.tap(); f.tap(); f.tap();
  expect(f.onDoubleTapEmpty).toHaveBeenCalledTimes(1);
});

it('insertAtCaret replaces a selection and survives a caret past the end', () => {
  expect(insertAtCaret('abc', { start: 1, end: 2 }, 'X')).toEqual({ text: 'aXc', caret: { start: 2, end: 2 } });
  expect(insertAtCaret('ab', { start: 9, end: 9 }, 'X').text).toBe('abX');
  expect(insertAtCaret('ab', null, 'X').text).toBe('abX');
});

it('a double tap is quick and in one place, and a third tap is not another', () => {
  const tap = createDoubleTap();
  expect([tap(0, 0, 0), tap(2, 2, 200), tap(2, 2, 350), tap(2, 2, 900), tap(90, 2, 1000)]).toEqual([false, true, false, false, false]);
});
