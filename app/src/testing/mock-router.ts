// What `useRouter()` returns in a test file that mocks the router. Add a
// method here when a screen starts using it.
export const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  back: jest.fn(),
};

// For a screen test, which renders outside a route tree:
//   import type * as MockRouter from "@/testing/mock-router";
//   jest.mock("expo-router", () =>
//     jest
//       .requireActual<typeof MockRouter>("@/testing/mock-router")
//       .mockExpoRouter(),
//   );
// It replaces the mock in jest.setup.ts, so it repeats useIsFocused. Redirect
// renders nothing, as the real one throws outside a route tree.
export const mockExpoRouter = () => ({
  ...jest.requireActual<typeof import("expo-router")>("expo-router"),
  useIsFocused: () => true,
  useRouter: () => mockRouter,
  Redirect: () => null,
});
