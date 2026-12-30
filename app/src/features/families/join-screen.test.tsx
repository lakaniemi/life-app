import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";

import { ApiError, NetworkError } from "@/api/errors";
import { createTestQueryClient } from "@/testing/query-client";
import { ActiveFamilyProvider } from "@/features/families/active-family";
import { familyKeys, inviteKeys } from "@/features/families/api";
import { JoinScreen } from "@/features/families/join-screen";
import { familyFixture } from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import type * as MockRouter from "@/testing/mock-router";
import { never } from "@/testing/promises";
import { renderScreen } from "@/testing/render-screen";

jest.mock("@/api/client");
jest.mock("expo-router", () =>
  jest
    .requireActual<typeof MockRouter>("@/testing/mock-router")
    .mockExpoRouter(),
);
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ status: "signedIn" }),
}));

const sulaco = { id: "f2", name: "Sulaco" };
const nostromo = familyFixture({ id: "f1", name: "Nostromo" });
const notFound = new ApiError(404, "not_found", "invite not found or expired");

const failToConnect = () => {
  throw new NetworkError("no response");
};

// A user without a family, invited to Sulaco.
let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  api = mockApi({
    "GET /families": () => ({ families: [] }),
    "GET /invites/t0k3n": () => ({ family: sulaco }),
    "POST /invites/t0k3n/accept": controlled(),
  });
});

afterEach(() => {
  onlineManager.setOnline(true);
});

const renderJoin = (token = "t0k3n", queryClient = createTestQueryClient()) =>
  renderScreen(
    <ActiveFamilyProvider>
      <JoinScreen token={token} />
    </ActiveFamilyProvider>,
    { queryClient },
  );

const joinButton = () => screen.getByRole("button", { name: "Join" });
const expectNoJoin = () => {
  expect(screen.queryByRole("button", { name: "Join" })).toBeNull();
};

describe("JoinScreen", () => {
  test("names the family, and joins nothing by itself", async () => {
    await renderJoin();

    expect(await screen.findByText("Sulaco")).toBeOnTheScreen();
    expect(screen.getByText("You've been invited to join")).toBeOnTheScreen();
    expect(joinButton()).toBeEnabled();
    expect(api.requests("POST /invites/t0k3n/accept")).toEqual([]);
  });

  test("escapes the token, which can be anything in a link", async () => {
    api.on("GET /invites/a%2Fb%3Fc", () => ({ family: sulaco }));

    await renderJoin("a/b?c");

    expect(await screen.findByText("Sulaco")).toBeOnTheScreen();
  });

  test("shows loading, not Join, until the user's families are known", async () => {
    api.on("GET /families", never);

    await renderJoin();

    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
    expectNoJoin();
  });

  test.each([
    ["the invite", "GET /invites/t0k3n"],
    ["the families", "GET /families"],
  ] as const)("offers Retry when loading %s fails", async (_, route) => {
    api.once(route, failToConnect);

    await renderJoin();

    const retry = await screen.findByRole("button", { name: "Retry" });
    expectNoJoin();

    await fireEvent.press(retry);

    expect(await screen.findByText("Sulaco")).toBeOnTheScreen();
  });

  test("says it's offline, and loads once back online", async () => {
    onlineManager.setOnline(false);

    await renderJoin();
    expect(screen.getByText(/You're offline/)).toBeOnTheScreen();

    await act(() => {
      onlineManager.setOnline(true);
    });

    expect(await screen.findByText("Sulaco")).toBeOnTheScreen();
  });

  test("says that an unknown or expired invite isn't valid", async () => {
    api.on("GET /invites/t0k3n", () => {
      throw notFound;
    });

    await renderJoin();

    expect(
      await screen.findByText("This invite has expired or isn't valid"),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expectNoJoin();
  });

  test("says that a link without a token isn't valid", async () => {
    await renderJoin("");

    expect(
      screen.getByText("This invite has expired or isn't valid"),
    ).toBeOnTheScreen();
    expect(api.requests("GET /invites/")).toEqual([]);
  });

  test("offers a member of the family Home instead of Join", async () => {
    api.on("GET /families", () => ({ families: [familyFixture(sulaco)] }));

    await renderJoin();

    expect(
      await screen.findByText("You're already in this family."),
    ).toBeOnTheScreen();
    expect(screen.getByText("Sulaco")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Continue" })).toBeOnTheScreen();
    expectNoJoin();
  });

  test("tells a member of another family to leave it first", async () => {
    api.on("GET /families", () => ({ families: [nostromo] }));

    await renderJoin();

    expect(await screen.findByText("Sulaco")).toBeOnTheScreen();
    expect(
      screen.getByText(/leave or delete Nostromo first/),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Open current family" }),
    ).toBeOnTheScreen();
    expectNoJoin();
  });

  test("never tells a member of the family to leave another one", async () => {
    api.on("GET /families", () => ({
      families: [nostromo, familyFixture({ ...sulaco, role: "member" })],
    }));

    await renderJoin();

    expect(
      await screen.findByText("You're already in this family."),
    ).toBeOnTheScreen();
  });

  test("doesn't offer Join from a cached preview of an expired invite", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(
      inviteKeys.preview("t0k3n"),
      { family: sulaco },
      { updatedAt: 0 },
    );
    api.on("GET /invites/t0k3n", () => {
      throw notFound;
    });

    await renderJoin("t0k3n", queryClient);

    expect(
      await screen.findByText("This invite has expired or isn't valid"),
    ).toBeOnTheScreen();
    expectNoJoin();
  });
});

describe("joining", () => {
  const acceptInvite = "POST /invites/t0k3n/accept";

  const renderAndJoin = async () => {
    const { queryClient } = await renderJoin();
    await screen.findByText("Sulaco");
    await fireEvent.press(joinButton());
    await waitFor(() => {
      expect(joinButton()).toBeDisabled();
    });
    return queryClient;
  };

  test("waits for the server, then adds the family as a member", async () => {
    const queryClient = await renderAndJoin();
    await fireEvent.press(joinButton());

    expect(api.pending(acceptInvite)).toHaveLength(1);
    expect(queryClient.getQueryData(familyKeys.list())).toEqual({
      families: [],
    });

    await act(() => {
      api.nextPending(acceptInvite).succeed();
    });

    await waitFor(() => {
      expect(queryClient.getQueryData(familyKeys.list())).toEqual({
        families: [{ ...sulaco, role: "member" }],
      });
    });
  });

  test("shows a failure, and can be tried again", async () => {
    await renderAndJoin();

    await act(() => {
      api.nextPending(acceptInvite).fail(new NetworkError("no response"));
    });

    expect(await screen.findByText(/^Couldn't connect/)).toBeOnTheScreen();

    await fireEvent.press(joinButton());

    await waitFor(() => {
      expect(api.requests("POST /invites/t0k3n/accept")).toHaveLength(2);
    });
    await waitFor(() => {
      expect(screen.queryByText(/^Couldn't connect/)).toBeNull();
    });
  });

  test("says so when the invite has expired since it was opened", async () => {
    await renderAndJoin();

    await act(() => {
      api.nextPending(acceptInvite).fail(notFound);
    });

    expect(
      await screen.findByText("This invite has expired or isn't valid"),
    ).toBeOnTheScreen();
    expectNoJoin();
  });
});
