import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { PaperProvider } from "react-native-paper";

import { apiFetch } from "@/api/client";
import { ApiError } from "@/api/errors";
import { setSessionToken } from "@/api/session-token";
import AccountRoute from "@/app/account";
import { AccountButton } from "@/features/session/account-button";
import { useSession } from "@/features/session/session-provider";
import { SnackbarProvider } from "@/ui/snackbar";

jest.mock("expo-secure-store", () => ({
  setItemAsync: jest.fn(async () => undefined),
}));
jest.mock("@/api/client");
jest.mock("@/features/session/session-provider", () => ({
  useSession: jest.fn(),
}));

const apiFetchMock = jest.mocked(apiFetch);
const signOut = jest.fn();

beforeEach(async () => {
  await setSessionToken("token");
  jest.mocked(useSession).mockReturnValue({
    status: "signedIn",
    signIn: jest.fn(),
    signOut,
  });
});

afterEach(() => {
  apiFetchMock.mockReset();
  jest.clearAllMocks();
});

const renderApp = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  return renderRouter({
    _layout: () => (
      <PaperProvider>
        <SnackbarProvider>
          <QueryClientProvider client={queryClient}>
            <Stack />
          </QueryClientProvider>
        </SnackbarProvider>
      </PaperProvider>
    ),
    index: AccountButton,
    account: AccountRoute,
  });
};

const openPanel = async () => {
  await fireEvent.press(screen.getByRole("button", { name: "Account" }));
  return screen.findByText("Sign out");
};

describe("AccountButton", () => {
  test("opens the panel, with the user's name", async () => {
    apiFetchMock.mockResolvedValue({ user: { id: "u1", name: "Ellen" } });
    const app = await renderApp();

    await openPanel();

    expect(app.getPathname()).toBe("/account");
    expect(await screen.findByText("Ellen")).toBeOnTheScreen();
  });

  test("opens the panel while the user is still loading", async () => {
    apiFetchMock.mockReturnValue(new Promise(() => {}));
    await renderApp();

    expect(await openPanel()).toBeOnTheScreen();
  });

  test("opens the panel when loading the user failed", async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError(500, "internal", "Internal error"),
    );
    await renderApp();

    expect(await openPanel()).toBeOnTheScreen();
  });

  test("opens only one panel on a double tap", async () => {
    apiFetchMock.mockResolvedValue({ user: { id: "u1", name: "Ellen" } });
    const app = await renderApp();
    const button = screen.getByRole("button", { name: "Account" });

    await fireEvent.press(button);
    await fireEvent.press(button);
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));

    expect(app.getPathname()).toBe("/");
  });
});

describe("AccountPanel", () => {
  test("closes with the header's close button", async () => {
    apiFetchMock.mockResolvedValue({ user: { id: "u1", name: "Ellen" } });
    const app = await renderApp();
    await openPanel();

    await fireEvent.press(screen.getByRole("button", { name: "Close" }));

    expect(app.getPathname()).toBe("/");
    expect(screen.queryByText("Sign out")).toBeNull();
  });

  test("signs out", async () => {
    apiFetchMock.mockResolvedValue({ user: { id: "u1", name: "Ellen" } });
    await renderApp();

    await fireEvent.press(await openPanel());

    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

describe("editing the name", () => {
  // An API that keeps the name. Each PATCH waits until the test answers it.
  let savedName: string;
  let patches: { name: string; succeed: () => void; fail: () => void }[];

  beforeEach(() => {
    savedName = "Ellen";
    patches = [];
    apiFetchMock.mockImplementation((_path, _schema, options) => {
      if (options?.method !== "PATCH") {
        return Promise.resolve({ user: { id: "u1", name: savedName } });
      }
      const { name } = options.body as { name: string };
      return new Promise((resolve, reject) => {
        patches.push({
          name,
          succeed: () => {
            savedName = name;
            resolve({ user: { id: "u1", name } });
          },
          fail: () => reject(new ApiError(500, "internal", "Internal error")),
        });
      });
    });
  });

  const press = (name: string) =>
    fireEvent.press(screen.getByRole("button", { name }));

  const openDialog = async () => {
    await fireEvent.press(
      await screen.findByRole("button", { name: "Edit name" }),
    );
    return screen.getByDisplayValue(/./);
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
    expect(patches.map(({ name }) => name)).toEqual(["Ada"]);

    await act(async () => patches[0].succeed());

    expect(screen.getByText("Ada")).toBeOnTheScreen();
    expect(screen.queryByText("Couldn't save your name.")).toBeNull();
  });

  test("restores the name when saving fails, and Retry saves it again", async () => {
    await renderApp();
    await openPanel();
    await rename("Ada");
    await screen.findByText("Ada");

    await act(async () => patches[0].fail());

    expect(screen.getByText("Ellen")).toBeOnTheScreen();
    expect(screen.getByText("Couldn't save your name.")).toBeOnTheScreen();

    await press("Retry");

    expect(await screen.findByText("Ada")).toBeOnTheScreen();
    expect(patches[1].name).toBe("Ada");
  });

  test("Retry works after the panel is closed", async () => {
    await renderApp();
    await openPanel();
    await rename("Ada");
    await screen.findByText("Ada");
    await press("Close");

    await act(async () => patches[0].fail());
    await press("Retry");
    await act(async () => patches[1].succeed());

    expect(savedName).toBe("Ada");
  });

  test("sends a second rename after the first, whose failure no longer matters", async () => {
    await renderApp();
    await openPanel();
    await rename("Ada");
    await screen.findByText("Ada");
    await rename("Grace");
    await screen.findByText("Grace");
    expect(patches).toHaveLength(1);

    await act(async () => patches[0].fail());

    expect(screen.getByText("Grace")).toBeOnTheScreen();
    expect(screen.queryByText("Couldn't save your name.")).toBeNull();

    await act(async () => patches[1].succeed());

    expect(savedName).toBe("Grace");
    expect(screen.getByText("Grace")).toBeOnTheScreen();
  });

  test("doesn't save an empty name", async () => {
    await renderApp();
    await openPanel();
    const input = await openDialog();

    await fireEvent.changeText(input, "   ");
    await fireEvent(input, "submitEditing");

    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(patches).toHaveLength(0);
  });

  test("sends nothing when the name is unchanged", async () => {
    await renderApp();
    await openPanel();
    await openDialog();

    await press("Save");

    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(patches).toHaveLength(0);
  });

  test("isn't offered until the name has loaded", async () => {
    apiFetchMock.mockReturnValue(new Promise(() => {}));
    await renderApp();
    await openPanel();

    expect(screen.queryByRole("button", { name: "Edit name" })).toBeNull();
  });
});
