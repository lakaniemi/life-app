import type { QueryClient } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react-native";

import { apiFetch, onForbiddenOrNotFound } from "@/api/client";
import { createTestQueryClient, renderWithQueryClient } from "@/api/test-utils";
import { familyKeys, useFamilies } from "@/features/families/api";
import { useNoticeLostAccess } from "@/features/families/lost-access";
import { createExternalStore, useExternalStore } from "@/lib/external-store";
import { SnackbarProvider } from "@/ui/snackbar";
import { TestPaperProvider } from "@/ui/test-utils";

jest.mock("@/api/client");

const apiFetchMock = jest.mocked(apiFetch);

const ours = { id: "f1", name: "Our family", role: "member" };
const other = { id: "f2", name: "Other family", role: "admin" };

// Like ActiveFamilyProvider, which loads the list only while signed in.
const signedIn = createExternalStore(true);

const Listener = () => {
  useFamilies({ enabled: useExternalStore(signedIn) });
  useNoticeLostAccess();
  return null;
};

// Opens with the list cached, which the mount then refetches.
const renderListener = async (cached: (typeof ours)[]) => {
  signedIn.set(true);
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(familyKeys.list(), { families: cached });
  await renderWithQueryClient(
    <TestPaperProvider>
      <SnackbarProvider>
        <Listener />
      </SnackbarProvider>
    </TestPaperProvider>,
    queryClient,
  );
  return queryClient;
};

const answerList = (families: (typeof ours)[]) =>
  apiFetchMock.mockResolvedValue({ families });

const reportForbiddenOrNotFound = async (path: string) => {
  const listener = jest.mocked(onForbiddenOrNotFound).mock.lastCall?.[0];
  await act(() => listener?.(path));
};

// Until the list has been fetched this many times, and the last answer is in.
const waitForListFetches = (queryClient: QueryClient, count: number) =>
  waitFor(() => {
    const fetches = apiFetchMock.mock.calls.filter(
      ([path]) => path === "/families",
    );
    expect(fetches).toHaveLength(count);
    expect(queryClient.getQueryState(familyKeys.list())?.fetchStatus).toBe(
      "idle",
    );
  });

describe("useNoticeLostAccess", () => {
  afterEach(() => {
    apiFetchMock.mockReset();
  });

  test("refetches the list on a 403 or 404 inside a family", async () => {
    answerList([ours]);
    const queryClient = await renderListener([ours]);
    await waitForListFetches(queryClient, 1);

    await reportForbiddenOrNotFound("/families/f1/members");

    await waitForListFetches(queryClient, 2);
  });

  test("ignores a 403 or 404 outside the families", async () => {
    answerList([ours]);
    const queryClient = await renderListener([ours]);
    await waitForListFetches(queryClient, 1);

    await reportForbiddenOrNotFound("/invites/abc");

    await waitForListFetches(queryClient, 1);
  });

  test("says so when a fetched list no longer has the family", async () => {
    answerList([other]);
    await renderListener([ours, other]);

    expect(
      await screen.findByText("You're no longer in Our family."),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Other family/)).not.toBeOnTheScreen();
  });

  test("says nothing when the fetched list still has the family", async () => {
    answerList([ours]);
    const queryClient = await renderListener([ours]);

    await waitForListFetches(queryClient, 1);

    expect(screen.queryByText(/no longer in/)).not.toBeOnTheScreen();
  });

  test("says nothing when the app takes the family out itself", async () => {
    answerList([ours]);
    const queryClient = await renderListener([ours]);
    await waitForListFetches(queryClient, 1);

    answerList([]);
    await act(() => {
      queryClient.setQueryData(familyKeys.list(), { families: [] });
    });
    await act(() => queryClient.refetchQueries());

    await waitForListFetches(queryClient, 2);
    expect(screen.queryByText(/no longer in/)).not.toBeOnTheScreen();
  });

  test("says nothing for the next user's first list after sign-out", async () => {
    answerList([ours]);
    const queryClient = await renderListener([ours]);
    await waitForListFetches(queryClient, 1);

    await act(() => signedIn.set(false));
    await act(() => queryClient.clear());
    answerList([]);
    await act(() => signedIn.set(true));

    await waitForListFetches(queryClient, 2);
    expect(screen.queryByText(/no longer in/)).not.toBeOnTheScreen();
  });
});
