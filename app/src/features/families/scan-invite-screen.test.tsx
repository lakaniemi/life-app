import { act, fireEvent, screen } from "@testing-library/react-native";
import { useCameraPermissions, type PermissionResponse } from "expo-camera";
import { useIsFocused } from "expo-router";
import { AppState, Linking, type AppStateStatus } from "react-native";

import { ScanInviteScreen } from "@/features/families/scan-invite-screen";
import type * as Camera from "@/testing/camera";
import { scanQrCode } from "@/testing/camera";
import { userFixture } from "@/testing/fixtures";
import { mockApi } from "@/testing/mock-api";
import type * as MockRouter from "@/testing/mock-router";
import { mockRouter } from "@/testing/mock-router";
import { press, renderScreen } from "@/testing/render-screen";

jest.mock("@/api/client");
jest.mock("expo-router", () => ({
  ...jest
    .requireActual<typeof MockRouter>("@/testing/mock-router")
    .mockExpoRouter(),
  useIsFocused: jest.fn(),
}));
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ status: "signedIn", signOut: jest.fn() }),
}));

jest.mock("expo-camera", () => ({
  ...jest.requireActual<typeof Camera>("@/testing/camera").mockExpoCamera(),
  useCameraPermissions: jest.fn(),
}));

const requestPermission = jest.fn();
const refreshPermission = jest.fn();

const permissions = {
  loading: null,
  neverAsked: { status: "undetermined", granted: false, canAskAgain: true },
  granted: { status: "granted", granted: true, canAskAgain: true },
  refused: { status: "denied", granted: false, canAskAgain: true },
  refusedForGood: { status: "denied", granted: false, canAskAgain: false },
};

const mockPermission = (name: keyof typeof permissions) =>
  jest
    .mocked(useCameraPermissions)
    .mockReturnValue([
      permissions[name] as PermissionResponse | null,
      requestPermission,
      refreshPermission,
    ]);

let changeAppState: (state: AppStateStatus) => void;

beforeEach(() => {
  mockApi({ "GET /me": () => ({ user: userFixture() }) });
  jest.mocked(useIsFocused).mockReturnValue(true);
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
    changeAppState = listener;
    return { remove: jest.fn() };
  });
});

const renderScanInvite = () => renderScreen(<ScanInviteScreen />);

const camera = () => screen.getByLabelText("Camera");
const queryCamera = () => screen.queryByLabelText("Camera");

const invite = "lifeapp://join?token=t0k3n";
const notAnInvite = "This QR code isn't an invite.";

describe("ScanInviteScreen", () => {
  describe("asking for the camera", () => {
    test("asks when opened for the first time", async () => {
      mockPermission("neverAsked");

      await renderScanInvite();

      expect(requestPermission).toHaveBeenCalledTimes(1);
      expect(queryCamera()).toBeNull();
    });

    test.each(["loading", "granted", "refused", "refusedForGood"] as const)(
      "doesn't ask by itself when the permission is %s",
      async (name) => {
        mockPermission(name);

        await renderScanInvite();

        expect(requestPermission).not.toHaveBeenCalled();
      },
    );

    test("explains a refusal, and can ask again", async () => {
      mockPermission("refused");
      await renderScanInvite();
      expect(screen.getByText("Allow the camera")).toBeOnTheScreen();

      await press("Allow camera");

      expect(requestPermission).toHaveBeenCalledTimes(1);
    });

    test("opens the system settings once Android no longer asks", async () => {
      const openSettings = jest
        .spyOn(Linking, "openSettings")
        .mockResolvedValue();
      mockPermission("refusedForGood");
      await renderScanInvite();
      expect(screen.queryByRole("button", { name: "Allow camera" })).toBeNull();

      await press("Open settings");

      expect(openSettings).toHaveBeenCalledTimes(1);
    });

    test("checks the permission again when the app returns to the foreground", async () => {
      mockPermission("refusedForGood");
      await renderScanInvite();

      await act(() => {
        changeAppState("background");
      });
      expect(refreshPermission).not.toHaveBeenCalled();

      await act(() => {
        changeAppState("active");
      });
      expect(refreshPermission).toHaveBeenCalledTimes(1);
    });
  });

  describe("scanning", () => {
    beforeEach(() => mockPermission("granted"));

    test("opens an invite once, in place of the camera", async () => {
      await renderScanInvite();

      await scanQrCode(invite);
      await scanQrCode(invite);

      expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    });

    test("says when a code isn't an invite, and goes on scanning", async () => {
      await renderScanInvite();
      expect(screen.queryByText(notAnInvite)).toBeNull();

      await scanQrCode("https://example.com");

      expect(screen.getByText(notAnInvite)).toBeOnTheScreen();
      expect(mockRouter.replace).not.toHaveBeenCalled();

      await scanQrCode(invite);

      expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    });

    test("turns the camera off while another screen is on top", async () => {
      jest.mocked(useIsFocused).mockReturnValue(false);

      await renderScanInvite();

      expect(queryCamera()).toBeNull();
    });

    test("says when the camera can't start", async () => {
      await renderScanInvite();

      await fireEvent(camera(), "mountError", { message: "no camera" });

      expect(screen.getByText("Couldn't start the camera")).toBeOnTheScreen();
      expect(queryCamera()).toBeNull();
    });
  });

  test.each([
    "loading",
    "neverAsked",
    "granted",
    "refused",
    "refusedForGood",
  ] as const)(
    "offers pasting a link when the permission is %s",
    async (name) => {
      mockPermission(name);
      await renderScanInvite();

      await press("Paste a link instead");

      expect(mockRouter.push).toHaveBeenCalledWith("/join-with-invite");
    },
  );
});
