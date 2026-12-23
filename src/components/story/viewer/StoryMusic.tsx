/** Ported from Hopenity Story/src/components/StoryMusic. */
/**
 * A story's music. It keeps the video's clock itself, so a tick re-renders this small piece and not the whole viewer.
 */
import React, { forwardRef, useImperativeHandle, useState } from 'react';
import { ParallelAudio } from '../shared/ParallelAudio';

export interface StoryMusicHandle {
  setTime: (seconds: number) => void;
}

type Props = Omit<React.ComponentProps<typeof ParallelAudio>, 'videoTime'>;

export const StoryMusic = forwardRef<StoryMusicHandle, Props>((props, ref) => {
  const [videoTime, setVideoTime] = useState(0);
  useImperativeHandle(ref, () => ({ setTime: (s) => setVideoTime(Math.round(s * 10) / 10) }), []);
  return <ParallelAudio {...props} videoTime={videoTime} />;
});
StoryMusic.displayName = 'StoryMusic';
