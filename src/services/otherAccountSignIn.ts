/**
 * "Log in to another account". The app keeps one account at a time, so this is the normal safe logout, plus a
 * note (for this run only) that stops Hopenity's shared session signing the same person straight back in.
 */
import type { AppDispatch } from '../redux/store';
import { performLogout } from './logout';

let requested = false;

export const otherAccountRequested = () => requested;
export const clearOtherAccountRequest = () => { requested = false; };

export function switchToOtherAccount(dispatch: AppDispatch, removeFromDevice: boolean): void {
  requested = true; // before the logout: the login screen reads it as it mounts
  performLogout(dispatch, { removeFromDevice });
}
