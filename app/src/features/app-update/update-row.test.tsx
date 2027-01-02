import { onlineManager } from "@tanstack/react-query";
import { screen } from "@testing-library/react-native";

import { UpdateRow } from "@/features/app-update/update-row";
import type * as MockRelease from "@/testing/mock-release";
import { mockRelease, mockReleaseCheckFailure } from "@/testing/mock-release";
import type * as MockRouter from "@/testing/mock-router";
import { mockRouter } from "@/testing/mock-router";
import { press, renderScreen } from "@/testing/render-screen";

jest.mock("expo-application", () =>
  jest
    .requireActual<typeof MockRelease>("@/testing/mock-release")
    .mockExpoApplication(),
);
jest.mock("expo-router", () =>
  jest
    .requireActual<typeof MockRouter>("@/testing/mock-router")
    .mockExpoRouter(),
);

afterEach(() => {
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
});

describe("UpdateRow", () => {
  test("says the app is up to date when the latest release is the running one", async () => {
    mockRelease(5);

    await renderScreen(<UpdateRow />);

    expect(await screen.findByText("You're up to date")).toBeOnTheScreen();
  });

  test("says when the check failed", async () => {
    mockReleaseCheckFailure();

    await renderScreen(<UpdateRow />);

    expect(
      await screen.findByText("Couldn't check for updates"),
    ).toBeOnTheScreen();
  });

  test("says it couldn't check when offline", async () => {
    onlineManager.setOnline(false);

    await renderScreen(<UpdateRow />);

    expect(
      await screen.findByText("Couldn't check for updates"),
    ).toBeOnTheScreen();
  });

  test("finds a release published since the last check, when asked", async () => {
    mockRelease(5);
    await renderScreen(<UpdateRow />);
    await screen.findByText("You're up to date");
    mockRelease(6);

    await press("Check for updates");

    expect(
      await screen.findByText("Version 0.0.6 is available"),
    ).toBeOnTheScreen();
  });

  test("Install opens the install screen", async () => {
    mockRelease(6);
    await renderScreen(<UpdateRow />);
    await screen.findByText("Version 0.0.6 is available");

    await press("Install");

    expect(mockRouter.push).toHaveBeenCalledWith("/update");
  });

  test("offers no check in a build without a release URL", async () => {
    // The mock module from jest.setup.ts, not an import of it, which Babel's
    // interop would copy.
    jest.replaceProperty(
      jest.requireMock("@/lib/config"),
      "latestReleaseUrl",
      undefined,
    );

    await renderScreen(<UpdateRow />);

    expect(
      screen.getByText("Not available in development builds"),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });
});
