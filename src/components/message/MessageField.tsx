import React, { forwardRef, memo, useCallback, useImperativeHandle, useRef, useState } from 'react';
import { TextInput, View, type StyleProp, type TextStyle } from 'react-native';
import { reconcileAfterSend, type PendingClear } from './composerSendRace';
import { createDoubleTap, insertAtCaret, type Caret } from '../../utils/composerText';

export type MessageFieldHandle = {
  /** Replace everything. */
  set(text: string): void;
  /** Add where the caret is. */
  insert(text: string): void;
};
type Props = {
  /** Every change, typed or set. Must keep its identity, as must the other callbacks. */
  onText: (text: string) => void;
  onHeight: (height: number) => void;
  onFocus: () => void;
  /** Two quick taps while nothing is written; with words in it, a double tap selects one, as everywhere. */
  onDoubleTapEmpty: () => void;
  editable?: boolean;
  placeholder: string;
  placeholderColor: string;
  color: string;
  style: StyleProp<TextStyle>;
};

const FILL = { flex: 1 } as const;

/**
 * The text box of a chat. It keeps its own text, so a letter redraws this box and nothing else: with the text further
 * up, every letter redrew the whole message bar and all its sheets, and fast typing fell behind.
 */
const MessageField = forwardRef<MessageFieldHandle, Props>(({ onText, onHeight, onFocus, onDoubleTapEmpty, editable, placeholder, placeholderColor, color, style }, ref) => {
  const [text, setText] = useState('');
  // Read by calls that come between two draws (two emoji in one frame).
  const now = useRef('');
  const caret = useRef<Caret | null>(null);
  /** What was just taken out. Android may still report it with new letters on the end. */
  const cleared = useRef<PendingClear | null>(null);
  const [doubleTap] = useState(() => createDoubleTap());

  const change = useCallback((t: string) => {
    now.current = t;
    setText(t);
    onText(t);
  }, [onText]);

  const typed = useCallback((incoming: string) => {
    const next = reconcileAfterSend(incoming, cleared.current, Date.now());
    cleared.current = next.pending;
    change(next.text);
  }, [change]);

  useImperativeHandle(ref, () => ({
    set(t) {
      caret.current = null;
      cleared.current = !t && now.current ? { text: now.current, at: Date.now() } : null;
      change(t);
    },
    insert(add) {
      const next = insertAtCaret(now.current, caret.current, add);
      caret.current = next.caret;
      change(next.text);
    },
  }), [change]);

  return (
    <View
      style={FILL}
      onTouchEnd={e => {
        const { pageX, pageY } = e.nativeEvent;
        if (doubleTap(pageX, pageY) && !now.current && editable !== false) onDoubleTapEmpty();
      }}
    >
      <TextInput
        value={text}
        onChangeText={typed}
        onSelectionChange={e => { caret.current = e.nativeEvent.selection; }}
        onContentSizeChange={e => onHeight(e.nativeEvent.contentSize.height)}
        onFocus={onFocus}
        editable={editable}
        multiline
        placeholder={placeholder}
        placeholderTextColor={placeholderColor}
        style={[style, { color }]}
      />
    </View>
  );
});
MessageField.displayName = 'MessageField';

export default memo(MessageField);
