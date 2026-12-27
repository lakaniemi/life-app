import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";

import { NetworkError } from "@/api/errors";
import { createTestQueryClient } from "@/testing/query-client";
import { familyKeys, type Families } from "@/features/families/api";
import {
  asMember,
  dallas,
  ellen,
  mockFamilyApi,
  renameFamily,
  renderFamily,
  ripleys,
  setFamilies,
  setMembers,
} from "@/features/families/test-utils";
import { mockRouter } from "@/testing/mock-router";
import { never } from "@/testing/promises";
import { press } from "@/testing/render-screen";

jest.mock("@/api/client");
jest.mock("expo-router", () =>
  jest.requireActual("@/testing/mock-router").mockExpoRouter(),
);
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ status: "signedIn" }),
}));

let api: ReturnType<typeof mockFamilyApi>;

beforeEach(() => {
  api = mockFamilyApi();
});

afterEach(() => {
  onlineManager.setOnline(true);
});

describe("FamilyScreen", () => {
  test("lists the members with their roles, marking you", async () => {
    await renderFamily();

    expect(await screen.findByText("Ellen (you)")).toBeOnTheScreen();
    expect(screen.getByText("Ripley's family")).toBeOnTheScreen();
    expect(screen.getByText("Members")).toBeOnTheScreen();
    expect(screen.getByText("Admin")).toBeOnTheScreen();
    expect(screen.getByText("Dallas")).toBeOnTheScreen();
    expect(screen.getByText("Member")).toBeOnTheScreen();
  });

  test("shows no role for one the app doesn't know", async () => {
    setMembers([{ ...dallas, role: "unknown" }]);
    await renderFamily();

    expect(await screen.findByText("Dallas")).toBeOnTheScreen();
    expect(screen.queryByText("Member")).toBeNull();
    expect(screen.queryByText("Admin")).toBeNull();
  });

  test("offers renaming only to admins", async () => {
    asMember();
    await renderFamily();
    await screen.findByText("Ellen (you)");

    expect(screen.queryByRole("button", { name: "Rename family" })).toBeNull();
  });

  test("opens inviting a member for an admin", async () => {
    await renderFamily();
    await screen.findByText("Dallas");

    await fireEvent.press(screen.getByText("Invite a member"));

    expect(mockRouter.push).toHaveBeenCalledWith("/invite");
  });

  test("doesn't offer inviting to a member", async () => {
    asMember();
    await renderFamily();
    await screen.findByText("Dallas");

    expect(screen.queryByText("Invite a member")).toBeNull();
  });

  test("shows loading below the name until the members load", async () => {
    api.on("GET /families/f1/members", never);
    await renderFamily();

    expect(await screen.findByText("Ripley's family")).toBeOnTheScreen();
    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("says so when offline with no members cached", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData<Families>(familyKeys.list(), {
      families: [ripleys],
    });
    onlineManager.setOnline(false);

    await renderFamily(queryClient);

    expect(screen.getByText("Ripley's family")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "You're offline. This will load once you're back online.",
      ),
    ).toBeOnTheScreen();
  });

  test("shows an error when loading fails, and Retry loads again", async () => {
    api.once("GET /families/f1/members", () => {
      throw new NetworkError("no response");
    });
    await renderFamily();
    await screen.findByText(/Couldn't connect/);

    await press("Retry");

    expect(await screen.findByText("Ellen (you)")).toBeOnTheScreen();
  });

  test("refreshes the name and the members when pulled down", async () => {
    await renderFamily();
    await screen.findByText("Ellen (you)");
    setFamilies([{ ...ripleys, name: "Nostromo" }]);
    setMembers([ellen]);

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
    await renderFamily();

    await rename("Nostromo");

    expect(await screen.findByText("Nostromo")).toBeOnTheScreen();
    expect(api.requests(renameFamily)).toEqual([{ body: { name: "Nostromo" } }]);

    await act(async () => api.pending(renameFamily)[0].succeed());

    expect(screen.getByText("Nostromo")).toBeOnTheScreen();
    expect(screen.queryByText("Couldn't rename the family.")).toBeNull();
  });

  test("restores the name when saving fails, and Retry saves it again", async () => {
    await renderFamily();
    await rename("Nostromo");
    await screen.findByText("Nostromo");

    await act(async () => api.pending(renameFamily)[0].fail());

    expect(screen.getByText("Ripley's family")).toBeOnTheScreen();
    expect(screen.getByText("Couldn't rename the family.")).toBeOnTheScreen();

    await press("Retry");

    expect(await screen.findByText("Nostromo")).toBeOnTheScreen();
    expect(api.requests(renameFamily)[1]).toEqual({
      body: { name: "Nostromo" },
    });
  });
});
