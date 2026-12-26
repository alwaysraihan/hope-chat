import React, { createContext, useContext, useMemo } from 'react';
import { View, type ViewProps } from 'react-native';
import { Gesture, GestureDetector, type GestureType } from 'react-native-gesture-handler';
import { makeMutable } from 'react-native-reanimated';

/** The swipe between the main tabs that this screen sits in. */
export const TabPan = createContext<GestureType | null>(null);

/** True while a finger is on a sideways scroller: the tab swipe then stays out of the way. */
export const railHeld = makeMutable(false);

const hold = () => { railHeld.value = true; };
const release = () => { railHeld.value = false; };

/**
 * Wrap ONE horizontal scroller (stories, filter chips, slides) so swiping it never changes the tab.
 * The tab swipe waits for the scroller to let go. Without that the two race for the finger, and when the tab swipe
 * wins it moves nothing but still stops the scroller.
 */
export default function SwipeRail({ children, ...view }: Omit<ViewProps, 'children'> & { children: React.ReactElement }) {
  const pan = useContext(TabPan);
  const scroll = useMemo(() => (pan ? Gesture.Native().blocksExternalGesture(pan) : null), [pan]);
  return (
    <View {...view} onTouchStart={hold} onTouchEnd={release} onTouchCancel={release}>
      {scroll ? <GestureDetector gesture={scroll}>{children}</GestureDetector> : children}
    </View>
  );
}
