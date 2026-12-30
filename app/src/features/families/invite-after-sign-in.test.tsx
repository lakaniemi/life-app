import { router } from "expo-router";
import { act, screen } from "expo-router/testing-library";

import type { Family } from "@/features/families/api";
import { familyFixture } from "@/testing/fixtures";
import { mockApi } from "@/testing/mock-api";
import type * as MockAppShell from "@/testing/mock-app-shell";
import { setSession } from "@/testing/mock-app-shell";
import {
  mockLaunchLink,
  openLink,
  pressOnceShown,
  renderApp,
  resetApp,
} from "@/testing/render-app";

jest.mock("@/api/client");
jest.mock("expo-splash-screen", () => ({ preventAutoHideAsync: jest.fn() }));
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
const sulaco = { id: "f2", name: "Sulaco" };

const invite = "/join?token=t0k3n";

// A user in `families`, invited to Sulaco. The app starts signed out.
let families: Family[];

beforeEach(() => {
  resetApp();
  families = [];
  mockApi({
    "GET /families": () => ({ families }),
    "GET /invites/t0k3n": () => ({ family: sulaco }),
    "GET /invites/second": () => ({ family: sulaco }),
  });
});

const launchWithLink = () => {
  mockLaunchLink(`lifeapp:/${invite}`);
  return renderApp(invite);
};

const openLinkWhileRunning = async () => {
  const app = await renderApp("/");
  await openLink(invite);
  return app;
};

const signIn = () =>
  act(() => {
    setSession("signedIn");
  });
const signOut = () =>
  act(() => {
    setSession("signedOut");
  });

describe("useOpenInviteAfterSignIn", () => {
  describe("with a link that started the app", () => {
    test("opens it after sign-in, and closes to family setup", async () => {
      const app = await launchWithLink();
      expect(app.getPathname()).toBe("/sign-in");

      await signIn();

      expect(
        await screen.findByRole("button", { name: "Join" }),
      ).toBeOnTheScreen();
      expect(app.getPathnameWithParams()).toBe(invite);

      await pressOnceShown("Close");
      expect(app.getPathname()).toBe("/family-setup");
      expect(router.canGoBack()).toBe(false);
    });

    test("opens it after sign-in, and closes to Home", async () => {
      families = [nostromo];
      const app = await launchWithLink();
      expect(app.getPathname()).toBe("/sign-in");

      await signIn();

      expect(
        await screen.findByRole("button", { name: "Open current family" }),
      ).toBeOnTheScreen();
      expect(app.getPathnameWithParams()).toBe(invite);

      await pressOnceShown("Close");
      expect(app.getPathname()).toBe("/");
      expect(router.canGoBack()).toBe(false);
    });

    test("doesn't open it again after the next sign-in", async () => {
      families = [nostromo];
      const app = await launchWithLink();
      await signIn();
      expect(app.getPathname()).toBe("/join");

      await signOut();
      await signIn();

      expect(await screen.findByText("Home of Nostromo")).toBeOnTheScreen();
      expect(app.getPathname()).toBe("/");
    });
  });

  describe("with a link opened while the app runs", () => {
    test("opens it after sign-in, and closes to family setup", async () => {
      const app = await openLinkWhileRunning();
      expect(app.getPathname()).toBe("/sign-in");

      await signIn();

      expect(
        await screen.findByRole("button", { name: "Join" }),
      ).toBeOnTheScreen();
      expect(app.getPathnameWithParams()).toBe(invite);

      await pressOnceShown("Close");
      expect(app.getPathname()).toBe("/family-setup");
      expect(router.canGoBack()).toBe(false);
    });

    test("opens it after sign-in, and closes to Home", async () => {
      families = [nostromo];
      const app = await openLinkWhileRunning();
      expect(app.getPathname()).toBe("/sign-in");

      await signIn();

      expect(
        await screen.findByRole("button", { name: "Open current family" }),
      ).toBeOnTheScreen();
      expect(app.getPathnameWithParams()).toBe(invite);

      await pressOnceShown("Close");
      expect(app.getPathname()).toBe("/");
      expect(router.canGoBack()).toBe(false);
    });

    test("doesn't open it again after the next sign-in", async () => {
      families = [nostromo];
      const app = await openLinkWhileRunning();
      await signIn();
      expect(app.getPathname()).toBe("/join");

      await signOut();
      await signIn();

      expect(await screen.findByText("Home of Nostromo")).toBeOnTheScreen();
      expect(app.getPathname()).toBe("/");
    });
  });

  test("opens only the latest of several links", async () => {
    const app = await renderApp("/");
    await openLink("/join?token=first");
    await openLink("/join?token=second");

    await signIn();

    expect(app.getPathnameWithParams()).toBe("/join?token=second");
    await act(() => {
      router.back();
    });
    expect(app.getPathname()).toBe("/family-setup");
  });

  test("ignores links to other screens", async () => {
    const app = await renderApp("/");
    await openLink("/update");

    await signIn();

    expect(app.getPathname()).toBe("/family-setup");
  });

  test("doesn't open a link again that was opened while signed in", async () => {
    families = [nostromo];
    setSession("signedIn");
    const app = await renderApp("/");
    await openLink(invite);
    expect(app.getPathname()).toBe("/join");

    await signOut();
    await signIn();

    expect(await screen.findByText("Home of Nostromo")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/");
  });
});
