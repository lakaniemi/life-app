import { focusManager } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import { appUpdateKeys } from "@/features/app-update/latest-release";
import { UpdateBanner } from "@/features/app-update/update-banner";
import type * as MockRelease from "@/testing/mock-release";
import {
  mockNoRelease,
  mockRelease,
  mockReleaseCheck,
  mockReleaseCheckFailure,
} from "@/testing/mock-release";
import { press, renderScreen } from "@/testing/render-screen";

jest.mock("expo-application", () =>
  jest
    .requireActual<typeof MockRelease>("@/testing/mock-release")
    .mockExpoApplication(),
);

afterEach(() => {
  jest.restoreAllMocks();
});

const banner = () => screen.queryByText(/A new version is available/);
const findBanner = () => screen.findByText(/A new version is available/);

// The banner shows nothing during the check either, so "shows nothing" is
// asserted only once the check has an answer.
const renderBannerAndCheck = async () => {
  const { queryClient } = await renderScreen(<UpdateBanner />);
  await waitFor(() => {
    expect(
      queryClient.getQueryState(appUpdateKeys.latestRelease())?.status,
    ).toBe("success");
  });
};

describe("UpdateBanner", () => {
  test("offers a newer release, with the versions on a row of their own", async () => {
    mockRelease(6);

    await renderScreen(<UpdateBanner />);

    expect(await findBanner()).toHaveTextContent(
      "A new version is available. Update now?\n" +
        "Current: 0.0.5 · New: 0.0.6",
    );
    expect(screen.getByText("Current: 0.0.5 · New: 0.0.6")).toBeOnTheScreen();
  });

  test.each([
    ["the same", 5],
    ["an older", 4],
  ])("shows nothing for %s release", async (_, versionCode) => {
    mockRelease(versionCode);

    await renderBannerAndCheck();

    expect(banner()).not.toBeOnTheScreen();
  });

  test("shows nothing without a release", async () => {
    mockNoRelease();

    await renderBannerAndCheck();

    expect(banner()).not.toBeOnTheScreen();
  });

  test("shows nothing for a bad file", async () => {
    mockReleaseCheck("not json");

    await renderBannerAndCheck();

    expect(banner()).not.toBeOnTheScreen();
  });

  test("shows nothing when the request fails", async () => {
    mockReleaseCheckFailure();

    await renderBannerAndCheck();

    expect(banner()).not.toBeOnTheScreen();
  });

  test("doesn't check in a build without a release URL", async () => {
    // The mock module from jest.setup.ts, not an import of it, which Babel's
    // interop would copy.
    jest.replaceProperty(
      jest.requireMock("@/lib/config"),
      "latestReleaseUrl",
      undefined,
    );
    const fetchMock = mockRelease(6);

    await renderScreen(<UpdateBanner />);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(banner()).not.toBeOnTheScreen();
  });

  test("Later hides the banner", async () => {
    mockRelease(6);
    await renderScreen(<UpdateBanner />);
    await findBanner();

    await press("Later");

    expect(banner()).not.toBeOnTheScreen();
  });

  test("Install opens the install screen", async () => {
    const push = jest.spyOn(router, "push").mockImplementation(() => {});
    mockRelease(6);
    await renderScreen(<UpdateBanner />);
    await findBanner();

    await press("Install");

    expect(push).toHaveBeenCalledWith("/update");
  });

  describe("the throttle", () => {
    const returnToForeground = () =>
      act(() => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
      });

    test("checks again on returning to the foreground only after an hour", async () => {
      const fetchMock = mockRelease(6);
      await renderScreen(<UpdateBanner />);
      await findBanner();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const now = Date.now();
      jest.spyOn(Date, "now").mockReturnValue(now + 59 * 60 * 1000);
      await returnToForeground();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      jest.spyOn(Date, "now").mockReturnValue(now + 61 * 60 * 1000);
      await returnToForeground();
      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(2);
      });
    });
  });
});
