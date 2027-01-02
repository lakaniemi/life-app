import { act, screen } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";

import { HomeScreen } from "@/features/home/home-screen";
import type { ShoppingList } from "@/features/shopping/api";
import type * as Fixtures from "@/testing/fixtures";
import { shoppingListFixture, userFixture } from "@/testing/fixtures";
import { mockApi } from "@/testing/mock-api";
import type * as MockRelease from "@/testing/mock-release";
import { mockNoRelease, mockRelease } from "@/testing/mock-release";
import { never } from "@/testing/promises";
import { pullToRefresh, renderScreen } from "@/testing/render-screen";

jest.mock("@/api/client");
jest.mock("expo-application", () =>
  jest
    .requireActual<typeof MockRelease>("@/testing/mock-release")
    .mockExpoApplication(),
);
// The active family is tested with the families feature's own screens.
jest.mock("@/features/families/active-family", () => ({
  useActiveFamily: () =>
    jest.requireActual<typeof Fixtures>("@/testing/fixtures").familyFixture(),
}));

const getLists = "GET /families/f1/shopping-lists?completed=false";

let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  mockNoRelease();
  api = mockApi({
    "GET /me": () => ({ user: userFixture({ name: "Ellen Ripley" }) }),
    [getLists]: never,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

const setHour = (hour: number) =>
  jest.spyOn(Date.prototype, "getHours").mockReturnValue(hour);

describe("HomeScreen", () => {
  test("shows the update banner and the shopping section, also while the lists load", async () => {
    mockRelease(6);

    await renderScreen(<HomeScreen />);

    expect(
      await screen.findByText(/A new version is available/),
    ).toBeOnTheScreen();
    expect(screen.getByText("Shopping lists")).toBeOnTheScreen();
    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("shows a list added by someone else when pulled down", async () => {
    let shoppingLists: ShoppingList[] = [];
    api.on(getLists, () => ({ shoppingLists }));
    await renderScreen(<HomeScreen />);
    await screen.findByText(/No open lists/);
    shoppingLists = [shoppingListFixture({ name: "Added" })];

    await pullToRefresh("home");

    expect(await screen.findByText("Added")).toBeOnTheScreen();
  });

  test.each([
    { hour: 4, greeting: "Hello, Ellen" },
    { hour: 5, greeting: "Good morning, Ellen" },
    { hour: 12, greeting: "Good afternoon, Ellen" },
    { hour: 18, greeting: "Good evening, Ellen" },
    { hour: 23, greeting: "Hello, Ellen" },
  ])("greets with $greeting at $hour", async ({ hour, greeting }) => {
    setHour(hour);

    await renderScreen(<HomeScreen />);

    expect(await screen.findByText(greeting)).toBeOnTheScreen();
  });

  test("greets without a name until the user has loaded", async () => {
    setHour(8);
    api.on("GET /me", never);

    await renderScreen(<HomeScreen />);

    expect(screen.getByText("Good morning")).toBeOnTheScreen();
  });

  test("updates the greeting when the app returns to the foreground", async () => {
    let changeAppState: (state: AppStateStatus) => void = () => {};
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_, listener) => {
        changeAppState = listener;
        return { remove: jest.fn() };
      });
    setHour(20);
    await renderScreen(<HomeScreen />);
    await screen.findByText("Good evening, Ellen");

    setHour(8);
    await act(() => {
      changeAppState("active");
    });

    expect(screen.getByText("Good morning, Ellen")).toBeOnTheScreen();
  });
});
