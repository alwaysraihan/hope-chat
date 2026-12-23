import React from 'react';
import {
  Aperture,
  Brush,
  Calendar,
  Camera,
  ChartColumn,
  CircleCheck,
  CircleHelp,
  CirclePause,
  CirclePlay,
  CirclePlus,
  CircleX,
  Clock,
  CloudUpload,
  Eye,
  Globe,
  Heart,
  Images,
  LayoutGrid,
  Mail,
  Move,
  Music,
  Pause,
  Play,
  Search,
  Send,
  Smile,
  SwitchCamera,
  Timer,
  Trash2,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
  ZapOff,
  type LucideIcon,
} from 'lucide-react-native';

/**
 * Hopenity draws the story UI with Ionicons; HopeChat has no react-native-vector-icons, so each glyph is the closest
 * lucide icon at the same size and colour. `filled` glyphs (Ionicons' solid variants) are filled with the colour;
 * `disc` glyphs (close-circle, checkmark-circle) are a solid disc with the mark knocked out in white.
 */
type Entry = { icon: LucideIcon; filled?: boolean; disc?: boolean };

const ICONS: Record<string, Entry> = {
  // viewer
  'heart-outline': { icon: Heart },
  heart: { icon: Heart, filled: true },
  'paper-plane-outline': { icon: Send },
  'cloud-upload-outline': { icon: CloudUpload },
  'musical-notes': { icon: Music },
  'musical-notes-outline': { icon: Music },
  'trash-outline': { icon: Trash2 },
  trash: { icon: Trash2 },
  'volume-mute': { icon: VolumeX },
  'volume-high': { icon: Volume2 },
  play: { icon: Play, filled: true },
  pause: { icon: Pause, filled: true },
  close: { icon: X },
  'eye-outline': { icon: Eye },
  // composer
  'close-circle': { icon: CircleX, disc: true },
  'globe-outline': { icon: Globe },
  people: { icon: Users },
  'aperture-outline': { icon: Aperture },
  send: { icon: Send, filled: true },
  'happy-outline': { icon: Smile },
  brush: { icon: Brush },
  'grid-outline': { icon: LayoutGrid },
  'images-outline': { icon: Images },
  images: { icon: Images },
  move: { icon: Move },
  'arrow-undo': { icon: Undo2 },
  search: { icon: Search },
  'stats-chart-outline': { icon: ChartColumn },
  'help-circle-outline': { icon: CircleHelp },
  'mail-outline': { icon: Mail },
  mail: { icon: Mail },
  'time-outline': { icon: Clock },
  'calendar-outline': { icon: Calendar },
  'camera-outline': { icon: Camera },
  flash: { icon: Zap, filled: true },
  'flash-off': { icon: ZapOff },
  'timer-outline': { icon: Timer },
  'camera-reverse': { icon: SwitchCamera },
  'pause-circle-outline': { icon: CirclePause },
  'play-circle-outline': { icon: CirclePlay },
  'checkmark-circle': { icon: CircleCheck, disc: true },
  'add-circle-outline': { icon: CirclePlus },
};

export const StoryIcon = ({ name, size, color }: { name: string; size: number; color: string }) => {
  const entry = ICONS[name];
  if (!entry) return null;
  const Icon = entry.icon;
  if (entry.disc) return <Icon size={size} color="#FFFFFF" fill={color} strokeWidth={2} />;
  return <Icon size={size} color={color} fill={entry.filled ? color : 'none'} strokeWidth={2} />;
};
