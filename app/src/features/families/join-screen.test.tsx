import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";

import { apiFetch } from "@/api/client";
import { ApiError, NetworkError } from "@/api/errors";
import { createTestQueryClient, renderWithQueryClient } from "@/api/test-utils";
import { ActiveFamilyProvider } from "@/features/families/active-family";
import { familyKeys, inviteKeys } from "@/features/families/api";
import { JoinScreen } from "@/features/families/join-screen";
import { SnackbarProvider } from "@/ui/snackbar";
import { TestPaperProvider } from "@/ui/test-utils";

jest.mock("@/api/client");
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ status: "signedIn" }),
}));

const mockRouter = { push: jest.fn(), dismissTo: jest.fn() };
const mockRedirect = jest.fn();
jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  useIsFocused: () => true,
  useRouter: () => mockRouter,
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));

const sulaco = { id: "f2", name: "Sulaco" };
const nostromo = { id: "f1", name: "Nostromo", role: "admin" };
const notFound = new ApiError(404, "not_found", "invite not found or expired");

const listFamilies = jest.fn();
const previewInvite = jest.fn();
const requestedPaths = () =>
  jest.mocked(apiFetch).mock.calls.map(([path]) => path);

// Each accept waits until the test answers it.
let accepts: {
  path: string;
  succeed: () => void;
  fail: (error: Error) => void;
}[];

beforeEach(() => {
  accepts = [];
  listFamilies.mockResolvedValue({ families: [] });
  previewInvite.mockResolvedValue({ family: sulaco });
  jest.mocked(apiFetch).mockImplementation((path, _schema, options) => {
    if (options?.method === "POST") {
      return new Promise((resolve, reject) => {
        accepts.push({
          path,
          succeed: () => resolve(undefined as never),
          fail: reject,
        });
      });
    }
    return path === "/families" ? listFamilies() : previewInvite();
  });
});

afterEach(() => {
  jest.mocked(apiFetch).mockReset();
  listFamilies.mockReset();
  previewInvite.mockReset();
  mockRouter.push.mockReset();
  mockRouter.dismissTo.mockReset();
  mockRedirect.mockReset();
  onlineManager.setOnline(true);
});

const renderJoin = async (
  token = "t0k3n",
  queryClient = createTestQueryClient(),
) => {
  await renderWithQueryClient(
    <TestPaperProvider>
      <SnackbarProvider>
        <ActiveFamilyProvider>
          <JoinScreen token={token} />
        </ActiveFamilyProvider>
      </SnackbarProvider>
    </TestPaperProvider>,
    queryClient,
  );
  return queryClient;
};

const joinButton = () => screen.getByRole("button", { name: "Join" });
const expectNoJoin = () =>
  expect(screen.queryByRole("button", { name: "Join" })).toBeNull();

describe("JoinScreen", () => {
  test("names the family, and joins nothing by itself", async () => {
    await renderJoin();

    expect(await screen.findByText("Sulaco")).toBeOnTheScreen();
    expect(screen.getByText("You've been invited to join")).toBeOnTheScreen();
    expect(joinButton()).toBeEnabled();
    expect(accepts).toEqual([]);
  });

  test("escapes the token, which can be anything in a link", async () => {
    await renderJoin("a/b?c");

    await screen.findByText("Sulaco");
    expect(requestedPaths()).toContain("/invites/a%2Fb%3Fc");
  });

  test("shows loading, not Join, until the user's families are known", async () => {
    listFamilies.mockReturnValue(new Promise(() => {}));

    await renderJoin();

    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
    expectNoJoin();
  });

  test.each([
    ["the invite", previewInvite],
    ["the families", listFamilies],
  ])("offers Retry when loading %s fails", async (_, request) => {
    request.mockRejectedValueOnce(new NetworkError("no response"));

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

    await act(async () => onlineManager.setOnline(true));

    expect(await screen.findByText("Sulaco")).toBeOnTheScreen();
  });

  test("says that an unknown or expired invite isn't valid", async () => {
    previewInvite.mockRejectedValue(notFound);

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
    expect(previewInvite).not.toHaveBeenCalled();
  });

  test("offers a member of the family Home instead of Join", async () => {
    listFamilies.mockResolvedValue({
      families: [{ ...sulaco, role: "admin" }],
    });

    await renderJoin();

    expect(
      await screen.findByText("You're already in this family."),
    ).toBeOnTheScreen();
    expect(screen.getByText("Sulaco")).toBeOnTheScreen();
    expectNoJoin();

    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/");
  });

  test("tells a member of another family to leave it first", async () => {
    listFamilies.mockResolvedValue({ families: [nostromo] });

    await renderJoin();

    expect(await screen.findByText("Sulaco")).toBeOnTheScreen();
    expect(screen.getByText(/leave or delete Nostromo first/)).toBeOnTheScreen();
    expectNoJoin();

    await fireEvent.press(
      screen.getByRole("button", { name: "Open current family" }),
    );

    expect(mockRouter.push).toHaveBeenCalledWith("/family");
  });

  test("never tells a member of the family to leave another one", async () => {
    listFamilies.mockResolvedValue({
      families: [nostromo, { ...sulaco, role: "member" }],
    });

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
    previewInvite.mockRejectedValue(notFound);

    await renderJoin("t0k3n", queryClient);

    expect(
      await screen.findByText("This invite has expired or isn't valid"),
    ).toBeOnTheScreen();
    expectNoJoin();
  });
});

describe("joining", () => {
  const renderAndJoin = async () => {
    const queryClient = await renderJoin();
    await screen.findByText("Sulaco");
    await fireEvent.press(joinButton());
    await waitFor(() => expect(joinButton()).toBeDisabled());
    return queryClient;
  };

  test("waits for the server, then adds the family as a member and opens Home", async () => {
    const queryClient = await renderAndJoin();
    await fireEvent.press(joinButton());

    expect(accepts.map(({ path }) => path)).toEqual(["/invites/t0k3n/accept"]);
    expect(queryClient.getQueryData(familyKeys.list())).toEqual({
      families: [],
    });
    expect(mockRedirect).not.toHaveBeenCalled();

    await act(async () => accepts[0].succeed());

    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith("/"));
    expect(queryClient.getQueryData(familyKeys.list())).toEqual({
      families: [{ ...sulaco, role: "member" }],
    });
  });

  test("shows a failure, and can be tried again", async () => {
    await renderAndJoin();

    await act(async () => accepts[0].fail(new NetworkError("no response")));

    expect(await screen.findByText(/^Couldn't connect/)).toBeOnTheScreen();

    await fireEvent.press(joinButton());

    await waitFor(() => expect(accepts).toHaveLength(2));
    await waitFor(() =>
      expect(screen.queryByText(/^Couldn't connect/)).toBeNull(),
    );
  });

  test("says so when the invite has expired since it was opened", async () => {
    await renderAndJoin();

    await act(async () => accepts[0].fail(notFound));

    expect(
      await screen.findByText("This invite has expired or isn't valid"),
    ).toBeOnTheScreen();
    expectNoJoin();
  });
});
