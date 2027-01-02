import { router, type Href } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import type { ReactElement } from "react";
import { Linking, Text } from "react-native";

import RootLayout from "@/app/_layout";
import CreateFamilyRoute from "@/app/create-family";
import JoinRoute from "@/app/join";
import JoinWithInviteRoute from "@/app/join-with-invite";
import ScanInviteRoute from "@/app/scan-invite";
import ShoppingListsRoute from "@/app/shopping-lists";
import ShoppingListRoute from "@/app/shopping-lists/[listId]";
import EditListRoute from "@/app/shopping-lists/[listId]/edit";
import FinishShoppingRoute from "@/app/shopping-lists/[listId]/finish";
import { useActiveFamily } from "@/features/families/active-family";
import { familyKeys, type Family } from "@/features/families/api";
import { appQueryClient, resetAppShell } from "@/testing/mock-app-shell";

// For navigation tests: the real root layout and router, with the real family
// setup, invite and shopping list routes. The other screens are a line of
// text. The test file needs the `jest.mock` lines listed in mock-app-shell.tsx.

const urlListeners = new Set<(event: { url: string }) => void>();

// The link the app was started with, if any.
export const mockLaunchLink = (url: string | null) =>
  jest.spyOn(Linking, "getInitialURL").mockResolvedValue(url);

// Call in `beforeEach`: a signed-out user, an empty cache and no launch link.
export const resetApp = () => {
  resetAppShell();
  urlListeners.clear();
  mockLaunchLink(null);
  jest.spyOn(Linking, "addEventListener").mockImplementation((_, listener) => {
    urlListeners.add(listener);
    return {
      remove: () => urlListeners.delete(listener),
    };
  });
};

// Throws if it's ever rendered without a family.
const HomeProbe = () => <Text>Home of {useActiveFamily().name}</Text>;

type RenderAppOptions = {
  // For a test that starts from something on Home, such as a feature's section.
  home?: () => ReactElement;
};

export const renderApp = (
  initialUrl: string,
  { home = HomeProbe }: RenderAppOptions = {},
) =>
  renderRouter(
    {
      _layout: RootLayout,
      index: home,
      "family-setup": () => <Text>Family setup</Text>,
      "create-family": CreateFamilyRoute,
      join: JoinRoute,
      "join-with-invite": JoinWithInviteRoute,
      "scan-invite": ScanInviteRoute,
      update: () => <Text>Update</Text>,
      about: () => <Text>About</Text>,
      account: () => <Text>Account panel</Text>,
      family: () => <Text>Family</Text>,
      invite: () => <Text>Invite</Text>,
      "shopping-lists/index": ShoppingListsRoute,
      "shopping-lists/[listId]": ShoppingListRoute,
      "shopping-lists/[listId]/edit": EditListRoute,
      "shopping-lists/[listId]/finish": FinishShoppingRoute,
      "sign-in": () => <Text>Sign-in screen</Text>,
    },
    { initialUrl },
  );

// A link opened while the app runs. The router's testing library disconnects
// it from links, so this also navigates, as the router does with a link in the
// app.
export const openLink = (path: Href & string) =>
  act(() => {
    urlListeners.forEach((listener) => {
      listener({ url: `lifeapp:/${path}` });
    });
    router.navigate(path);
  });

// What the app has cached, as after a restore at launch. Inside `act` once the
// app is rendered.
export const cacheFamilies = (families: Family[]) =>
  appQueryClient().setQueryData(familyKeys.list(), { families });

// When a guard removes Home from under the open account panel, the panel is
// first in the stack for one render. Expo Router warns about that in
// development, once.
export const expectModalWarning = () =>
  jest.spyOn(console, "warn").mockImplementation(() => {});

// For a button on a screen that has just opened, which may still be loading.
export const pressOnceShown = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole("button", { name }));
