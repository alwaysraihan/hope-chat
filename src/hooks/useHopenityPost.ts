import { useEffect, useState } from 'react';
import { fetchHopenityPost, peekHopenityPost, type HopenityPost } from '../services/hopenityPostService';

/** undefined while loading, null when the post cannot be shown (private, deleted, blocked or the request failed). */
export function useHopenityPost(postId: string): HopenityPost | null | undefined {
  const [state, setState] = useState(() => ({ id: postId, post: peekHopenityPost(postId) }));
  useEffect(() => {
    let cancelled = false;
    fetchHopenityPost(postId).then(post => {
      if (!cancelled) setState({ id: postId, post });
    });
    return () => {
      cancelled = true;
    };
  }, [postId]);
  return state.id === postId ? state.post : peekHopenityPost(postId);
}
