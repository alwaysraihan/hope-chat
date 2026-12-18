import React, { useState } from 'react';
import Animated, { Easing, ReduceMotion, FadeInDown } from 'react-native-reanimated';

const pop = FadeInDown.duration(220).easing(Easing.out(Easing.cubic)).withInitialValues({ transform: [{ translateY: 36 }] }).reduceMotion(ReduceMotion.System);

/** A message you just sent glides up from the composer. Decided once on mount, so history and acks never re-animate. */
export default function SendPop({ active, children }: { active: boolean; children: React.ReactNode }) {
  const [animate] = useState(active);
  return <Animated.View entering={animate ? pop : undefined}>{children}</Animated.View>;
}
