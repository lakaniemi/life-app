import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";

import { ApiError } from "@/api/errors";
import {
  asMember,
  changeDallasRole,
  choose,
  ellen,
  kane,
  mockFamilyApi,
  removeDallas,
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

const openMenu = async (name: string) => {
  await fireEvent.press(
    await screen.findByRole("button", { name: `Options for ${name}` }),
  );
};

describe("the member menu", () => {
  test("isn't offered to a member", async () => {
    asMember();
    await renderFamily();
    await screen.findByText("Dallas");

    expect(
      screen.queryByRole("button", { name: "Options for Dallas" }),
    ).toBeNull();
  });

  test("offers an admin to change someone else's role or remove them", async () => {
    await renderFamily();

    await openMenu("Dallas");

    expect(screen.getByText("Make admin")).toBeOnTheScreen();
    expect(screen.getByText("Remove from family")).toBeOnTheScreen();
  });

  test("offers removing the admin role from another admin", async () => {
    setMembers([ellen, kane]);
    await renderFamily();

    await openMenu("Kane");

    expect(screen.getByText("Remove admin role")).toBeOnTheScreen();
    expect(screen.queryByText("Make admin")).toBeNull();
  });

  test("isn't offered until you're known, as your own row can't be told apart", async () => {
    api.on("GET /me", never);
    await renderFamily();
    await screen.findByText("Dallas");

    expect(api.requests("GET /me")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Options for/ })).toBeNull();
  });

  test("isn't on your own row, also with another admin", async () => {
    setMembers([ellen, kane]);
    await renderFamily();
    await screen.findByText("Ellen (you)");

    expect(
      screen.queryByRole("button", { name: "Options for Ellen" }),
    ).toBeNull();
  });
});

describe("changing someone else's role", () => {
  test("shows at once and keeps it when saved", async () => {
    await renderFamily();
    await openMenu("Dallas");

    await choose("Make admin");

    expect(screen.getAllByText("Admin")).toHaveLength(2);
    expect(api.requests(changeDallasRole)).toEqual([
      { body: { role: "admin" } },
    ]);

    await act(() => {
      api.nextPending(changeDallasRole).succeed();
    });

    expect(screen.getAllByText("Admin")).toHaveLength(2);
    expect(screen.queryByText("Couldn't change the role.")).toBeNull();
  });

  test("is undone when saving fails, and Retry saves it again", async () => {
    await renderFamily();
    await openMenu("Dallas");
    await choose("Make admin");

    await act(() => {
      api.nextPending(changeDallasRole).fail();
    });

    expect(screen.getAllByText("Admin")).toHaveLength(1);
    expect(screen.getByText("Couldn't change the role.")).toBeOnTheScreen();

    await press("Retry");

    await waitFor(() => {
      expect(screen.getAllByText("Admin")).toHaveLength(2);
    });
    expect(api.requests(changeDallasRole)).toHaveLength(2);
  });
});

describe("removing a member", () => {
  test("asks first, then removes them at once", async () => {
    await renderFamily();
    await openMenu("Dallas");

    await choose("Remove from family");

    expect(screen.getByText("Remove Dallas?")).toBeOnTheScreen();
    expect(api.requests(removeDallas)).toHaveLength(0);

    await press("Remove");

    expect(screen.queryByText("Dallas")).toBeNull();
    expect(screen.queryByText("Remove Dallas?")).toBeNull();
    expect(api.requests(removeDallas)).toHaveLength(1);

    await act(() => {
      api.nextPending(removeDallas).succeed();
    });

    expect(screen.queryByText("Dallas")).toBeNull();
  });

  test("counts a 404 as done, as an earlier attempt removed them", async () => {
    await renderFamily();
    await openMenu("Dallas");
    await choose("Remove from family");
    await press("Remove");

    setMembers([ellen]);
    await act(() => {
      api
        .nextPending(removeDallas)
        .fail(new ApiError(404, "not_found", "Not found"));
    });

    expect(screen.queryByText("Dallas")).toBeNull();
    expect(screen.queryByText("Couldn't remove the member.")).toBeNull();
  });
});
