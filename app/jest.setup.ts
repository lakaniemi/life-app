import { notifyManager } from "@tanstack/react-query";
import { configure } from "@testing-library/react-native";
import { NativeModules } from "react-native";

// Initializes i18next once, as the root layout does in the app.
import "@/i18n/i18n";

// TanStack Query tells components of a change in a timeout, which act doesn't
// wait for: the update would land whenever the timer fires, often outside act.
// A microtask is within what act waits for.
notifyManager.setScheduler(queueMicrotask);

type AnimationEndCallback = (result: { finished: boolean }) => void;

// NativeModules is untyped, and the preset replaces its members with mocks.
const { NativeAnimatedModule } = NativeModules as {
  NativeAnimatedModule: { startAnimatingNode: jest.Mock };
};

// The preset ends native-driven animations 16 ms later, on a real timer. Paper's
// Menu starts a hide animation when it mounts, and its end stops rendering the
// menu: a press that came in between opened a menu that then vanished for good.
// Ending at once leaves no in-between.
NativeAnimatedModule.startAnimatingNode.mockImplementation(
  (
    _animationId: number,
    _nodeTag: number,
    _config: unknown,
    endCallback: AnimationEndCallback,
  ) => {
    endCallback({ finished: true });
  },
);

// A warning or an error that no test expected fails the test, so the logs stay
// quiet and a new one gets looked at. A test that expects one mocks the method
// itself, which replaces this.
let unexpectedLogs: string[] = [];

beforeEach(() => {
  unexpectedLogs = [];
  for (const method of ["error", "warn"] as const) {
    jest.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      unexpectedLogs.push(`console.${method}: ${args.map(String).join(" ")}`);
    });
  }
});

afterEach(() => {
  // eslint-disable-next-line jest/no-standalone-expect -- applies to every test
  expect(unexpectedLogs).toEqual([]);
});

// The preset loads modules on first use, so a file's first render also
// compiles what it shows. On CI's cold cache that can outlast the default 1 s
// of findBy and waitFor. Under Jest's 5 s test timeout, so a missing element
// still fails as "Unable to find".
configure({ asyncUtilTimeout: 4000 });

// Tests render without the native safe-area provider that Expo Router sets up
// in the app, so the library's own mock supplies fixed insets.
jest.mock(
  "react-native-safe-area-context",
  () =>
    jest.requireActual<
      typeof import("react-native-safe-area-context/jest/mock")
    >("react-native-safe-area-context/jest/mock").default,
);

// Reanimated needs its native code as soon as it's imported, and so does its
// own mock (4.7). Add a component here when the app starts animating it.
const mockReanimated = () => ({
  __esModule: true,
  default: {
    View: jest.requireActual<typeof import("react-native")>("react-native")
      .View,
  },
});
jest.mock("react-native-reanimated", () => mockReanimated());
// Expo Router's testing library replaces the mock above with this one.
jest.mock("react-native-reanimated/mock", () => mockReanimated());

// Screen tests render a screen on its own, outside a route tree, where
// useIsFocused (used by useApiQuery) would throw. A test of focus behavior
// can render a route tree with expo-router/testing-library and requireActual.
// The router itself stays real here, for the tests that render a route tree. A
// screen test that needs `useRouter` mocks it with src/testing/mock-router.ts.
jest.mock("expo-router", () => ({
  ...jest.requireActual<typeof import("expo-router")>("expo-router"),
  useIsFocused: () => true,
}));

// The real URL comes from app.config.ts through expo-constants, which tests
// don't load. No test reaches the network: they mock fetch or the client.
jest.mock("@/lib/config", () => ({
  apiUrl: "https://api.test",
  latestApkUrl: "https://releases.test/life-app.apk",
  latestReleaseUrl: "https://releases.test/latest.json",
  googleWebClientId: "test-web-client.apps.googleusercontent.com",
}));
