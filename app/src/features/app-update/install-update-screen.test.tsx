import { screen } from "@testing-library/react-native";
import { Linking } from "react-native";

import { latestApkUrl } from "@/lib/config";
import {
  useApkInstall,
  type ApkInstallState,
} from "@/features/app-update/install-apk";
import { InstallUpdateScreen } from "@/features/app-update/install-update-screen";
import type * as MockRelease from "@/testing/mock-release";
import { mockRelease } from "@/testing/mock-release";
import { press, renderScreen } from "@/testing/render-screen";

jest.mock("expo-application", () =>
  jest
    .requireActual<typeof MockRelease>("@/testing/mock-release")
    .mockExpoApplication(),
);

// The hook has its own tests. Here it sets the state the screen shows.
jest.mock("@/features/app-update/install-apk", () => ({
  ...jest.requireActual<typeof import("@/features/app-update/install-apk")>(
    "@/features/app-update/install-apk",
  ),
  useApkInstall: jest.fn(),
}));

const install = jest.fn();

const withState = (state: ApkInstallState) =>
  jest.mocked(useApkInstall).mockReturnValue({ state, install });

beforeEach(() => {
  mockRelease(6);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("InstallUpdateScreen", () => {
  test("starts the download when it opens", async () => {
    withState({ status: "downloading", progress: undefined });

    await renderScreen(<InstallUpdateScreen />);

    expect(install).toHaveBeenCalledTimes(1);
  });

  test("shows the versions", async () => {
    withState({ status: "downloading", progress: undefined });

    await renderScreen(<InstallUpdateScreen />);

    expect(await screen.findByText(/0\.0\.5.+0\.0\.6/)).toBeOnTheScreen();
  });

  test("shows the progress as a percentage", async () => {
    withState({ status: "downloading", progress: 0.424 });

    await renderScreen(<InstallUpdateScreen />);

    expect(screen.getByText("Downloading the update… 42%")).toBeOnTheScreen();
  });

  test("shows progress without a percentage when the size is unknown", async () => {
    withState({ status: "downloading", progress: undefined });

    await renderScreen(<InstallUpdateScreen />);

    expect(screen.getByText("Downloading the update…")).toBeOnTheScreen();
  });

  test("offers Install again once the installer is closed", async () => {
    withState({ status: "idle" });
    await renderScreen(<InstallUpdateScreen />);
    install.mockClear();

    await press("Install");

    expect(install).toHaveBeenCalledTimes(1);
  });

  describe("when the update is required", () => {
    test("explains that the app is too old", async () => {
      withState({ status: "idle" });

      await renderScreen(<InstallUpdateScreen required />);

      expect(screen.getByText("Update required")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "This version of Life App is too old. Install the latest version to continue.",
        ),
      ).toBeOnTheScreen();
    });

    test("waits for Install instead of downloading at once", async () => {
      withState({ status: "idle" });
      await renderScreen(<InstallUpdateScreen required />);
      expect(install).not.toHaveBeenCalled();

      await press("Install");

      expect(install).toHaveBeenCalledTimes(1);
    });

    test("shows the progress", async () => {
      withState({ status: "downloading", progress: 0.5 });

      await renderScreen(<InstallUpdateScreen required />);

      expect(screen.getByText("Downloading the update… 50%")).toBeOnTheScreen();
    });

    test("falls back to the APK on GitHub when the download fails", async () => {
      const openURL = jest
        .spyOn(Linking, "openURL")
        .mockResolvedValue(undefined);
      withState({ status: "failed" });
      await renderScreen(<InstallUpdateScreen required />);

      await press("Download from GitHub");

      expect(openURL).toHaveBeenCalledWith(latestApkUrl);
    });
  });

  describe("when the download fails", () => {
    beforeEach(() => withState({ status: "failed" }));

    test("says so and retries", async () => {
      await renderScreen(<InstallUpdateScreen />);
      install.mockClear();

      expect(
        screen.getByText("Couldn't download the update."),
      ).toBeOnTheScreen();
      await press("Retry");

      expect(install).toHaveBeenCalledTimes(1);
    });

    test("falls back to the APK on GitHub", async () => {
      const openURL = jest
        .spyOn(Linking, "openURL")
        .mockResolvedValue(undefined);
      await renderScreen(<InstallUpdateScreen />);

      await press("Download from GitHub");

      expect(openURL).toHaveBeenCalledWith(latestApkUrl);
    });
  });
});
