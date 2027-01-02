import { onlineManager } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";

import { ApiError } from "@/api/errors";
import { createTestQueryClient } from "@/testing/query-client";
import AboutRoute from "@/app/about";
import AccountRoute from "@/app/account";
import FamilyRoute from "@/app/family";
import { AccountButton } from "@/features/session/account-button";
import type * as Fixtures from "@/testing/fixtures";
import { healthFixture, userFixture } from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import { mockNoRelease } from "@/testing/mock-release";
import { never } from "@/testing/promises";
import { press, TestProviders } from "@/testing/render-screen";

jest.mock("@/api/client");

const mockSignOut = jest.fn();
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ status: "signedIn", signOut: mockSignOut }),
}));
jest.mock("@/features/families/active-family", () => ({
  useActiveFamily: () =>
    jest
      .requireActual<typeof Fixtures>("@/testing/fixtures")
      .familyFixture({ name: "Ripley's family" }),
}));

let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  api = mockApi({
    "GET /me": () => ({ user: userFixture({ name: "Ellen" }) }),
  });
});

const renderApp = () => {
  const queryClient = createTestQueryClient();
  return renderRouter({
    _layout: () => (
      <TestProviders queryClient={queryClient}>
        <Stack />
      </TestProviders>
    ),
    index: AccountButton,
    about: AboutRoute,
    account: AccountRoute,
    family: FamilyRoute,
  });
};

const openPanel = async () => {
  await press("Account");
  return screen.findByText("Sign out");
};

describe("AccountButton", () => {
  test("opens the panel, with the user's name", async () => {
    const app = await renderApp();

    await openPanel();

    expect(app.getPathname()).toBe("/account");
    expect(await screen.findByText("Ellen")).toBeOnTheScreen();
  });

  test("opens the panel while the user is still loading", async () => {
    api.on("GET /me", never);
    await renderApp();

    expect(await openPanel()).toBeOnTheScreen();
  });

  test("opens the panel when loading the user failed", async () => {
    api.on("GET /me", () => {
      throw new ApiError(500, "internal", "Internal error");
    });
    await renderApp();

    expect(await openPanel()).toBeOnTheScreen();
  });

  test("opens only one panel on a double tap", async () => {
    const app = await renderApp();
    const button = screen.getByRole("button", { name: "Account" });

    await fireEvent.press(button);
    await fireEvent.press(button);
    await press("Close");

    expect(app.getPathname()).toBe("/");
  });
});

describe("AccountPanel", () => {
  test("closes with the header's close button", async () => {
    const app = await renderApp();
    await openPanel();

    await press("Close");

    expect(app.getPathname()).toBe("/");
    expect(screen.queryByText("Sign out")).toBeNull();
  });

  test("doesn't repeat the offline banner of the screen below", async () => {
    await renderApp();
    await openPanel();
    await screen.findByText("Ellen");

    await act(() => {
      onlineManager.setOnline(false);
    });

    expect(screen.queryByText(/^Offline/)).toBeNull();
    await act(() => {
      onlineManager.setOnline(true);
    });
  });

  test("opens the family screen from the family's row, and back returns to the panel", async () => {
    api.on("GET /families/f1/members", () => ({ members: [] }));
    const app = await renderApp();
    await openPanel();

    await fireEvent.press(screen.getByText("Ripley's family"));

    expect(app.getPathname()).toBe("/family");
    await act(() => {
      router.back();
    });
    expect(app.getPathname()).toBe("/account");
    expect(screen.getByText("Sign out")).toBeOnTheScreen();
  });

  test("opens the About screen, and back returns to the panel", async () => {
    mockNoRelease();
    api.on("GET /health", () => healthFixture());
    const app = await renderApp();
    await openPanel();

    await fireEvent.press(screen.getByText("About"));

    expect(app.getPathname()).toBe("/about");
    expect(await screen.findByText("API version")).toBeOnTheScreen();
    await act(() => {
      router.back();
    });
    expect(app.getPathname()).toBe("/account");
  });

  test("signs out", async () => {
    await renderApp();

    await fireEvent.press(await openPanel());

    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});

describe("editing the name", () => {
  // An API that keeps the name. Each PATCH waits until the test answers it.
  let savedName: string;

  beforeEach(() => {
    savedName = "Ellen";
    api.on("GET /me", () => ({ user: userFixture({ name: savedName }) }));
    api.on(
      "PATCH /me",
      controlled(({ body }) => {
        savedName = (body as { name: string }).name;
        return { user: userFixture({ name: savedName }) };
      }),
    );
  });

  const renames = () => api.requests("PATCH /me");
  const pendingRename = () => api.nextPending("PATCH /me");

  const openDialog = async () => {
    await fireEvent.press(
      await screen.findByRole("button", { name: "Edit name" }),
    );
    return screen.getByLabelText("Name");
  };

  const rename = async (name: string) => {
    await fireEvent.changeText(await openDialog(), name);
    await press("Save");
  };

  test("shows the new name at once, trimmed, and keeps it when saved", async () => {
    await renderApp();
    await openPanel();

    await rename("  Ada ");

    expect(await screen.findByText("Ada")).toBeOnTheScreen();
    expect(renames()).toEqual([{ body: { name: "Ada" } }]);

    await act(() => {
      pendingRename().succeed();
    });

    expect(screen.getByText("Ada")).toBeOnTheScreen();
    expect(screen.queryByText("Couldn't save your name.")).toBeNull();
  });

  test("restores the name when saving fails, and Retry saves it again", async () => {
    await renderApp();
    await openPanel();
    await rename("Ada");
    await screen.findByText("Ada");

    await act(() => {
      pendingRename().fail();
    });

    expect(screen.getByText("Ellen")).toBeOnTheScreen();
    expect(screen.getByText("Couldn't save your name.")).toBeOnTheScreen();

    await press("Retry");

    expect(await screen.findByText("Ada")).toBeOnTheScreen();
    expect(renames()[1]).toEqual({ body: { name: "Ada" } });
  });

  test("Retry works after the panel is closed", async () => {
    await renderApp();
    await openPanel();
    await rename("Ada");
    await screen.findByText("Ada");
    await press("Close");

    await act(() => {
      pendingRename().fail();
    });
    await press("Retry");
    await act(() => {
      pendingRename().succeed();
    });

    expect(savedName).toBe("Ada");
  });

  test("doesn't save an empty name", async () => {
    await renderApp();
    await openPanel();
    const input = await openDialog();

    await fireEvent.changeText(input, "   ");
    await fireEvent(input, "submitEditing");

    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(renames()).toHaveLength(0);
  });

  test("sends nothing when the name is unchanged", async () => {
    await renderApp();
    await openPanel();
    await openDialog();

    await press("Save");

    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(renames()).toHaveLength(0);
  });

  test("isn't offered until the name has loaded", async () => {
    api.on("GET /me", never);
    await renderApp();
    await openPanel();

    expect(screen.queryByRole("button", { name: "Edit name" })).toBeNull();
  });
});
