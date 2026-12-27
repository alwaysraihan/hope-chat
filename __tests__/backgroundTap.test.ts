import { listTouchEnd, listTouchStart, messageTouched, onDoubleTapBackground, onTapOutsideTray } from '../src/components/message/trayDismiss';

const at = (x: number, y: number, fingers = 1) => ({ nativeEvent: { pageX: x, pageY: y, touches: Array(fingers).fill(0) } });
let now = 0;
const open = jest.fn();
let stop: () => void;
beforeEach(() => { now += 10000; open.mockClear(); jest.spyOn(Date, 'now').mockImplementation(() => now); stop = onDoubleTapBackground(open); });
afterEach(() => { stop(); jest.restoreAllMocks(); });

const touch = ({ x = 50, y = 50, toY = 50, held = 60, message = false, fingers = 1 } = {}) => {
  listTouchStart(at(x, y, fingers));
  now += held;
  if (message) messageTouched();
  listTouchEnd(at(x, toY));
  now += 80;
};

it('two quick taps on the background open quick replies once', () => {
  touch(); expect(open).not.toHaveBeenCalled();
  touch(); touch();
  expect(open).toHaveBeenCalledTimes(1);
});

it('scrolling, holding, pinching, and taps on a message do not', () => {
  touch({ toY: 90 }); touch({ toY: 90 });
  touch({ held: 400 }); touch({ held: 400 });
  touch({ fingers: 2 }); touch({ fingers: 2 });
  touch({ message: true }); touch({ message: true });
  now += 1000;
  touch(); now += 600; touch();
  expect(open).not.toHaveBeenCalled();
});

it('a tap that closes an open tray does not count', () => {
  const closeTray = onTapOutsideTray(() => closeTray());
  touch(); touch();
  expect(open).not.toHaveBeenCalled();
});

it('nothing opens once the message box is gone', () => {
  stop(); touch(); touch();
  expect(open).not.toHaveBeenCalled();
});
