import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { PaperProvider } from "react-native-paper";

import { apiFetch } from "@/api/client";
import { ApiError, NetworkError } from "@/api/errors";
import { createTestQueryClient, renderWithQueryClient } from "@/api/test-utils";
import {
  ActiveFamilyProvider,
  useHasFamily,
} from "@/features/families/active-family";
import { familyKeys } from "@/features/families/api";
import { FamilyScreen } from "@/features/families/family-screen";
import { useSession } from "@/features/session/session-provider";
import { SnackbarProvider } from "@/ui/snackbar";

jest.mock("@/api/client");
jest.mock("@/features/session/session-provider", () => ({
  useSession: jest.fn(),
}));

const apiFetchMock = jest.mocked(apiFetch);

const ellen = {
  id: "u1",
  name: "Ellen",
  role: "admin",
  joinedAt: "2026-12-01T10:00:00Z",
};
const dallas = {
  id: "u2",
  name: "Dallas",
  role: "member",
  joinedAt: "2026-12-02T10:00:00Z",
};

// An API that keeps the family's name. Each PATCH waits until the test
// answers it.
let savedName: string;
let role: string;
let listMembers: jest.Mock;
let patches: { name: string; succeed: () => void; fail: () => void }[];

beforeEach(() => {
  jest.mocked(useSession).mockReturnValue({
    status: "signedIn",
    signIn: jest.fn(),
    signOut: jest.fn(),
  });
  savedName = "Ripley's family";
  role = "admin";
  patches = [];
  listMembers = jest.fn().mockResolvedValue({ members: [ellen, dallas] });
  apiFetchMock.mockImplementation((path, _schema, options) => {
    if (path === "/me") {
      return Promise.resolve({ user: { id: "u1", name: "Ellen" } });
    }
    if (path === "/families") {
      return Promise.resolve({
        families: [{ id: "f1", name: savedName, role }],
      });
    }
    if (path === "/families/f1/members") {
      return listMembers();
    }
    const { name } = options?.body as { name: string };
    return new Promise((resolve, reject) => {
      patches.push({
        name,
        succeed: () => {
          savedName = name;
          resolve({ family: { id: "f1", name, role } });
        },
        fail: () => reject(new ApiError(500, "internal", "Internal error")),
      });
    });
  });
});

afterEach(() => {
  apiFetchMock.mockReset();
  onlineManager.setOnline(true);
});

// As the route guard does, the screen opens only once there's a family.
const BehindFamilyGuard = ({ children }: { children: ReactNode }) =>
  useHasFamily() ? children : null;

const renderScreen = (queryClient = createTestQueryClient()) =>
  renderWithQueryClient(
    <PaperProvider>
      <SnackbarProvider>
        <ActiveFamilyProvider>
          <BehindFamilyGuard>
            <FamilyScreen />
          </BehindFamilyGuard>
        </ActiveFamilyProvider>
      </SnackbarProvider>
    </PaperProvider>,
    queryClient,
  );

const press = (name: string) =>
  fireEvent.press(screen.getByRole("button", { name }));

describe("FamilyScreen", () => {
  test("lists the members with their roles, marking you", async () => {
    await renderScreen();

    expect(await screen.findByText("Ellen (you)")).toBeOnTheScreen();
    expect(screen.getByText("Ripley's family")).toBeOnTheScreen();
    expect(screen.getByText("Members")).toBeOnTheScreen();
    expect(screen.getByText("Admin")).toBeOnTheScreen();
    expect(screen.getByText("Dallas")).toBeOnTheScreen();
    expect(screen.getByText("Member")).toBeOnTheScreen();
  });

  test("shows no role for one the app doesn't know", async () => {
    listMembers.mockResolvedValue({
      members: [{ ...dallas, role: "unknown" }],
    });
    await renderScreen();

    expect(await screen.findByText("Dallas")).toBeOnTheScreen();
    expect(screen.queryByText("Member")).toBeNull();
    expect(screen.queryByText("Admin")).toBeNull();
  });

  test("offers renaming only to admins", async () => {
    role = "member";
    await renderScreen();
    await screen.findByText("Ellen (you)");

    expect(screen.queryByRole("button", { name: "Rename family" })).toBeNull();
  });

  test("shows loading below the name until the members load", async () => {
    listMembers.mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(await screen.findByText("Ripley's family")).toBeOnTheScreen();
    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("says so when offline with no members cached", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(familyKeys.list(), {
      families: [{ id: "f1", name: savedName, role }],
    });
    onlineManager.setOnline(false);

    await renderScreen(queryClient);

    expect(screen.getByText("Ripley's family")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "You're offline. This will load once you're back online.",
      ),
    ).toBeOnTheScreen();
  });

  test("shows an error when loading fails, and Retry loads again", async () => {
    listMembers.mockRejectedValueOnce(new NetworkError("no response"));
    await renderScreen();
    await screen.findByText(/Couldn't connect/);

    await press("Retry");

    expect(await screen.findByText("Ellen (you)")).toBeOnTheScreen();
  });

  test("refreshes the name and the members when pulled down", async () => {
    await renderScreen();
    await screen.findByText("Ellen (you)");
    savedName = "Nostromo";
    listMembers.mockResolvedValue({ members: [ellen] });

    // The scroll view's first child is the refresh control, whose test mock
    // drops a testID.
    const [refreshControl] = screen.getByTestId("family").children;
    if (typeof refreshControl === "string") {
      throw new Error("Expected the refresh control");
    }
    await fireEvent(refreshControl, "refresh");

    expect(await screen.findByText("Nostromo")).toBeOnTheScreen();
    expect(screen.queryByText("Dallas")).toBeNull();
  });
});

describe("renaming the family", () => {
  const rename = async (name: string) => {
    await fireEvent.press(
      await screen.findByRole("button", { name: "Rename family" }),
    );
    await fireEvent.changeText(screen.getByDisplayValue(/./), name);
    await press("Save");
  };

  test("shows the new name at once and keeps it when saved", async () => {
    await renderScreen();

    await rename("Nostromo");

    expect(await screen.findByText("Nostromo")).toBeOnTheScreen();
    expect(patches.map(({ name }) => name)).toEqual(["Nostromo"]);

    await act(async () => patches[0].succeed());

    expect(screen.getByText("Nostromo")).toBeOnTheScreen();
    expect(screen.queryByText("Couldn't rename the family.")).toBeNull();
  });

  test("restores the name when saving fails, and Retry saves it again", async () => {
    await renderScreen();
    await rename("Nostromo");
    await screen.findByText("Nostromo");

    await act(async () => patches[0].fail());

    expect(screen.getByText("Ripley's family")).toBeOnTheScreen();
    expect(screen.getByText("Couldn't rename the family.")).toBeOnTheScreen();

    await press("Retry");

    expect(await screen.findByText("Nostromo")).toBeOnTheScreen();
    expect(patches[1].name).toBe("Nostromo");
  });
});
