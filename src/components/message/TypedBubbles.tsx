import React from 'react';
import { ActivityIndicator, Image, Linking, Pressable, Text, View } from 'react-native';
import { Download, Forward, Phone, UserRound } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { formatBytes } from '../../services/v2/storage';
import { extensionOfName, fileKind, openChatFile } from '../../services/v2/chatFiles';
import FileTypeIcon from './v2/FileTypeIcon';
import { Toast } from '../Toast';

type Meta = Record<string, unknown> | undefined;

const str = (m: Meta, ...keys: string[]): string => {
  for (const k of keys) {
    const v = m?.[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
};
const num = (m: Meta, ...keys: string[]): number | undefined => {
  for (const k of keys) {
    const v = m?.[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return undefined;
};

/** Small italic "Forwarded" line above a forwarded message. */
export function ForwardedLabel({ light }: { light?: boolean }) {
  const c = useColors();
  const color = light ? 'rgba(255,255,255,0.8)' : c.textSecondary;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 }} accessible accessibilityLabel="Forwarded">
      <Forward size={12} color={color} strokeWidth={2} accessible={false} />
      <Text style={{ color, fontSize: 11.5, fontStyle: 'italic' }} maxFontSizeMultiplier={1.3}>Forwarded</Text>
    </View>
  );
}

/** Shown instead of a photo, video or file when Data saver says not to download by itself. */
export function DownloadPlaceholder({
  label, sizeBytes, onPress, width = 210, height = 210,
}: { label: string; sizeBytes?: number; onPress: () => void; width?: number; height?: number | 'auto' }) {
  const c = useColors();
  const size = sizeBytes ? ` · ${formatBytes(sizeBytes)}` : '';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Download ${label}${size}`}
      style={{ width, height: height === 'auto' ? undefined : height, minHeight: 64, borderRadius: 14, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12 }}
    >
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.primaryStrong, alignItems: 'center', justifyContent: 'center' }}>
        <Download size={22} color="#fff" strokeWidth={2.2} accessible={false} />
      </View>
      <Text style={{ color: c.textPrimary, fontSize: 13, fontWeight: '600' }}>{`${label}${size}`}</Text>
    </Pressable>
  );
}

export function FileBubble({ meta, isOwn, autoDownload }: { meta: Meta; isOwn: boolean; autoDownload: boolean }) {
  const c = useColors();
  const [forced, setForced] = React.useState(false);
  const name = str(meta, 'name', 'fileName', 'filename') || 'File';
  const url = str(meta, 'url', 'remoteUri');
  const size = num(meta, 'size', 'bytes');
  const mime = str(meta, 'mime', 'mimeType');
  const [busy, setBusy] = React.useState(false);
  if (!isOwn && !autoDownload && !forced) {
    return <DownloadPlaceholder label={name} sizeBytes={size} onPress={() => setForced(true)} width={240} height="auto" />;
  }
  const open = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await openChatFile({ url, name, mime: mime || undefined });
    } catch {
      Toast.error("Couldn't open this file. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const fg = isOwn ? '#fff' : c.textPrimary;
  const sub = isOwn ? 'rgba(255,255,255,0.8)' : c.textSecondary;
  const detail = [extensionOfName(name).toUpperCase(), size ? formatBytes(size) : ''].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={() => void open()}
      disabled={!url}
      accessibilityRole="button"
      accessibilityState={{ busy }}
      accessibilityLabel={`File ${name}${size ? `, ${formatBytes(size)}` : ''}${url ? '. Tap to download and open' : ''}`}
      style={{ width: 250, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: isOwn ? c.bubbleOut : c.surface }}
    >
      <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: 'rgba(127,127,127,0.18)', alignItems: 'center', justifyContent: 'center' }}>
        <FileTypeIcon kind={fileKind(name, mime)} size={22} color={fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} ellipsizeMode="middle" style={{ color: fg, fontWeight: '600', fontSize: 14.5 }}>{name}</Text>
        {detail ? <Text style={{ color: sub, fontSize: 12.5 }}>{detail}</Text> : null}
      </View>
      {url ? (busy ? <ActivityIndicator size="small" color={fg} /> : <Download size={18} color={sub} accessible={false} />) : null}
    </Pressable>
  );
}

export function ContactBubble({ meta, isOwn }: { meta: Meta; isOwn: boolean }) {
  const c = useColors();
  const name = str(meta, 'name', 'displayName') || 'Contact';
  const phone = str(meta, 'phone', 'number');
  const fg = isOwn ? '#fff' : c.textPrimary;
  const sub = isOwn ? 'rgba(255,255,255,0.8)' : c.textSecondary;
  return (
    <Pressable
      onPress={() => { if (phone) void Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`).catch(() => undefined); }}
      disabled={!phone}
      accessibilityRole="button"
      accessibilityLabel={`Contact ${name}${phone ? `, ${phone}. Tap to call` : ''}`}
      style={{ width: 250, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: isOwn ? c.bubbleOut : c.surface }}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(127,127,127,0.18)', alignItems: 'center', justifyContent: 'center' }}>
        <UserRound size={22} color={fg} accessible={false} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: fg, fontWeight: '600', fontSize: 14.5 }}>{name}</Text>
        {phone ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Phone size={12} color={sub} accessible={false} />
            <Text numberOfLines={1} style={{ color: sub, fontSize: 12.5 }}>{phone}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Sticker or GIF: the image alone, no bubble background. */
export function StickerBubble({ meta, isGif, isOwn, autoDownload }: { meta: Meta; isGif: boolean; isOwn: boolean; autoDownload: boolean }) {
  const [forced, setForced] = React.useState(false);
  const url = str(meta, 'url', 'remoteUri');
  const w = num(meta, 'width', 'w') ?? 1;
  const h = num(meta, 'height', 'h') ?? 1;
  const side = isGif ? 220 : 140;
  const width = w >= h ? side : Math.round((side * w) / h);
  const height = w >= h ? Math.round((side * h) / w) : side;
  if (!url) return null;
  if (!isOwn && !autoDownload && !forced) {
    return <DownloadPlaceholder label={isGif ? 'GIF' : 'Sticker'} sizeBytes={num(meta, 'size', 'bytes')} onPress={() => setForced(true)} width={width} height={height} />;
  }
  return (
    <Image
      source={{ uri: url }}
      style={{ width, height }}
      resizeMode="contain"
      accessible
      accessibilityLabel={isGif ? 'GIF' : 'Sticker'}
    />
  );
}
