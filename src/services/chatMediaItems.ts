/** The photos and videos of an open chat, oldest first, for swiping through them. */
export type ViewerItem = {
  id: string;
  type: 'image' | 'video';
  url: string;
  thumbnail?: string;
  /** Who sent it. */
  title?: string;
  at?: number;
};

type Row = {
  _id: string | number;
  createdAt?: Date | number | string;
  user?: { _id?: string | number; name?: string };
  deleted?: boolean;
  media?: { type?: string; url?: string; remoteUri?: string; localUri?: string; thumbnail?: string; uploading?: boolean } | null;
};

export function chatMediaItems(rows: readonly unknown[], me: string, you: string): ViewerItem[] {
  const items: ViewerItem[] = [];
  for (const row of rows as readonly Row[]) {
    const m = row.media;
    if (!m || row.deleted || m.uploading || (m.type !== 'image' && m.type !== 'video')) continue;
    const url = m.url ?? m.remoteUri ?? m.localUri;
    if (!url) continue;
    items.push({
      id: String(row._id),
      type: m.type,
      url,
      thumbnail: m.thumbnail || undefined,
      title: String(row.user?._id ?? '') === me ? you : row.user?.name || undefined,
      at: row.createdAt ? new Date(row.createdAt).getTime() : undefined,
    });
  }
  return items;
}
