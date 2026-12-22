import React from 'react';
import { File, FileArchive, FileImage, FileMusic, FileSpreadsheet, FileText, FileVideo, Presentation } from 'lucide-react-native';
import type { FileKind } from '../../../services/v2/chatFiles';

const ICONS = {
  pdf: FileText,
  doc: FileText,
  text: FileText,
  sheet: FileSpreadsheet,
  slides: Presentation,
  archive: FileArchive,
  image: FileImage,
  audio: FileMusic,
  video: FileVideo,
  other: File,
} as const;

export default function FileTypeIcon({ kind, size, color }: { kind: FileKind; size: number; color: string }) {
  const Icon = ICONS[kind];
  return <Icon size={size} color={color} accessible={false} />;
}
