import { router } from "expo-router";
import { act, fireEvent, screen } from "expo-router/testing-library";

import type { Family } from "@/features/families/api";
import type * as Camera from "@/testing/camera";
import { scanQrCode } from "@/testing/camera";
import { familyFixture, userFixture } from "@/testing/fixtures";
import { mockApi } from "@/testing/mock-api";
import type * as MockAppShell from "@/testing/mock-app-shell";
import { setSession } from "@/testing/mock-app-shell";
import {
  cacheFamilies,
  pressOnceShown,
  renderApp,
  resetApp,
} from "@/testing/render-app";

jest.mock("@/api/client");
jest.mock("expo-splash-screen", () => ({ preventAutoHideAsync: jest.fn() }));
jest.mock("expo-camera", () =>
  jest.requireActual<typeof Camera>("@/testing/camera").mockExpoCamera(),
);
jest.mock("@/ui/app-providers", () =>
  jest
    .requireActual<typeof MockAppShell>("@/testing/mock-app-shell")
    .mockAppProviders(),
);
jest.mock("@/features/app-update/update-gate", () =>
  jest
    .requireActual<typeof MockAppShell>("@/testing/mock-app-shell")
    .mockUpdateGate(),
);
jest.mock("@/features/session/session-provider", () =>
  jest
    .requireActual<typeof MockAppShell>("@/testing/mock-app-shell")
    .mockSessionProvider(),
);

const nostromo = familyFixture({ id: "f1", name: "Nostromo" });
const sulaco = familyFixture({ id: "f2", name: "Sulaco", role: "member" });

const invite = "/join?token=t0k3n";

// A user in `families`, invited to Sulaco.
let families: Family[];

beforeEach(() => {
  resetApp();
  setSession("signedIn");
  families = [];
  mockApi({
    "GET /me": () => ({ user: userFixture() }),
    "GET /families": () => ({ families }),
    "GET /invites/t0k3n": () => ({
      family: { id: sulaco.id, name: sulaco.name },
    }),
    "POST /invites/t0k3n/accept": () => {
      families = [...families, sulaco];
    },
  });
});

describe("navigation with an invite link", () => {
  test("shows sign-in to a signed-out user", async () => {
    setSession("signedOut");
    const app = await renderApp(invite);

    expect(app.getPathname()).toBe("/sign-in");
  });

  test("lets a user without a family join, and ends on Home alone", async () => {
    const app = await renderApp("/");
    expect(await screen.findByText("Family setup")).toBeOnTheScreen();
    await act(() => {
      router.push(invite);
    });

    await pressOnceShown("Join");

    expect(await screen.findByText("Home of Sulaco")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("ends on Home alone also when the link started the app", async () => {
    const app = await renderApp(invite);

    await pressOnceShown("Join");

    expect(await screen.findByText("Home of Sulaco")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("continues to the Home below for a member of the family", async () => {
    families = [sulaco];
    const app = await renderApp("/");
    await screen.findByText("Home of Sulaco");
    await act(() => {
      router.push(invite);
    });

    await pressOnceShown("Continue");

    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("closes to the screen below", async () => {
    const app = await renderApp("/");
    await screen.findByText("Family setup");
    await act(() => {
      router.push(invite);
    });

    await pressOnceShown("Close");

    expect(app.getPathname()).toBe("/family-setup");
    expect(router.canGoBack()).toBe(false);
  });

  test("closes to family setup when the link started the app", async () => {
    const app = await renderApp(invite);
    expect(app.getPathname()).toBe("/join");

    await pressOnceShown("Close");

    expect(app.getPathname()).toBe("/family-setup");
    expect(router.canGoBack()).toBe(false);
  });

  test("closes to Home when the link started the app", async () => {
    families = [nostromo];
    const app = await renderApp(invite);
    expect(app.getPathname()).toBe("/join");

    await pressOnceShown("Close");

    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("opens the current family on top of Home from a link while the app runs", async () => {
    families = [nostromo];
    const app = await renderApp("/");
    await act(() => {
      router.navigate(invite);
    });

    await pressOnceShown("Open current family");
    expect(app.getPathname()).toBe("/family");

    await act(() => {
      router.back();
    });
    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("opens the current family on top of Home from a link that started the app", async () => {
    families = [nostromo];
    const app = await renderApp(invite);

    await pressOnceShown("Open current family");
    expect(app.getPathname()).toBe("/family");

    await act(() => {
      router.back();
    });
    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("leaves no invite behind when the user leaves their family and joins", async () => {
    families = [nostromo];
    const app = await renderApp("/");
    await act(() => {
      router.push(invite);
    });
    await pressOnceShown("Open current family");

    families = [];
    await act(() => cacheFamilies([]));
    expect(app.getPathname()).toBe("/family-setup");
    expect(router.canGoBack()).toBe(false);

    await act(() => {
      router.push(invite);
    });
    await pressOnceShown("Join");

    expect(await screen.findByText("Home of Sulaco")).toBeOnTheScreen();
    expect(router.canGoBack()).toBe(false);
  });

  describe("pasted into the app", () => {
    const pastedText = "Join us: lifeapp://join?token=t0k3n";

    const pasteAndContinue = async () => {
      const app = await renderApp("/");
      await screen.findByText("Family setup");
      await act(() => {
        router.push("/join-with-invite");
      });
      await fireEvent.changeText(
        screen.getByLabelText("Invite link"),
        pastedText,
      );
      await pressOnceShown("Continue");
      expect(app.getPathnameWithParams()).toBe(invite);
      return app;
    };

    test("ends on Home alone after joining", async () => {
      const app = await pasteAndContinue();

      await pressOnceShown("Join");

      expect(await screen.findByText("Home of Sulaco")).toBeOnTheScreen();
      expect(app.getPathname()).toBe("/");
      expect(router.canGoBack()).toBe(false);
    });

    test("closes to the pasted text", async () => {
      const app = await pasteAndContinue();

      await pressOnceShown("Close");

      expect(app.getPathname()).toBe("/join-with-invite");
      expect(screen.getByLabelText("Invite link")).toHaveDisplayValue(
        pastedText,
      );
    });

    test("isn't offered to a user with a family", async () => {
      families = [nostromo];
      cacheFamilies([nostromo]);
      const app = await renderApp("/join-with-invite");

      expect(app.getPathname()).toBe("/");
    });
  });

  describe("scanned in the app", () => {
    test("closes to family setup, not the camera", async () => {
      const app = await renderApp("/");
      await screen.findByText("Family setup");
      await act(() => {
        router.push("/scan-invite");
      });

      await scanQrCode("lifeapp://join?token=t0k3n");
      expect(app.getPathnameWithParams()).toBe(invite);

      await pressOnceShown("Close");

      expect(app.getPathname()).toBe("/family-setup");
      expect(router.canGoBack()).toBe(false);
    });

    test("isn't offered to a user with a family", async () => {
      families = [nostromo];
      cacheFamilies([nostromo]);
      const app = await renderApp("/scan-invite");

      expect(app.getPathname()).toBe("/");
    });
  });
});
