import { useMemo } from 'react';
import { useAppSelector } from '../../hooks/redux';
import { selectHopenityProfile } from '../../redux/features/auth/authSlice';
import type { Face } from '../../services/location/mapHtml';
import { resolveImageUrl } from '../../services/story/storyHopenityApi';

/** My own name and photo (the page's while acting as a page) for a map marker. */
export function useMyFace(): Face {
  const page = useAppSelector(s => s.auth.activePage);
  const profile = useAppSelector(selectHopenityProfile);
  const name = (page ? page.name : profile?.displayName) ?? '';
  const photo = page ? page.image : profile?.avatarUrl;
  return useMemo(() => ({ name, photo: photo ? resolveImageUrl(photo) || null : null }), [name, photo]);
}
