import React from 'react';
import { View, type ViewProps } from 'react-native';
import { makeMutable } from 'react-native-reanimated';

/** True while a finger is on a sideways scroller: the tab swipe then stays out of the way. */
export const railHeld = makeMutable(false);

const hold = () => { railHeld.value = true; };
const release = () => { railHeld.value = false; };

/** Wrap a horizontal row (stories, filter chips) so swiping it never changes the tab. */
export default function SwipeRail(props: ViewProps) {
  return <View {...props} onTouchStart={hold} onTouchEnd={release} onTouchCancel={release} />;
}
