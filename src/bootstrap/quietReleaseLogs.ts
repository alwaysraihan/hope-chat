/**
 * Release builds: drop debug logging. Formatting and bridging these lines costs time on busy
 * screens, and some of them mention chat data. Warnings and errors stay.
 */
if (!__DEV__) {
  const quiet = () => {};
  console.log = quiet;
  console.info = quiet;
  console.debug = quiet;
}
