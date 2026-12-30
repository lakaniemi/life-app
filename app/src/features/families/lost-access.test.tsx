import type { QueryClient } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react-native";

import { onForbiddenOrNotFound } from "@/api/client";
import { createTestQueryClient } from "@/testing/query-client";
import { familyKeys, useFamilies, type Family } from "@/features/families/api";
import { useNoticeLostAccess } from "@/features/families/lost-access";
import { createExternalStore, useExternalStore } from "@/lib/external-store";
import { familyFixture } from "@/testing/fixtures";
import { mockApi } from "@/testing/mock-api";
import { renderScreen } from "@/testing/render-screen";

jest.mock("@/api/client");

const ours = familyFixture({ id: "f1", name: "Our family", role: "member" });
const other = familyFixture({ id: "f2", name: "Other family", role: "admin" });

// Like ActiveFamilyProvider, which loads the list only while signed in.
const signedIn = createExternalStore(true);

const Listener = () => {
  useFamilies({ enabled: useExternalStore(signedIn) });
  useNoticeLostAccess();
  return null;
};

let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  api = mockApi({ "GET /families": () => ({ families: [ours] }) });
});

const answerList = (families: Family[]) => {
  api.on("GET /families", () => ({ families }));
};

// Opens with the list cached, which the mount then refetches.
const renderListener = async (cached: Family[]) => {
  signedIn.set(true);
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(familyKeys.list(), { families: cached });
  await renderScreen(<Listener />, { queryClient });
  return queryClient;
};

const reportForbiddenOrNotFound = async (path: string) => {
  const listener = jest.mocked(onForbiddenOrNotFound).mock.lastCall?.[0];
  await act(() => listener?.(path));
};

// Until the list has been fetched this many times, and the last answer is in.
const waitForListFetches = (queryClient: QueryClient, count: number) =>
  waitFor(() => {
    expect(api.requests("GET /families")).toHaveLength(count);
    expect(queryClient.getQueryState(familyKeys.list())?.fetchStatus).toBe(
      "idle",
    );
  });

describe("useNoticeLostAccess", () => {
  test("refetches the list on a 403 or 404 inside a family", async () => {
    const queryClient = await renderListener([ours]);
    await waitForListFetches(queryClient, 1);

    await reportForbiddenOrNotFound("/families/f1/members");

    await waitForListFetches(queryClient, 2);
  });

  test("ignores a 403 or 404 outside the families", async () => {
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
    const queryClient = await renderListener([ours]);

    await waitForListFetches(queryClient, 1);

    expect(screen.queryByText(/no longer in/)).not.toBeOnTheScreen();
  });

  test("says nothing when the app takes the family out itself", async () => {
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
    const queryClient = await renderListener([ours]);
    await waitForListFetches(queryClient, 1);

    await act(() => {
      signedIn.set(false);
    });
    await act(() => {
      queryClient.clear();
    });
    answerList([]);
    await act(() => {
      signedIn.set(true);
    });

    await waitForListFetches(queryClient, 2);
    expect(screen.queryByText(/no longer in/)).not.toBeOnTheScreen();
  });
});
