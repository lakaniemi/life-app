import { act, fireEvent, screen } from "@testing-library/react-native";
import { useCameraPermissions, type CameraViewProps } from "expo-camera";
import { useIsFocused } from "expo-router";
import { AppState, Linking, type AppStateStatus } from "react-native";

import { apiFetch } from "@/api/client";
import { renderWithQueryClient } from "@/api/test-utils";
import { ScanInviteScreen } from "@/features/families/scan-invite-screen";
import { TestPaperProvider } from "@/ui/test-utils";

jest.mock("@/api/client");
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ status: "signedIn", signOut: jest.fn() }),
}));

jest.mock("expo-camera", () => {
  const { View } = jest.requireActual("react-native");
  return {
    CameraView: (props: object) => <View {...props} />,
    useCameraPermissions: jest.fn(),
  };
});

const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  useIsFocused: jest.fn(),
  useRouter: () => mockRouter,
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
      permissions[name] as never,
      requestPermission,
      refreshPermission,
    ]);

let changeAppState: (state: AppStateStatus) => void;

beforeEach(() => {
  jest
    .mocked(apiFetch)
    .mockResolvedValue({ user: { id: "u1", name: "Ellen Ripley" } });
  jest.mocked(useIsFocused).mockReturnValue(true);
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
    changeAppState = listener;
    return { remove: jest.fn() } as never;
  });
});

afterEach(() => {
  jest.mocked(apiFetch).mockReset();
  requestPermission.mockReset();
  refreshPermission.mockReset();
  mockRouter.push.mockReset();
  mockRouter.replace.mockReset();
});

const renderScreen = () =>
  renderWithQueryClient(
    <TestPaperProvider>
      <ScanInviteScreen />
    </TestPaperProvider>,
  );

const camera = () => screen.getByLabelText("Camera");
const queryCamera = () => screen.queryByLabelText("Camera");
const cameraProps = () => camera().props as CameraViewProps;

const scan = (data: string) =>
  act(async () => cameraProps().onBarcodeScanned?.({ data } as never));

const invite = "lifeapp://join?token=t0k3n";
const notAnInvite = "This QR code isn't an invite.";

describe("ScanInviteScreen", () => {
  describe("asking for the camera", () => {
    test("asks when opened for the first time", async () => {
      mockPermission("neverAsked");

      await renderScreen();

      expect(requestPermission).toHaveBeenCalledTimes(1);
      expect(queryCamera()).toBeNull();
    });

    test.each(["loading", "granted", "refused", "refusedForGood"] as const)(
      "doesn't ask by itself when the permission is %s",
      async (name) => {
        mockPermission(name);

        await renderScreen();

        expect(requestPermission).not.toHaveBeenCalled();
      },
    );

    test("explains a refusal, and can ask again", async () => {
      mockPermission("refused");
      await renderScreen();
      expect(screen.getByText("Allow the camera")).toBeOnTheScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "Allow camera" }),
      );

      expect(requestPermission).toHaveBeenCalledTimes(1);
    });

    test("opens the system settings once Android no longer asks", async () => {
      const openSettings = jest
        .spyOn(Linking, "openSettings")
        .mockResolvedValue();
      mockPermission("refusedForGood");
      await renderScreen();
      expect(screen.queryByRole("button", { name: "Allow camera" })).toBeNull();

      await fireEvent.press(
        screen.getByRole("button", { name: "Open settings" }),
      );

      expect(openSettings).toHaveBeenCalledTimes(1);
    });

    test("checks the permission again when the app returns to the foreground", async () => {
      mockPermission("refusedForGood");
      await renderScreen();

      await act(async () => changeAppState("background"));
      expect(refreshPermission).not.toHaveBeenCalled();

      await act(async () => changeAppState("active"));
      expect(refreshPermission).toHaveBeenCalledTimes(1);
    });
  });

  describe("scanning", () => {
    beforeEach(() => mockPermission("granted"));

    test("opens an invite once, in place of the camera", async () => {
      await renderScreen();

      await scan(invite);
      await scan(invite);

      expect(mockRouter.replace).toHaveBeenCalledTimes(1);
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: "/join",
        params: { token: "t0k3n" },
      });
    });

    test("says when a code isn't an invite, and goes on scanning", async () => {
      await renderScreen();
      expect(screen.queryByText(notAnInvite)).toBeNull();

      await scan("https://example.com");

      expect(screen.getByText(notAnInvite)).toBeOnTheScreen();
      expect(mockRouter.replace).not.toHaveBeenCalled();

      await scan(invite);

      expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    });

    test("turns the camera off while another screen is on top", async () => {
      jest.mocked(useIsFocused).mockReturnValue(false);

      await renderScreen();

      expect(queryCamera()).toBeNull();
    });

    test("says when the camera can't start", async () => {
      await renderScreen();

      await act(async () =>
        cameraProps().onMountError?.({ message: "no camera" }),
      );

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
      await renderScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "Paste a link instead" }),
      );

      expect(mockRouter.push).toHaveBeenCalledWith("/join-with-invite");
    },
  );
});
