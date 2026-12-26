import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { Linking, Text } from "react-native";
import { router, type Href } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import type { ReactNode } from "react";

import { apiFetch } from "@/api/client";
import { createTestQueryClient } from "@/api/test-utils";
import RootLayout from "@/app/_layout";
import CreateFamilyRoute from "@/app/create-family";
import JoinRoute from "@/app/join";
import JoinWithInviteRoute from "@/app/join-with-invite";
import ScanInviteRoute from "@/app/scan-invite";
import { useActiveFamily } from "@/features/families/active-family";
import { familyKeys } from "@/features/families/api";
import { SnackbarProvider } from "@/ui/snackbar";
import { TestPaperProvider } from "@/ui/test-utils";

jest.mock("@/api/client");
jest.mock("expo-splash-screen", () => ({ preventAutoHideAsync: jest.fn() }));
jest.mock("expo-camera", () => {
  const { View } = jest.requireActual("react-native");
  return {
    CameraView: (props: object) => <View {...props} />,
    useCameraPermissions: () => [{ granted: true }, jest.fn(), jest.fn()],
  };
});

const passThrough = ({ children }: { children: ReactNode }) => children;
let mockQueryClient: QueryClient;
const mockProviders = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={mockQueryClient}>
    <TestPaperProvider>
      <SnackbarProvider>{children}</SnackbarProvider>
    </TestPaperProvider>
  </QueryClientProvider>
);
jest.mock("@/ui/app-providers", () => ({
  AppProviders: (props: { children: ReactNode }) => mockProviders(props),
}));
jest.mock("@/features/app-update/update-gate", () => ({
  UpdateGate: passThrough,
}));

// A status the test can switch, which re-renders the layout like the real
// provider does.
jest.mock("@/features/session/session-provider", () => {
  const { useSyncExternalStore } = jest.requireActual("react");
  let status = "signedOut";
  const listeners = new Set<() => void>();
  return {
    SessionProvider: ({ children }: { children: ReactNode }) => children,
    useSession: () => ({
      status: useSyncExternalStore(
        (listener: () => void) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        () => status,
      ),
    }),
    mockSetStatus: (next: string) => {
      status = next;
      listeners.forEach((listener) => listener());
    },
  };
});

const { mockSetStatus } = jest.requireMock<{
  mockSetStatus: (status: "signedIn" | "signedOut") => void;
}>("@/features/session/session-provider");

const urlListeners = new Set<(event: { url: string }) => void>();

// The router's testing library disconnects it from links, so this also
// navigates, as the router does with a link in the app.
const openLink = (path: Href) =>
  act(async () => {
    urlListeners.forEach((listener) => listener({ url: `lifeapp:/${path}` }));
    router.navigate(path);
  });

const mockLaunchLink = (url: string | null) =>
  jest.spyOn(Linking, "getInitialURL").mockResolvedValue(url);

const nostromo = { id: "f1", name: "Nostromo", role: "admin" };
const sulaco = { id: "f2", name: "Sulaco", role: "member" };

beforeEach(() => {
  mockLaunchLink(null);
  jest.spyOn(Linking, "addEventListener").mockImplementation((_, listener) => {
    urlListeners.add(listener);
    return { remove: () => urlListeners.delete(listener) } as never;
  });
  mockQueryClient = createTestQueryClient();
  jest.mocked(apiFetch).mockResolvedValue({ families: [nostromo] });
});

afterEach(() => {
  jest.mocked(apiFetch).mockReset();
});

const me = { user: { id: "u1", name: "Ellen Ripley" } };

const cacheFamilies = (families: (typeof nostromo)[]) =>
  mockQueryClient.setQueryData(familyKeys.list(), { families });

// Throws if it's ever rendered without a family.
const HomeProbe = () => <Text>Home of {useActiveFamily().name}</Text>;

const renderApp = (initialUrl: string) =>
  renderRouter(
    {
      _layout: RootLayout,
      index: HomeProbe,
      "family-setup": () => <Text>Family setup</Text>,
      "create-family": CreateFamilyRoute,
      join: JoinRoute,
      "join-with-invite": JoinWithInviteRoute,
      "scan-invite": ScanInviteRoute,
      update: () => <Text>Update</Text>,
      account: () => <Text>Account panel</Text>,
      family: () => <Text>Family</Text>,
      invite: () => <Text>Invite</Text>,
      "sign-in": () => <Text>Sign-in screen</Text>,
    },
    { initialUrl },
  );

// When a guard removes Home from under the open account panel, the panel is
// first in the stack for one render. Expo Router warns about that in
// development, once.
const expectModalWarning = () =>
  jest.spyOn(console, "warn").mockImplementation(() => {});

describe("RootLayout's sign-in guard", () => {
  test("shows sign-in to a signed-out user who opens the app", async () => {
    mockSetStatus("signedOut");
    const app = await renderApp("/");

    expect(app.getPathname()).toBe("/sign-in");
    expect(screen.getByText("Sign-in screen")).toBeOnTheScreen();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  test("keeps a signed-out user out of every other screen", async () => {
    mockSetStatus("signedOut");
    const app = await renderApp("/update");

    expect(app.getPathname()).toBe("/sign-in");
  });

  test("shows Home to a signed-in user who lands on sign-in", async () => {
    mockSetStatus("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/sign-in");

    expect(app.getPathname()).toBe("/");
    expect(screen.getByText("Home of Nostromo")).toBeOnTheScreen();
  });

  test("moves to sign-in when the session ends", async () => {
    mockSetStatus("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");

    await act(async () => mockSetStatus("signedOut"));

    expect(app.getPathname()).toBe("/sign-in");
    expect(screen.getByText("Sign-in screen")).toBeOnTheScreen();
  });

  test("removes the open account panel when the session ends", async () => {
    expectModalWarning();
    mockSetStatus("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");
    await act(async () => router.navigate("/account"));
    expect(app.getPathname()).toBe("/account");

    await act(async () => mockSetStatus("signedOut"));

    expect(app.getPathname()).toBe("/sign-in");
    expect(screen.queryByText("Account panel")).toBeNull();
    expect(router.canGoBack()).toBe(false);
  });
});

describe("RootLayout's family guard", () => {
  test("opens Home with the first family in the cache", async () => {
    mockSetStatus("signedIn");
    cacheFamilies([nostromo, sulaco]);
    const app = await renderApp("/");

    expect(app.getPathname()).toBe("/");
    expect(screen.getByText("Home of Nostromo")).toBeOnTheScreen();
  });

  test("shows setup after sign-in until the families are known, and then Home", async () => {
    let answer: (response: unknown) => void = () => undefined;
    jest
      .mocked(apiFetch)
      .mockReturnValue(new Promise((resolve) => (answer = resolve)));
    mockSetStatus("signedOut");
    const app = await renderApp("/");

    await act(async () => mockSetStatus("signedIn"));
    expect(app.getPathname()).toBe("/family-setup");

    await act(async () => answer({ families: [nostromo] }));

    expect(await screen.findByText("Home of Nostromo")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("keeps a user without a family in setup", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ families: [] });
    mockSetStatus("signedIn");
    const app = await renderApp("/");

    expect(await screen.findByText("Family setup")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/family-setup");
  });

  test("doesn't let a user without a family invite anyone", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ families: [] });
    mockSetStatus("signedIn");
    const app = await renderApp("/invite");

    expect(app.getPathname()).toBe("/family-setup");
  });

  test("lets a user without a family install an update, and return", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ families: [] });
    mockSetStatus("signedIn");
    const app = await renderApp("/");

    await act(async () => router.push("/update"));
    expect(app.getPathname()).toBe("/update");

    await act(async () => router.back());
    expect(app.getPathname()).toBe("/family-setup");
  });

  test("closes the family's screens when the family is gone", async () => {
    mockSetStatus("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");

    await act(async () => cacheFamilies([]));

    expect(await screen.findByText("Family setup")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/family-setup");
    expect(router.canGoBack()).toBe(false);
  });

  test("closes the open account panel too when the family is gone", async () => {
    expectModalWarning();
    mockSetStatus("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");
    await act(async () => router.navigate("/account"));
    expect(app.getPathname()).toBe("/account");

    await act(async () => cacheFamilies([]));

    expect(await screen.findByText("Family setup")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/family-setup");
    expect(router.canGoBack()).toBe(false);
  });

  test("ends on Home alone after creating a family", async () => {
    jest.mocked(apiFetch).mockImplementation(async (path, _, options) => {
      if (path === "/me") {
        return me as never;
      }
      return (
        options?.method === "POST" ? { family: nostromo } : { families: [] }
      ) as never;
    });
    mockSetStatus("signedIn");
    const app = await renderApp("/");
    await screen.findByText("Family setup");
    await act(async () => router.push("/create-family"));

    await fireEvent.press(
      await screen.findByRole("button", { name: "Create family" }),
    );

    expect(await screen.findByText("Home of Nostromo")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("opens Home from the create page when an earlier attempt did create the family", async () => {
    jest.mocked(apiFetch).mockImplementation(
      async (path) => (path === "/me" ? me : { families: [] }) as never,
    );
    mockSetStatus("signedIn");
    const app = await renderApp("/");
    await screen.findByText("Family setup");
    jest.mocked(apiFetch).mockImplementation(
      async (path) =>
        (path === "/me" ? me : { families: [nostromo] }) as never,
    );

    await act(async () => router.push("/create-family"));

    expect(await screen.findByText("Home of Nostromo")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("doesn't let a user with a family create another", async () => {
    mockSetStatus("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/create-family");

    expect(app.getPathname()).toBe("/");
  });

  describe("with an invite link", () => {
    // Answers for a user in these families, invited to Sulaco.
    const mockApi = (families: (typeof nostromo)[]) =>
      jest.mocked(apiFetch).mockImplementation(async (path, _, options) => {
        if (options?.method === "POST") {
          return undefined as never;
        }
        if (path === "/me") {
          return me as never;
        }
        return (
          path === "/families"
            ? { families }
            : { family: { id: sulaco.id, name: sulaco.name } }
        ) as never;
      });

    const press = async (name: string) =>
      fireEvent.press(await screen.findByRole("button", { name }));

    beforeEach(() => mockSetStatus("signedIn"));

    test("shows sign-in to a signed-out user", async () => {
      mockSetStatus("signedOut");
      const app = await renderApp("/join?token=t0k3n");

      expect(app.getPathname()).toBe("/sign-in");
    });

    test("lets a user without a family join, and ends on Home alone", async () => {
      mockApi([]);
      const app = await renderApp("/");
      expect(await screen.findByText("Family setup")).toBeOnTheScreen();
      await act(async () => router.push("/join?token=t0k3n"));

      await press("Join");

      expect(await screen.findByText("Home of Sulaco")).toBeOnTheScreen();
      expect(app.getPathname()).toBe("/");
      expect(router.canGoBack()).toBe(false);
    });

    test("ends on Home alone also when the link started the app", async () => {
      mockApi([]);
      const app = await renderApp("/join?token=t0k3n");

      await press("Join");

      expect(await screen.findByText("Home of Sulaco")).toBeOnTheScreen();
      expect(app.getPathname()).toBe("/");
      expect(router.canGoBack()).toBe(false);
    });

    test("continues to the Home below for a member of the family", async () => {
      mockApi([sulaco]);
      const app = await renderApp("/");
      await screen.findByText("Home of Sulaco");
      await act(async () => router.push("/join?token=t0k3n"));

      await press("Continue");

      expect(app.getPathname()).toBe("/");
      expect(router.canGoBack()).toBe(false);
    });

    test("closes to the screen below", async () => {
      mockApi([]);
      const app = await renderApp("/");
      await screen.findByText("Family setup");
      await act(async () => router.push("/join?token=t0k3n"));

      await press("Close");

      expect(app.getPathname()).toBe("/family-setup");
      expect(router.canGoBack()).toBe(false);
    });

    test.each([
      { where: "family setup", families: [], pathname: "/family-setup" },
      { where: "Home", families: [nostromo], pathname: "/" },
    ])(
      "closes to $where when the link started the app",
      async ({ families, pathname }) => {
        mockApi(families);
        const app = await renderApp("/join?token=t0k3n");
        expect(app.getPathname()).toBe("/join");

        await press("Close");

        expect(app.getPathname()).toBe(pathname);
        expect(router.canGoBack()).toBe(false);
      },
    );

    test.each([
      { when: "while the app runs", initialUrl: "/" },
      { when: "that started the app", initialUrl: "/join?token=t0k3n" },
    ])(
      "opens the current family on top of Home from a link $when",
      async ({ initialUrl }) => {
        mockApi([nostromo]);
        const app = await renderApp(initialUrl);
        await act(async () => router.navigate("/join?token=t0k3n"));

        await press("Open current family");
        expect(app.getPathname()).toBe("/family");

        await act(async () => router.back());
        expect(app.getPathname()).toBe("/");
        expect(router.canGoBack()).toBe(false);
      },
    );

    test("leaves no invite behind when the user leaves their family and joins", async () => {
      mockApi([nostromo]);
      const app = await renderApp("/");
      await act(async () => router.push("/join?token=t0k3n"));
      await press("Open current family");

      mockApi([]);
      await act(async () => cacheFamilies([]));
      expect(app.getPathname()).toBe("/family-setup");
      expect(router.canGoBack()).toBe(false);

      await act(async () => router.push("/join?token=t0k3n"));
      await press("Join");

      expect(await screen.findByText("Home of Sulaco")).toBeOnTheScreen();
      expect(router.canGoBack()).toBe(false);
    });

    describe("pasted into the app", () => {
      const pastedText = "Join us: lifeapp://join?token=t0k3n";

      const pasteAndContinue = async () => {
        mockApi([]);
        const app = await renderApp("/");
        await screen.findByText("Family setup");
        await act(async () => router.push("/join-with-invite"));
        await fireEvent.changeText(
          screen.getByLabelText("Invite link"),
          pastedText,
        );
        await press("Continue");
        expect(app.getPathnameWithParams()).toBe("/join?token=t0k3n");
        return app;
      };

      test("ends on Home alone after joining", async () => {
        const app = await pasteAndContinue();

        await press("Join");

        expect(await screen.findByText("Home of Sulaco")).toBeOnTheScreen();
        expect(app.getPathname()).toBe("/");
        expect(router.canGoBack()).toBe(false);
      });

      test("closes to the pasted text", async () => {
        const app = await pasteAndContinue();

        await press("Close");

        expect(app.getPathname()).toBe("/join-with-invite");
        expect(screen.getByLabelText("Invite link")).toHaveDisplayValue(
          pastedText,
        );
      });

      test("isn't offered to a user with a family", async () => {
        mockApi([nostromo]);
        cacheFamilies([nostromo]);
        const app = await renderApp("/join-with-invite");

        expect(app.getPathname()).toBe("/");
      });
    });

    describe("scanned in the app", () => {
      test("closes to family setup, not the camera", async () => {
        mockApi([]);
        const app = await renderApp("/");
        await screen.findByText("Family setup");
        await act(async () => router.push("/scan-invite"));

        await act(async () =>
          screen
            .getByLabelText("Camera")
            .props.onBarcodeScanned({ data: "lifeapp://join?token=t0k3n" }),
        );
        expect(app.getPathnameWithParams()).toBe("/join?token=t0k3n");

        await press("Close");

        expect(app.getPathname()).toBe("/family-setup");
        expect(router.canGoBack()).toBe(false);
      });

      test("isn't offered to a user with a family", async () => {
        mockApi([nostromo]);
        cacheFamilies([nostromo]);
        const app = await renderApp("/scan-invite");

        expect(app.getPathname()).toBe("/");
      });
    });
  });

  describe("with an invite link opened while signed out", () => {
    const invite = "/join?token=t0k3n";

    const launchWithLink = async () => {
      mockLaunchLink(`lifeapp:/${invite}`);
      return renderApp(invite);
    };

    const openLinkWhileRunning = async () => {
      const app = await renderApp("/");
      await openLink(invite);
      return app;
    };

    const mockFamilies = (families: (typeof nostromo)[]) =>
      jest.mocked(apiFetch).mockImplementation(
        async (path) =>
          (path === "/families"
            ? { families }
            : { family: { id: sulaco.id, name: sulaco.name } }) as never,
      );

    const signIn = () => act(async () => mockSetStatus("signedIn"));

    beforeEach(() => mockSetStatus("signedOut"));

    describe.each([
      { when: "that started the app", open: launchWithLink },
      { when: "while the app runs", open: openLinkWhileRunning },
    ])("$when", ({ open }) => {
      test.each([
        {
          where: "family setup",
          families: [],
          button: "Join",
          below: "/family-setup",
        },
        {
          where: "Home",
          families: [nostromo],
          button: "Open current family",
          below: "/",
        },
      ])(
        "opens it after sign-in, and closes to $where",
        async ({ families, button, below }) => {
          mockFamilies(families);
          const app = await open();
          expect(app.getPathname()).toBe("/sign-in");

          await signIn();

          expect(
            await screen.findByRole("button", { name: button }),
          ).toBeOnTheScreen();
          expect(app.getPathnameWithParams()).toBe(invite);

          await fireEvent.press(screen.getByRole("button", { name: "Close" }));
          expect(app.getPathname()).toBe(below);
          expect(router.canGoBack()).toBe(false);
        },
      );

      test("doesn't open it again after the next sign-in", async () => {
        mockFamilies([nostromo]);
        const app = await open();
        await signIn();
        expect(app.getPathname()).toBe("/join");

        await act(async () => mockSetStatus("signedOut"));
        await signIn();

        expect(await screen.findByText("Home of Nostromo")).toBeOnTheScreen();
        expect(app.getPathname()).toBe("/");
      });
    });

    test("opens only the latest of several links", async () => {
      mockFamilies([]);
      const app = await renderApp("/");
      await openLink("/join?token=first");
      await openLink("/join?token=second");

      await signIn();

      expect(app.getPathnameWithParams()).toBe("/join?token=second");
      await act(async () => router.back());
      expect(app.getPathname()).toBe("/family-setup");
    });

    test("ignores links to other screens", async () => {
      mockFamilies([]);
      const app = await renderApp("/");
      await openLink("/update");

      await signIn();

      expect(app.getPathname()).toBe("/family-setup");
    });

    test("doesn't open a link again that was opened while signed in", async () => {
      mockFamilies([nostromo]);
      mockSetStatus("signedIn");
      const app = await renderApp("/");
      await openLink(invite);
      expect(app.getPathname()).toBe("/join");

      await act(async () => mockSetStatus("signedOut"));
      await signIn();

      expect(await screen.findByText("Home of Nostromo")).toBeOnTheScreen();
      expect(app.getPathname()).toBe("/");
    });
  });

  test("never shows the previous user's family to the next one", async () => {
    mockSetStatus("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");

    await act(async () => mockSetStatus("signedOut"));
    mockQueryClient.clear();
    jest.mocked(apiFetch).mockReturnValue(new Promise(() => {}));
    await act(async () => mockSetStatus("signedIn"));

    expect(app.getPathname()).toBe("/family-setup");
    expect(screen.queryByText("Home of Nostromo")).toBeNull();
  });
});
