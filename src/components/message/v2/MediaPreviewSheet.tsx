import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import Video from 'react-native-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Crop,
  Pencil,
  Play,
  Scissors,
  Send,
  Trash2,
  X,
} from 'lucide-react-native';
import { ScreenBars } from '../../../ui/ScreenBars';
import {
  canTrimVideo,
  cropPhoto,
  editPhoto,
  trimVideo,
} from '../../../services/media/mediaEdit';
import { Toast } from '../../Toast';

/** A small picture and the space after it. */
const THUMB_STEP = 60;

export type PickedMedia = { uri: string; type: 'image' | 'video' };

type Props = {
  /** null hides the sheet. */
  items: PickedMedia[] | null;
  onCancel: () => void;
  onSend: (items: PickedMedia[], caption: string) => void;
};

/** Review picked photos and videos, add a caption, then send. */
export default function MediaPreviewSheet({ items, onCancel, onSend }: Props) {
  const { width: windowWidth } = useWindowDimensions();
  const { top, bottom, left, right } = useSafeAreaInsets();
  // Pages fill the width inside the safe area (side insets only matter in landscape).
  const width = windowWidth - left - right;
  const [list, setList] = useState<PickedMedia[]>([]);
  const [index, setIndex] = useState(0);
  const [caption, setCaption] = useState('');
  const pager = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const strip = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const sent = useRef(false);
  // One editor at a time: a second tap while one opens would stack them.
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!items) return;
    sent.current = false;
    setList(items);
    setIndex(0);
    setCaption('');
  }, [items]);

  // The small picture of the one on screen stays in the middle.
  useEffect(() => {
    strip.current?.scrollTo({
      x: Math.max(0, 12 + index * THUMB_STEP - (width - THUMB_STEP) / 2),
      animated: true,
    });
  }, [index, width]);

  if (!items) return null;
  const current = Math.min(index, list.length - 1);

  const goTo = (i: number) => {
    setIndex(i);
    pager.current?.scrollTo({ x: i * width, animated: true });
  };
  const removeCurrent = () => {
    const next = list.filter((_, i) => i !== current);
    if (next.length === 0) {
      onCancel();
      return;
    }
    setList(next);
    goTo(Math.min(current, next.length - 1));
  };
  /** Opens an editor for the item on screen and swaps in what it returns. */
  const edit = async (tool: 'edit' | 'crop' | 'trim') => {
    const item = list[current];
    if (!item || editing) return;
    setEditing(true);
    try {
      const out =
        tool === 'trim'
          ? await trimVideo(item.uri)
          : tool === 'crop'
            ? await cropPhoto(item.uri)
            : await editPhoto(item.uri);
      if (out)
        setList(prev =>
          prev.map((m, i) => (i === current ? { ...m, uri: out } : m)),
        );
    } catch {
      Toast.error(
        tool === 'trim'
          ? "Couldn't open the video trimmer."
          : "Couldn't open the photo editor.",
      );
    } finally {
      setEditing(false);
    }
  };

  const send = () => {
    // A double tap must not send everything twice.
    if (sent.current || list.length === 0) return;
    sent.current = true;
    onSend(list, caption.trim());
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onCancel}>
      <ScreenBars icons="light" />
      {/* Safe-area padding lives outside the KeyboardAvoidingView: with behavior="padding" it sets its own
          paddingBottom (0 with the keyboard closed), which pushed the caption bar under the home indicator. */}
      <View
        style={[
          s.root,
          {
            paddingTop: top,
            paddingBottom: Math.max(bottom, 8),
            paddingLeft: left,
            paddingRight: right,
          },
        ]}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={s.fill1}
        >
          <View style={s.header}>
            <Pressable
              style={s.iconBtn}
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
            >
              <X size={24} color="#fff" />
            </Pressable>
            <Text style={s.count}>
              {list.length > 1 ? `${current + 1} of ${list.length}` : ''}
            </Text>
            <View style={s.tools}>
              {list[current]?.type === 'video' ? (
                canTrimVideo() ? (
                  <Pressable
                    style={s.iconBtn}
                    onPress={() => void edit('trim')}
                    disabled={editing}
                    accessibilityRole="button"
                    accessibilityLabel="Trim video"
                  >
                    <Scissors size={22} color="#fff" />
                  </Pressable>
                ) : null
              ) : (
                <>
                  <Pressable
                    style={s.iconBtn}
                    onPress={() => void edit('crop')}
                    disabled={editing}
                    accessibilityRole="button"
                    accessibilityLabel="Crop photo"
                  >
                    <Crop size={22} color="#fff" />
                  </Pressable>
                  <Pressable
                    style={s.iconBtn}
                    onPress={() => void edit('edit')}
                    disabled={editing}
                    accessibilityRole="button"
                    accessibilityLabel="Edit photo: draw, text, stickers, filters"
                  >
                    <Pencil size={22} color="#fff" />
                  </Pressable>
                </>
              )}
              <Pressable
                style={s.iconBtn}
                onPress={removeCurrent}
                disabled={editing}
                accessibilityRole="button"
                accessibilityLabel="Remove this item"
              >
                <Trash2 size={22} color="#fff" />
              </Pressable>
            </View>
          </View>

          <ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onMomentumScrollEnd={e =>
              setIndex(Math.round(e.nativeEvent.contentOffset.x / width))
            }
            style={s.pager}
          >
            {list.map((m, i) => (
              <View key={m.uri} style={{ width, flex: 1 }}>
                {/* Full size only for this one and its neighbours: ten at once can run a phone out of memory. */}
                {Math.abs(i - current) > 1 ? null : m.type === 'image' ? (
                  <Image
                    source={{ uri: m.uri }}
                    resizeMethod="resize"
                    style={s.fill}
                    resizeMode="contain"
                    accessibilityLabel={`Photo ${i + 1}`}
                  />
                ) : i === current ? (
                  <Video
                    source={{ uri: m.uri }}
                    style={s.fill}
                    resizeMode="contain"
                    paused
                    controls
                  />
                ) : null}
              </View>
            ))}
          </ScrollView>

          {list.length > 1 ? (
            <ScrollView
              ref={strip}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={s.strip}
              contentContainerStyle={s.stripContent}
              keyboardShouldPersistTaps="handled"
            >
              {list.map((m, i) => (
                <Pressable
                  key={m.uri}
                  onPress={() => goTo(i)}
                  accessibilityRole="button"
                  accessibilityLabel={`${m.type === 'video' ? 'Video' : 'Photo'} ${i + 1}`}
                  accessibilityState={{ selected: i === current }}
                  style={[s.thumb, i === current && s.thumbActive]}
                >
                  {m.type === 'image' ? (
                    <Image
                      source={{ uri: m.uri }}
                      style={s.fill}
                      resizeMethod="resize"
                    />
                  ) : (
                    <Play size={20} color="#fff" />
                  )}
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

          <View style={s.composer}>
            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder="Add a caption…"
              placeholderTextColor="#9A9AA5"
              style={s.input}
              multiline
              maxLength={1000}
              accessibilityLabel="Caption"
            />
            <Pressable
              style={s.send}
              onPress={send}
              accessibilityRole="button"
              accessibilityLabel="Send"
            >
              <Send size={20} color="#fff" />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  fill1: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: { color: '#fff', fontSize: 15, fontWeight: '600' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pager: { flex: 1 },
  fill: { width: '100%', height: '100%' },
  strip: { flexGrow: 0 },
  stripContent: { gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#22222A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  thumbActive: { borderColor: '#FF4E8C' },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 11,
    backgroundColor: '#1C1C23',
    color: '#fff',
    fontSize: 15.5,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FF4E8C',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
