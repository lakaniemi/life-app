import type { QueryClient } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react-native";

import { ApiError, NetworkError } from "@/api/errors";
import { familyKeys, type Families } from "@/features/families/api";
import {
  asMember,
  choose,
  deleteFamily,
  ellen,
  kane,
  leaveFamily,
  mockFamilyApi,
  renderFamily,
  setMembers,
} from "@/features/families/test-utils";
import type * as MockRouter from "@/testing/mock-router";
import { never } from "@/testing/promises";
import { press } from "@/testing/render-screen";

jest.mock("@/api/client");
jest.mock("expo-router", () =>
  jest
    .requireActual<typeof MockRouter>("@/testing/mock-router")
    .mockExpoRouter(),
);
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ status: "signedIn" }),
}));

let api: ReturnType<typeof mockFamilyApi>;

beforeEach(() => {
  api = mockFamilyApi();
});

const cachedFamilies = (queryClient: QueryClient) =>
  queryClient.getQueryData<Families>(familyKeys.list())?.families;

describe("leaving the family", () => {
  test("isn't offered to the sole member, who can delete it instead", async () => {
    setMembers([ellen]);
    await renderFamily();
    await screen.findByText("Ellen (you)");

    expect(screen.queryByText("Leave family")).toBeNull();
    expect(screen.getByText("Delete family")).toBeOnTheScreen();
  });

  test("isn't offered until the members load", async () => {
    api.on("GET /families/f1/members", never);
    await renderFamily();

    expect(await screen.findByText("Delete family")).toBeOnTheScreen();
    expect(screen.queryByText("Leave family")).toBeNull();
  });

  test("tells the sole admin to make someone else an admin first", async () => {
    await renderFamily();
    await screen.findByText("Dallas");

    await choose("Leave family");

    expect(
      await screen.findByText("Make someone else an admin first"),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Leave" })).toBeNull();

    await press("OK");

    await waitFor(() => {
      expect(screen.queryByText("Make someone else an admin first")).toBeNull();
    });
    expect(api.requests(leaveFamily)).toHaveLength(0);
  });

  test("asks first, waits for the server, then closes the family", async () => {
    setMembers([ellen, kane]);
    const { queryClient } = await renderFamily();
    await screen.findByText("Kane");

    await choose("Leave family");
    expect(await screen.findByText("Leave Ripley's family?")).toBeOnTheScreen();

    await press("Leave");

    expect(api.requests(leaveFamily)).toHaveLength(1);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    });
    expect(screen.getByText("Ripley's family")).toBeOnTheScreen();

    await act(() => {
      api.nextPending(leaveFamily).succeed();
    });

    await waitFor(() => {
      expect(screen.queryByText("Kane")).toBeNull();
    });
    expect(cachedFamilies(queryClient)).toEqual([]);
  });

  test("keeps the dialog open with a message when leaving fails", async () => {
    setMembers([ellen, kane]);
    await renderFamily();
    await screen.findByText("Kane");
    await choose("Leave family");
    await press("Leave");

    await act(() => {
      api
        .nextPending(leaveFamily)
        .fail(new ApiError(409, "sole_admin", "A family must keep an admin"));
    });

    expect(
      await screen.findByText(
        "You're now the family's only admin. Make someone else an admin first.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Leave Ripley's family?")).toBeOnTheScreen();
    expect(screen.getByText("Kane")).toBeOnTheScreen();
  });

  test("counts a 404 as done, as an earlier attempt left", async () => {
    setMembers([ellen, kane]);
    const { queryClient } = await renderFamily();
    await screen.findByText("Kane");
    await choose("Leave family");
    await press("Leave");

    await act(() => {
      api
        .nextPending(leaveFamily)
        .fail(new ApiError(404, "not_found", "Not found"));
    });

    await waitFor(() => {
      expect(screen.queryByText("Kane")).toBeNull();
    });
    expect(cachedFamilies(queryClient)).toEqual([]);
  });
});

describe("deleting the family", () => {
  test("isn't offered to a member", async () => {
    asMember();
    await renderFamily();

    expect(await screen.findByText("Leave family")).toBeOnTheScreen();
    expect(screen.queryByText("Delete family")).toBeNull();
  });

  test("asks first, naming the family, then closes it once deleted", async () => {
    const { queryClient } = await renderFamily();
    await screen.findByText("Dallas");

    await choose("Delete family");
    expect(
      await screen.findByText("Delete Ripley's family?"),
    ).toBeOnTheScreen();
    expect(api.requests(deleteFamily)).toHaveLength(0);

    await press("Delete");

    expect(api.requests(deleteFamily)).toHaveLength(1);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    });

    await act(() => {
      api.nextPending(deleteFamily).succeed();
    });

    await waitFor(() => {
      expect(screen.queryByText("Dallas")).toBeNull();
    });
    expect(cachedFamilies(queryClient)).toEqual([]);
  });

  test("counts a 404 as done, as an earlier attempt deleted it", async () => {
    await renderFamily();
    await screen.findByText("Dallas");
    await choose("Delete family");
    await press("Delete");

    await act(() => {
      api
        .nextPending(deleteFamily)
        .fail(new ApiError(404, "not_found", "Not found"));
    });

    await waitFor(() => {
      expect(screen.queryByText("Dallas")).toBeNull();
    });
  });

  test("shows a failure in the dialog, and forgets it once closed", async () => {
    await renderFamily();
    await screen.findByText("Dallas");
    await choose("Delete family");
    await press("Delete");

    await act(() => {
      api.nextPending(deleteFamily).fail(new NetworkError("no response"));
    });

    expect(await screen.findByText(/Couldn't connect/)).toBeOnTheScreen();
    expect(screen.getByText("Delete Ripley's family?")).toBeOnTheScreen();

    await press("Cancel");
    await waitFor(() => {
      expect(screen.queryByText("Delete Ripley's family?")).toBeNull();
    });
    await choose("Delete family");

    expect(
      await screen.findByText("Delete Ripley's family?"),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Couldn't connect/)).toBeNull();
  });
});
