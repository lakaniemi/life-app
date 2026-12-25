import {
  dehydrate,
  hydrate,
  QueryClientProvider,
  type QueryClient,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { apiFetch } from "@/api/client";
import { shouldPersistQuery } from "@/api/query-client";
import { createTestQueryClient } from "@/api/test-utils";
import {
  familiesSchema,
  familyKeys,
  membersSchema,
  useFamilies,
  useInvitePreview,
} from "@/features/families/api";

jest.mock("@/api/client");
jest.mock("expo-router", () => ({ useIsFocused: () => true }));

const apiFetchMock = jest.mocked(apiFetch);

const family = { id: "f1", name: "Ripley's family", role: "admin" };

afterEach(() => {
  apiFetchMock.mockReset();
});

describe("familiesSchema", () => {
  test("parses a role the app doesn't know yet as unknown", () => {
    expect(
      familiesSchema.parse({ families: [{ ...family, role: "viewer" }] }),
    ).toEqual({ families: [{ ...family, role: "unknown" }] });
  });
});

describe("membersSchema", () => {
  test("parses a role the app doesn't know yet as unknown", () => {
    const member = {
      id: "u1",
      name: "Ellen",
      role: "viewer",
      joinedAt: "2026-12-01T10:00:00Z",
    };

    expect(membersSchema.parse({ members: [member] })).toEqual({
      members: [{ ...member, role: "unknown" }],
    });
  });
});

// As the persister does, with a round trip through JSON.
const persist = (queryClient: QueryClient) =>
  JSON.parse(
    JSON.stringify(
      dehydrate(queryClient, { shouldDehydrateQuery: shouldPersistQuery }),
    ),
  );

const withQueryClient = (queryClient: QueryClient) => ({
  wrapper: ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  ),
});

describe("useInvitePreview", () => {
  test("never persists the invite's token", async () => {
    apiFetchMock.mockResolvedValue({ family: { id: "f1", name: "Sulaco" } });
    const queryClient = createTestQueryClient();

    const { result } = await renderHook(
      () => useInvitePreview("t0k3n"),
      withQueryClient(queryClient),
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(persist(queryClient).queries).toEqual([]);
  });
});

describe("useFamilies", () => {
  const render = (queryClient: QueryClient) =>
    renderHook(() => useFamilies(), withQueryClient(queryClient));

  test("persists a list with a family in it", async () => {
    apiFetchMock.mockResolvedValue({ families: [family] });
    const queryClient = createTestQueryClient();

    const { result } = await render(queryClient);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(persist(queryClient).queries).toHaveLength(1);
  });

  test("doesn't persist an empty list, also when it replaces a restored one", async () => {
    const earlierLaunch = createTestQueryClient();
    earlierLaunch.setQueryData(familyKeys.list(), { families: [family] });
    const queryClient = createTestQueryClient();
    hydrate(queryClient, persist(earlierLaunch));
    let answerRefetch = (_: { families: never[] }) => {};
    apiFetchMock.mockReturnValue(
      new Promise((resolve) => {
        answerRefetch = resolve;
      }),
    );

    const { result } = await render(queryClient);
    expect(result.current.data?.families).toHaveLength(1);

    await act(async () => answerRefetch({ families: [] }));
    expect(result.current.data?.families).toEqual([]);

    expect(persist(queryClient).queries).toEqual([]);
  });
});
