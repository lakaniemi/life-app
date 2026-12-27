import { onlineManager, type QueryClient } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react-native";
import type { ReactNode } from "react";

import { ApiError, NetworkError } from "@/api/errors";
import { createTestQueryClient } from "@/api/test-utils";
import {
  ActiveFamilyProvider,
  useHasFamily,
} from "@/features/families/active-family";
import {
  familyKeys,
  type Families,
  type Family,
  type Member,
} from "@/features/families/api";
import { FamilyScreen } from "@/features/families/family-screen";
import { family, member, user } from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import { mockRouter } from "@/testing/mock-router";
import { never } from "@/testing/promises";
import { press, renderScreen } from "@/testing/render-screen";

jest.mock("@/api/client");
jest.mock("expo-router", () =>
  jest.requireActual("@/testing/mock-router").mockExpoRouter(),
);
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ status: "signedIn" }),
}));

const ripleys = family({ name: "Ripley's family" });
const ellen = member({ id: "u1", name: "Ellen", role: "admin" });
const dallas = member({ id: "u2", name: "Dallas", role: "member" });
const kane = member({ id: "u3", name: "Kane", role: "admin" });

const renameFamily = "PATCH /families/f1";
const deleteFamily = "DELETE /families/f1";
const changeDallasRole = "PATCH /families/f1/members/u2";
const removeDallas = "DELETE /families/f1/members/u2";
const leaveFamily = "DELETE /families/f1/members/u1";

// An API that keeps Ellen's families and the family's members. Each change
// waits until the test answers it, and is saved when it succeeds.
let api: ReturnType<typeof mockApi>;
let families: Family[];
let members: Member[];

beforeEach(() => {
  families = [ripleys];
  members = [ellen, dallas];
  api = mockApi({
    "GET /me": () => ({ user: user({ id: "u1", name: "Ellen" }) }),
    "GET /families": () => ({ families }),
    "GET /families/f1/members": () => ({ members }),
    [renameFamily]: controlled(({ body }) => {
      families = [{ ...ripleys, ...(body as Pick<Family, "name">) }];
      return { family: families[0] };
    }),
    [deleteFamily]: controlled(() => {
      families = [];
    }),
    [changeDallasRole]: controlled(({ body }) => {
      const changed = { ...dallas, ...(body as Pick<Member, "role">) };
      members = [ellen, changed];
      return { member: changed };
    }),
    [removeDallas]: controlled(() => {
      members = [ellen];
    }),
    [leaveFamily]: controlled(() => {
      families = [];
    }),
  });
});

afterEach(() => {
  onlineManager.setOnline(true);
});

// As the route guard does, the screen opens only once there's a family.
const BehindFamilyGuard = ({ children }: { children: ReactNode }) =>
  useHasFamily() ? children : null;

const renderFamily = (queryClient?: QueryClient) =>
  renderScreen(
    <ActiveFamilyProvider>
      <BehindFamilyGuard>
        <FamilyScreen />
      </BehindFamilyGuard>
    </ActiveFamilyProvider>,
    { queryClient },
  );

const asMember = () => {
  families = [{ ...ripleys, role: "member" }];
};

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
    members = [{ ...dallas, role: "unknown" }];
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
    queryClient.setQueryData<Families>(familyKeys.list(), { families });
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
    families = [{ ...ripleys, name: "Nostromo" }];
    members = [ellen];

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

const openMenu = async (name: string) => {
  await fireEvent.press(
    await screen.findByRole("button", { name: `Options for ${name}` }),
  );
};

const choose = (item: string) => fireEvent.press(screen.getByText(item));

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
    members = [ellen, kane];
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
    members = [ellen, kane];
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

    await act(async () => api.pending(changeDallasRole)[0].succeed());

    expect(screen.getAllByText("Admin")).toHaveLength(2);
    expect(screen.queryByText("Couldn't change the role.")).toBeNull();
  });

  test("is undone when saving fails, and Retry saves it again", async () => {
    await renderFamily();
    await openMenu("Dallas");
    await choose("Make admin");

    await act(async () => api.pending(changeDallasRole)[0].fail());

    expect(screen.getAllByText("Admin")).toHaveLength(1);
    expect(screen.getByText("Couldn't change the role.")).toBeOnTheScreen();

    await press("Retry");

    await waitFor(() => expect(screen.getAllByText("Admin")).toHaveLength(2));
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

    await act(async () => api.pending(removeDallas)[0].succeed());

    expect(screen.queryByText("Dallas")).toBeNull();
  });

  test("counts a 404 as done, as an earlier attempt removed them", async () => {
    await renderFamily();
    await openMenu("Dallas");
    await choose("Remove from family");
    await press("Remove");

    members = [ellen];
    await act(async () =>
      api
        .pending(removeDallas)[0]
        .fail(new ApiError(404, "not_found", "Not found")),
    );

    expect(screen.queryByText("Dallas")).toBeNull();
    expect(screen.queryByText("Couldn't remove the member.")).toBeNull();
  });
});

const cachedFamilies = (queryClient: QueryClient) =>
  queryClient.getQueryData<Families>(familyKeys.list())?.families;

describe("leaving the family", () => {
  test("isn't offered to the sole member, who can delete it instead", async () => {
    members = [ellen];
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

    await waitFor(() =>
      expect(screen.queryByText("Make someone else an admin first")).toBeNull(),
    );
    expect(api.requests(leaveFamily)).toHaveLength(0);
  });

  test("asks first, waits for the server, then closes the family", async () => {
    members = [ellen, kane];
    const { queryClient } = await renderFamily();
    await screen.findByText("Kane");

    await choose("Leave family");
    expect(
      await screen.findByText("Leave Ripley's family?"),
    ).toBeOnTheScreen();

    await press("Leave");

    expect(api.requests(leaveFamily)).toHaveLength(1);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled(),
    );
    expect(screen.getByText("Ripley's family")).toBeOnTheScreen();

    await act(async () => api.pending(leaveFamily)[0].succeed());

    await waitFor(() => expect(screen.queryByText("Kane")).toBeNull());
    expect(cachedFamilies(queryClient)).toEqual([]);
  });

  test("keeps the dialog open with a message when leaving fails", async () => {
    members = [ellen, kane];
    await renderFamily();
    await screen.findByText("Kane");
    await choose("Leave family");
    await press("Leave");

    await act(async () =>
      api
        .pending(leaveFamily)[0]
        .fail(new ApiError(409, "sole_admin", "A family must keep an admin")),
    );

    expect(
      await screen.findByText(
        "You're now the family's only admin. Make someone else an admin first.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Leave Ripley's family?")).toBeOnTheScreen();
    expect(screen.getByText("Kane")).toBeOnTheScreen();
  });

  test("counts a 404 as done, as an earlier attempt left", async () => {
    members = [ellen, kane];
    const { queryClient } = await renderFamily();
    await screen.findByText("Kane");
    await choose("Leave family");
    await press("Leave");

    await act(async () =>
      api
        .pending(leaveFamily)[0]
        .fail(new ApiError(404, "not_found", "Not found")),
    );

    await waitFor(() => expect(screen.queryByText("Kane")).toBeNull());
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
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled(),
    );

    await act(async () => api.pending(deleteFamily)[0].succeed());

    await waitFor(() => expect(screen.queryByText("Dallas")).toBeNull());
    expect(cachedFamilies(queryClient)).toEqual([]);
  });

  test("counts a 404 as done, as an earlier attempt deleted it", async () => {
    await renderFamily();
    await screen.findByText("Dallas");
    await choose("Delete family");
    await press("Delete");

    await act(async () =>
      api
        .pending(deleteFamily)[0]
        .fail(new ApiError(404, "not_found", "Not found")),
    );

    await waitFor(() => expect(screen.queryByText("Dallas")).toBeNull());
  });

  test("shows a failure in the dialog, and forgets it once closed", async () => {
    await renderFamily();
    await screen.findByText("Dallas");
    await choose("Delete family");
    await press("Delete");

    await act(async () =>
      api.pending(deleteFamily)[0].fail(new NetworkError("no response")),
    );

    expect(await screen.findByText(/Couldn't connect/)).toBeOnTheScreen();
    expect(screen.getByText("Delete Ripley's family?")).toBeOnTheScreen();

    await press("Cancel");
    await waitFor(() =>
      expect(screen.queryByText("Delete Ripley's family?")).toBeNull(),
    );
    await choose("Delete family");

    expect(
      await screen.findByText("Delete Ripley's family?"),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Couldn't connect/)).toBeNull();
  });
});
