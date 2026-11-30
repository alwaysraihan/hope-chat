import { Linking } from 'react-native';

/**
 * Open a hopenity.com path in the Hopenity app (custom scheme, works without a
 * valid universal-link setup), falling back to the website when Hopenity is not
 * installed.
 */
export function openInHopenity(path: string): void {
  const clean = path.startsWith('/') ? path : `/${path}`;
  const deep = `hopenity://hopenity.com${clean}`;
  const web = `https://hopenity.com${clean}`;
  Linking.canOpenURL(deep)
    .then(ok => Linking.openURL(ok ? deep : web))
    .catch(() => Linking.openURL(web).catch(() => undefined));
}
