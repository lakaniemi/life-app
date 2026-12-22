import { notifyManager } from "@tanstack/react-query";
import { configure } from "@testing-library/react-native";

// Initializes i18next once, as the root layout does in the app.
import "@/i18n/i18n";

// TanStack Query tells components of a change in a timeout, which act doesn't
// wait for: the update would land whenever the timer fires, often outside act.
// A microtask is within what act waits for.
notifyManager.setScheduler(queueMicrotask);

// The preset loads modules on first use, so a file's first render also
// compiles what it shows. On CI's cold cache that can outlast the default 1 s
// of findBy and waitFor. Under Jest's 5 s test timeout, so a missing element
// still fails as "Unable to find".
configure({ asyncUtilTimeout: 4000 });

// Tests render without the native safe-area provider that Expo Router sets up
// in the app, so the library's own mock supplies fixed insets.
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);

// Screen tests render a screen on its own, outside a route tree, where
// useIsFocused (used by useApiQuery) would throw. A test of focus behavior
// can render a route tree with expo-router/testing-library and requireActual.
jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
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
