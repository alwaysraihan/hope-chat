/**
 * Ported from Hopenity Story/src/components/StoryInsightsModal: who viewed / reacted to my story, refreshed every 5
 * seconds while open. Hopenity's SettingsSegment and useSettingsColors are reproduced with their literal values.
 */
import FastImage from '@d11/react-native-fast-image';
import { BottomSheetBackdrop, BottomSheetFlatList, BottomSheetModal } from '@gorhom/bottom-sheet';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  DEMO_PROFILE_PIC1,
  IC_ANGRY_REACT,
  IC_CARE_REACT,
  IC_HAHA_REACT,
  IC_LOVE_REACT,
  IC_SAD_REACT,
  IC_VICTORY_REACT,
  IC_WOW_REACT,
} from '../../../assets/story';
import { useAppSelector } from '../../../hooks/redux';
import { selectAuthToken } from '../../../redux/features/auth/authSlice';
import {
  fetchStoryReactionsList,
  fetchStoryViewersList,
  resolveImageUrl,
  type StoryReaction,
  type StoryViewer,
} from '../../../services/story/storyHopenityApi';
import { useStorySheetColors, type StorySheetColors } from '../shared/storyColors';

const REACTION_ICONS: Record<string, any> = {
  LOVE: IC_LOVE_REACT,
  WOW: IC_WOW_REACT,
  CARE: IC_CARE_REACT,
  HAHA: IC_HAHA_REACT,
  ANGRY: IC_ANGRY_REACT,
  SAD: IC_SAD_REACT,
  VICTORY: IC_VICTORY_REACT,
};

/** Hopenity's useResponsiveSize().OrientationRS. */
const useOrientationRS = () => {
  const { width, height } = useWindowDimensions();
  return useCallback(
    (value: number) => {
      const side = width < height ? width : height;
      return side > 500 ? 400 * (value / 430) : side * (value / 430);
    },
    [width, height],
  );
};

/** Hopenity's SettingsSegment (prototype SEG). */
const Segment = <T extends string>({
  options,
  value,
  onChange,
  sc,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  sc: StorySheetColors;
}) => (
  <View style={[seg.row, { backgroundColor: sc.dark ? '#202028' : '#E9E9EE' }]}>
    {options.map(o => {
      const on = o.value === value;
      return (
        <Pressable
          key={o.value}
          onPress={() => onChange(o.value)}
          accessibilityRole="radio"
          accessibilityState={{ selected: on }}
          style={[seg.btn, on ? [{ backgroundColor: sc.dark ? '#3A3A46' : sc.card }, seg.shadow] : null]}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            style={[seg.text, { color: on ? sc.ink : sc.ink2 }]}
          >
            {o.label}
          </Text>
        </Pressable>
      );
    })}
  </View>
);

const seg = StyleSheet.create({
  row: { marginHorizontal: 14, marginBottom: 12, height: 38, borderRadius: 12, padding: 3, flexDirection: 'row' },
  btn: { flex: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  shadow: { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  text: { fontSize: 14, fontWeight: '600' },
});

export interface StoryInsightsModalProps {
  visible: boolean;
  onClose: () => void;
  storyId: number | string | undefined;
  initialTab?: 'viewers' | 'reactions';
  onCountsChange?: (counts: { viewers: number; reactions: number }) => void;
  /** Tapping a person. Hopenity opens their profile; HopeChat opens the chat with them. */
  onOpenPerson?: (userId: string, name: string, image: string | null) => void;
}

export const StoryInsightsModal = React.forwardRef<BottomSheetModal, StoryInsightsModalProps>(
  ({ storyId, initialTab = 'viewers', onClose, visible, onCountsChange, onOpenPerson }, ref) => {
    const token = useAppSelector(selectAuthToken);
    const sc = useStorySheetColors();
    const OrientationRS = useOrientationRS();
    const primaryHorizontalGap = 16;

    const [activeTab, setActiveTab] = useState<'viewers' | 'reactions'>(initialTab);
    const [viewers, setViewers] = useState<StoryViewer[]>([]);
    const [reactions, setReactions] = useState<StoryReaction[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
      setActiveTab(initialTab);
    }, [initialTab]);

    const [loadFailed, setLoadFailed] = useState(false);

    // `silent`: the 5-second refresh must not swap the list for a spinner, or empty it on one missed request.
    const loadData = useCallback(
      async (silent = false) => {
        if (!storyId || !token) return;
        if (!silent) setLoading(true);
        try {
          const [viewersRes, reactionsRes] = await Promise.all([
            fetchStoryViewersList(storyId, token),
            fetchStoryReactionsList(storyId, token),
          ]);
          const vData = viewersRes?.responseObject ?? [];
          const rData = reactionsRes?.responseObject ?? [];
          const nextViewers = Array.isArray(vData) ? vData : [];
          const nextReactions = Array.isArray(rData) ? rData : [];
          setViewers(nextViewers);
          setReactions(nextReactions);
          setLoadFailed(false);
          onCountsChange?.({ viewers: nextViewers.length, reactions: nextReactions.length });
        } catch {
          if (!silent) setLoadFailed(true);
        } finally {
          setLoading(false);
        }
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [storyId, token],
    );

    useEffect(() => {
      if (!visible || !storyId || !token) return;

      // Another story's people must never show under this one.
      setViewers([]);
      setReactions([]);
      void loadData();
      const intervalId = setInterval(() => {
        void loadData(true);
      }, 5000);

      return () => {
        clearInterval(intervalId);
      };
    }, [visible, storyId, token, loadData]);

    const list: Array<StoryViewer | StoryReaction> = activeTab === 'viewers' ? viewers : reactions;
    const emptyMsg = loadFailed
      ? "Couldn't load. Trying again…"
      : activeTab === 'viewers'
        ? 'No views yet'
        : 'No reactions yet';

    const goToProfile = useCallback(
      (item: StoryViewer | StoryReaction) => {
        const userId = item?.user?.user_id ?? item?.user_id;
        if (!userId || !onOpenPerson) return;
        onClose();
        onOpenPerson(
          String(userId),
          item?.user?.name ?? 'Unknown',
          resolveImageUrl(item?.user?.image, item?.user?.cdn_no) || null,
        );
      },
      [onClose, onOpenPerson],
    );

    const renderItem = ({ item }: { item: StoryViewer | StoryReaction }) => {
      const name = item?.user?.name ?? 'Unknown';
      const img = resolveImageUrl(item?.user?.image, item?.user?.cdn_no);
      const reactionType = (item as StoryReaction).reaction;
      const avatar = {
        width: OrientationRS(44),
        height: OrientationRS(44),
        borderRadius: OrientationRS(22),
      };

      return (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => goToProfile(item)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: OrientationRS(12),
            paddingHorizontal: primaryHorizontalGap,
          }}
        >
          {img ? (
            <FastImage source={{ uri: img }} style={avatar} resizeMode={FastImage.resizeMode.cover} />
          ) : (
            <Image source={DEMO_PROFILE_PIC1} style={avatar} resizeMode="cover" />
          )}
          <View style={{ marginLeft: OrientationRS(12), flex: 1 }}>
            <Text numberOfLines={1} style={{ fontSize: 14, color: sc.ink }}>
              {name}
            </Text>
          </View>
          {activeTab === 'reactions' && reactionType ? (
            <Image
              source={REACTION_ICONS[String(reactionType).toUpperCase()] ?? IC_LOVE_REACT}
              style={{ width: OrientationRS(28), height: OrientationRS(28), marginLeft: OrientationRS(12) }}
              resizeMode="contain"
            />
          ) : null}
        </TouchableOpacity>
      );
    };

    const snapPoints = useMemo(() => ['85%', '92%'], []);

    return (
      <BottomSheetModal
        ref={ref}
        index={0}
        snapPoints={snapPoints}
        enableDynamicSizing={false}
        enablePanDownToClose
        onDismiss={onClose}
        backdropComponent={props => (
          <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} pressBehavior="close" />
        )}
        backgroundStyle={{ backgroundColor: sc.card, borderRadius: 28 }}
        handleIndicatorStyle={{ backgroundColor: sc.ink3 }}
      >
        <View style={{ flex: 1 }}>
          <View style={{ paddingBottom: 8 }}>
            <Segment
              sc={sc}
              options={[
                { value: 'viewers', label: viewers.length ? `Viewers ${viewers.length}` : 'Viewers' },
                { value: 'reactions', label: reactions.length ? `Reactions ${reactions.length}` : 'Reactions' },
              ]}
              value={activeTab}
              onChange={setActiveTab}
            />
          </View>

          {loading ? (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <ActivityIndicator color={sc.pink} />
            </View>
          ) : (
            <BottomSheetFlatList
              data={list}
              keyExtractor={(item: any, index: number) =>
                `${item.user_id ?? item?.user?.user_id ?? item?.reacted_at ?? item?.viewed_at ?? index}`
              }
              renderItem={renderItem}
              ListEmptyComponent={
                <View style={{ padding: 40, alignItems: 'center' }}>
                  <Text style={{ fontSize: 16, color: sc.ink2 }}>{emptyMsg}</Text>
                </View>
              }
              contentContainerStyle={{ paddingBottom: 40 }}
            />
          )}
        </View>
      </BottomSheetModal>
    );
  },
);
StoryInsightsModal.displayName = 'StoryInsightsModal';
