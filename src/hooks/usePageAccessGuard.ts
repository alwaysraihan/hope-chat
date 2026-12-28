import { useEffect } from 'react';
import { AppState } from 'react-native';
import { selectActivePage, selectAuthToken, setActivePage } from '../redux/features/auth/authSlice';
import { runsPage } from '../services/pageService';
import { useAppDispatch, useAppSelector } from './redux';

/**
 * Chatting as a page is never taken on trust: a link, a notification or another login can name any page. Ask the server
 * on every switch, on a new login and when the app returns, and go back to the person if the page is not theirs.
 * When the server cannot be asked, nothing changes: it refuses that page's chats on its side anyway.
 */
export function usePageAccessGuard(): void {
  const dispatch = useAppDispatch();
  const token = useAppSelector(selectAuthToken);
  const pageId = useAppSelector(selectActivePage)?.id;
  useEffect(() => {
    if (!token || !pageId) return undefined;
    let live = true;
    const check = () => {
      void runsPage(token, pageId).then(mine => { if (live && mine === false) dispatch(setActivePage(null)); });
    };
    check();
    const sub = AppState.addEventListener('change', s => { if (s === 'active') check(); });
    return () => { live = false; sub.remove(); };
  }, [token, pageId, dispatch]);
}
