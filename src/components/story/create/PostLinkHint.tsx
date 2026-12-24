/** While writing a text story: a small look at the Hopenity post its link will show. */
import FastImage from '@d11/react-native-fast-image';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useHopenityPost } from '../../../hooks/useHopenityPost';
import { useT } from '../../../hooks/useT';
import { findPostLink } from '../../../utils/postLinks';

export function PostLinkHint({ text }: { text: string }) {
  const typed = findPostLink(text)?.postId ?? null;
  // Typing an id digit by digit must not ask the server about each one.
  const [postId, setPostId] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setPostId(typed), 600);
    return () => clearTimeout(timer);
  }, [typed]);
  return postId && postId === typed ? <Hint postId={postId} /> : null;
}

function Hint({ postId }: { postId: string }) {
  const t = useT();
  const post = useHopenityPost(postId);
  if (post === undefined) return null;
  const image = post && !post.sensitive ? post.thumbnailUrl : null;
  return (
    <View style={styles.row}>
      {image ? <FastImage source={{ uri: image }} style={thumb} /> : null}
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={1}>
          {post ? post.authorName ?? 'Hopenity' : t.post_unavailable}
        </Text>
        {post?.caption ? (
          <Text style={styles.caption} numberOfLines={1}>
            {post.caption}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const thumb = { width: 44, height: 44, borderRadius: 8, backgroundColor: '#EEEEF2' };

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 12,
    marginVertical: 6,
    padding: 8,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  info: { flex: 1 },
  title: { color: '#111827', fontSize: 13, fontWeight: '700' },
  caption: { color: '#6B7280', fontSize: 12.5 },
});
