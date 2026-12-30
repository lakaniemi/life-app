import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { NetworkError } from "@/api/errors";
import { FamilySetupScreen } from "@/features/families/family-setup-screen";
import { userFixture } from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import type * as MockRouter from "@/testing/mock-router";
import { mockRouter } from "@/testing/mock-router";
import { never } from "@/testing/promises";
import { press, renderScreen } from "@/testing/render-screen";

jest.mock("@/api/client");
jest.mock("expo-router", () =>
  jest
    .requireActual<typeof MockRouter>("@/testing/mock-router")
    .mockExpoRouter(),
);

const mockSignOut = jest.fn();
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ status: "signedIn", signOut: mockSignOut }),
}));

// Ellen Ripley, without a family. Her name arrives when the test says so.
let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  api = mockApi({
    "GET /me": controlled(() => ({
      user: userFixture({ name: "Ellen Ripley" }),
    })),
    "GET /families": () => ({ families: [] }),
  });
});

afterEach(() => {
  onlineManager.setOnline(true);
});

const createCard = "Create a family";
const joinCard = "Join a family";

describe("FamilySetupScreen", () => {
  test("shows loading, not the choice, until the families are known", async () => {
    api.on("GET /families", never);

    await renderScreen(<FamilySetupScreen />);

    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
    expect(screen.queryByText(createCard)).toBeNull();
    expect(screen.queryByText(joinCard)).toBeNull();
  });

  test("shows an error, not the choice, when loading fails, and Retry loads again", async () => {
    api.once("GET /families", () => {
      throw new NetworkError("no response");
    });

    await renderScreen(<FamilySetupScreen />);

    const retry = await screen.findByRole("button", { name: "Retry" });
    expect(screen.queryByText(createCard)).toBeNull();
    expect(screen.queryByText(joinCard)).toBeNull();

    await fireEvent.press(retry);

    expect(await screen.findByText(createCard)).toBeOnTheScreen();
  });

  test("says it's offline, and loads once back online", async () => {
    onlineManager.setOnline(false);

    await renderScreen(<FamilySetupScreen />);

    expect(screen.getByText(/You're offline/)).toBeOnTheScreen();
    expect(screen.queryByText(createCard)).toBeNull();
    expect(screen.queryByText(joinCard)).toBeNull();

    await act(() => {
      onlineManager.setOnline(true);
    });

    expect(await screen.findByText(createCard)).toBeOnTheScreen();
  });

  test("offers sign-out and shows the banner, also before the families are known", async () => {
    api.on("GET /families", never);

    await renderScreen(
      <FamilySetupScreen banner={<Text>Update available</Text>} />,
    );
    await act(() => {
      api.nextPending("GET /me").succeed();
    });

    expect(screen.getByText("Update available")).toBeOnTheScreen();
    expect(
      await screen.findByText("Signed in as Ellen Ripley"),
    ).toBeOnTheScreen();

    await press("Sign out");

    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  test.each([
    { card: createCard, path: "/create-family" },
    { card: joinCard, path: "/scan-invite" },
  ])('opens $path from "$card"', async ({ card, path }) => {
    await renderScreen(<FamilySetupScreen />);

    await fireEvent.press(await screen.findByText(card));

    expect(mockRouter.push).toHaveBeenCalledWith(path);
  });
});
