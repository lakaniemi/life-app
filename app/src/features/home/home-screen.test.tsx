import { screen } from "@testing-library/react-native";

import { HomeScreen } from "@/features/home/home-screen";
import type * as Fixtures from "@/testing/fixtures";
import { mockApi } from "@/testing/mock-api";
import type * as MockRelease from "@/testing/mock-release";
import { mockRelease } from "@/testing/mock-release";
import { never } from "@/testing/promises";
import { renderScreen } from "@/testing/render-screen";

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

describe("HomeScreen", () => {
  test("shows the update banner and the shopping card, also while the card loads", async () => {
    mockRelease(6);
    mockApi({ "GET /families/f1/shopping-lists?completed=false": never });

    await renderScreen(<HomeScreen />);

    expect(
      await screen.findByText(/A new version is available/),
    ).toBeOnTheScreen();
    expect(screen.getByText("Shopping")).toBeOnTheScreen();
    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });
});
