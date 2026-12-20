require('react-native-gesture-handler/jestSetup');

jest.mock('react-native-permissions', () => ({
  PERMISSIONS: { IOS: {}, ANDROID: {} },
  RESULTS: {
    UNAVAILABLE: 'unavailable',
    BLOCKED: 'blocked',
    DENIED: 'denied',
    GRANTED: 'granted',
    LIMITED: 'limited',
  },
  check: jest.fn(() => Promise.resolve('granted')),
  request: jest.fn(() => Promise.resolve('granted')),
  openSettings: jest.fn(() => Promise.resolve()),
}));

jest.mock('react-native-keychain', () => {
  const store = new Map();
  return {
    ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'u', WHEN_PASSCODE_SET_THIS_DEVICE_ONLY: 'p' },
    ACCESS_CONTROL: { BIOMETRY_ANY: 'BiometryAny', BIOMETRY_ANY_OR_DEVICE_PASSCODE: 'BiometryAnyOrDevicePasscode' },
    BIOMETRY_TYPE: { FACE_ID: 'FaceID', TOUCH_ID: 'TouchID', FACE: 'Face', FINGERPRINT: 'Fingerprint', IRIS: 'Iris' },
    getSupportedBiometryType: jest.fn(() => Promise.resolve('FaceID')),
    setGenericPassword: jest.fn((username, password, o) => {
      store.set((o && o.service) || 'default', { username, password, service: (o && o.service) || 'default' });
      return Promise.resolve({ service: (o && o.service) || 'default', storage: 'mock' });
    }),
    getGenericPassword: jest.fn(o => Promise.resolve(store.get((o && o.service) || 'default') || false)),
    resetGenericPassword: jest.fn(o => {
      store.delete((o && o.service) || 'default');
      return Promise.resolve(true);
    }),
  };
});

jest.mock('react-native-shake', () => ({
  __esModule: true,
  default: { addListener: jest.fn(() => ({ remove: jest.fn() })), removeAllListeners: jest.fn(), configure: jest.fn() },
}));

jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: {
    requestAuthorization: jest.fn(success => success && success()),
    getCurrentPosition: jest.fn(),
    watchPosition: jest.fn(() => 1),
    clearWatch: jest.fn(),
  },
}));

jest.mock('react-native-keyboard-controller', () => {
  const React = require('react');
  const { View, ScrollView } = require('react-native');

  const Box = ({ children, ...props }) =>
    React.createElement(View, props, children);

  return {
    KeyboardProvider: ({ children }) => children,
    KeyboardAvoidingView: Box,
    KeyboardStickyView: Box,
    KeyboardAwareScrollView: ScrollView,
    KeyboardToolbar: Box,
    KeyboardChatScrollView: ScrollView,
    OverKeyboardView: Box,
    KeyboardExtender: Box,
    DefaultKeyboardToolbarTheme: {},
    useKeyboardHandler: jest.fn(),
    KeyboardController: {
      setInputMode: jest.fn(),
      dismiss: jest.fn(),
    },
    KeyboardEvents: {
      emitter: { addListener: jest.fn(() => ({ remove: jest.fn() })) },
    },
    useResizeMode: () => 'native',
  };
});
