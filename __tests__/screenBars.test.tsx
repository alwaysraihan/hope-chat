/** Clock and battery icons follow the screen in front, and never fall back to white on a white screen. */
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));
jest.mock('react-native-edge-to-edge', () => ({ SystemBars: { setStyle: jest.fn() } }));

import React from 'react';
import { StatusBar } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { AppBars, ScreenBars, type BarIcons } from '../src/ui/ScreenBars';

const set = jest.spyOn(StatusBar, 'setBarStyle').mockImplementation(() => undefined);
const last = () => set.mock.calls[set.mock.calls.length - 1][0];
const flush = () => act(async () => { await new Promise<void>(r => setImmediate(() => r())); });
const App = ({ theme, screen }: { theme: BarIcons; screen?: BarIcons }) => (
  <><AppBars icons={theme} />{screen ? <ScreenBars icons={screen} /> : null}</>
);

test('a dark screen gets white icons, and leaving it gives the theme icons back', async () => {
  let r!: renderer.ReactTestRenderer;
  await act(async () => { r = renderer.create(<App theme="dark" />); });
  await flush();
  expect(last()).toBe('dark-content');
  await act(async () => { r.update(<App theme="dark" screen="light" />); });
  await flush();
  expect(last()).toBe('light-content');
  await act(async () => { r.update(<App theme="dark" />); });
  await flush();
  expect(last()).toBe('dark-content');
  // The theme changes while the dark screen is open, and shows after it closes.
  await act(async () => { r.update(<App theme="light" screen="light" />); });
  await act(async () => { r.update(<App theme="light" />); });
  await flush();
  expect(last()).toBe('light-content');
  await act(async () => { r.unmount(); });
});

test('a dark screen behind another one does not decide', async () => {
  mockFocused = false;
  let r!: renderer.ReactTestRenderer;
  await act(async () => { r = renderer.create(<App theme="dark" screen="light" />); });
  await flush();
  expect(last()).toBe('dark-content');
  await act(async () => { r.unmount(); });
});
