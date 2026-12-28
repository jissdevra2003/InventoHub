// Silence noisy console.error / console.log calls from Express handlers and dotenv
// during expected 400/401/403/404/409 test paths.
// Direct assignment at module scope is used (instead of jest.spyOn) so Jest's
// `restoreMocks: true` does not undo silencing after each test and top-level
// imports like dotenv.config() stay quiet too.
// Jest itself still prints full assertion diffs, uncaught errors, and stack traces.
// Opt back in for debugging with: SHOW_TEST_LOGS=1 npm test
if (process.env.SHOW_TEST_LOGS !== '1') {
  console.error = () => {};
  console.log = () => {};
}
