import {
  dehydrate,
  hydrate,
  type DehydratedState,
  type QueryClient,
} from "@tanstack/react-query";
import { act, waitFor } from "@testing-library/react-native";

import { shouldPersistQuery } from "@/api/query-client";
import { createTestQueryClient } from "@/testing/query-client";
import {
  familiesSchema,
  familyKeys,
  membersSchema,
  useFamilies,
  useInvitePreview,
  useNewInvite,
} from "@/features/families/api";
import { familyFixture, memberFixture } from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import { renderHookWithProviders } from "@/testing/render-screen";

jest.mock("@/api/client");

let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  api = mockApi({
    "GET /families": () => ({ families: [familyFixture()] }),
    "GET /invites/t0k3n": () => ({ family: { id: "f2", name: "Sulaco" } }),
    "POST /families/f1/invites": () => ({ invite: { token: "t0k3n" } }),
  });
});

describe("familiesSchema", () => {
  test("parses a role the app doesn't know yet as unknown", () => {
    expect(
      familiesSchema.parse({
        families: [{ ...familyFixture(), role: "viewer" }],
      }),
    ).toEqual({ families: [familyFixture({ role: "unknown" })] });
  });
});

describe("membersSchema", () => {
  test("parses a role the app doesn't know yet as unknown", () => {
    expect(
      membersSchema.parse({
        members: [{ ...memberFixture(), role: "viewer" }],
      }),
    ).toEqual({ members: [memberFixture({ role: "unknown" })] });
  });
});

// As the persister does, with a round trip through JSON.
const persist = (queryClient: QueryClient) =>
  JSON.parse(
    JSON.stringify(
      dehydrate(queryClient, { shouldDehydrateQuery: shouldPersistQuery }),
    ),
  ) as DehydratedState;

describe("useInvitePreview", () => {
  test("never persists the invite's token", async () => {
    const { result, queryClient } = await renderHookWithProviders(() =>
      useInvitePreview("t0k3n"),
    );
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(persist(queryClient).queries).toEqual([]);
  });
});

describe("useNewInvite", () => {
  const createInvite = async (queryClient: QueryClient) => {
    const { result } = await renderHookWithProviders(() => useNewInvite("f1"), {
      queryClient,
    });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
  };

  test("never persists the invite's token", async () => {
    const queryClient = createTestQueryClient();

    await createInvite(queryClient);

    expect(persist(queryClient).queries).toEqual([]);
  });

  test("marks the members stale, as someone may join with it", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(familyKeys.members("f1"), { members: [] });

    await createInvite(queryClient);

    expect(
      queryClient.getQueryState(familyKeys.members("f1"))?.isInvalidated,
    ).toBe(true);
  });
});

describe("useFamilies", () => {
  test("persists a list with a family in it", async () => {
    const { result, queryClient } = await renderHookWithProviders(() =>
      useFamilies(),
    );
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(persist(queryClient).queries).toHaveLength(1);
  });

  test("doesn't persist an empty list, also when it replaces a restored one", async () => {
    const earlierLaunch = createTestQueryClient();
    earlierLaunch.setQueryData(familyKeys.list(), {
      families: [familyFixture()],
    });
    const queryClient = createTestQueryClient();
    hydrate(queryClient, persist(earlierLaunch));
    api.on(
      "GET /families",
      controlled(() => ({ families: [] })),
    );

    const { result } = await renderHookWithProviders(() => useFamilies(), {
      queryClient,
    });
    expect(result.current.data?.families).toHaveLength(1);

    await act(() => {
      api.nextPending("GET /families").succeed();
    });
    expect(result.current.data?.families).toEqual([]);

    expect(persist(queryClient).queries).toEqual([]);
  });
});
