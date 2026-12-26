import { onlineManager } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react-native";
import type { ReactNode } from "react";

import { apiFetch } from "@/api/client";
import { ApiError, NetworkError } from "@/api/errors";
import { createTestQueryClient, renderWithQueryClient } from "@/api/test-utils";
import {
  ActiveFamilyProvider,
  useHasFamily,
} from "@/features/families/active-family";
import { familyKeys } from "@/features/families/api";
import { FamilyScreen } from "@/features/families/family-screen";
import { useSession } from "@/features/session/session-provider";
import { SnackbarProvider } from "@/ui/snackbar";
import { TestPaperProvider } from "@/ui/test-utils";

jest.mock("@/api/client");
jest.mock("@/features/session/session-provider", () => ({
  useSession: jest.fn(),
}));

const mockRouter = { push: jest.fn() };
jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  useIsFocused: () => true,
  useRouter: () => mockRouter,
}));

const apiFetchMock = jest.mocked(apiFetch);

const ellen = {
  id: "u1",
  name: "Ellen",
  role: "admin",
  joinedAt: "2026-12-01T10:00:00Z",
};
const dallas = {
  id: "u2",
  name: "Dallas",
  role: "member",
  joinedAt: "2026-12-02T10:00:00Z",
};

const kane = {
  id: "u3",
  name: "Kane",
  role: "admin",
  joinedAt: "2026-12-03T10:00:00Z",
};

type MemberRequest = {
  method: string | undefined;
  memberId: string;
  succeed: () => void;
  fail: (error?: Error) => void;
};

// An API that keeps the family's name and the members. Each PATCH
// and DELETE waits until the test answers it.
let savedName: string;
let role: string;
let members: (typeof ellen)[];
let listMembers: jest.Mock;
let patches: { name: string; succeed: () => void; fail: () => void }[];
let memberRequests: MemberRequest[];
let familyDeletes: { succeed: () => void; fail: (error: Error) => void }[];
let isDeleted: boolean;

const answerMemberRequest = (
  memberId: string,
  options: { method?: string; body?: unknown } | undefined,
) =>
  new Promise((resolve, reject) => {
    memberRequests.push({
      method: options?.method,
      memberId,
      succeed: () => {
        if (options?.method === "DELETE") {
          members = members.filter(({ id }) => id !== memberId);
          resolve(undefined);
          return;
        }
        const { role: newRole } = options?.body as { role: string };
        members = members.map((member) =>
          member.id === memberId ? { ...member, role: newRole } : member,
        );
        resolve({ member: members.find(({ id }) => id === memberId) });
      },
      fail: (error = new ApiError(500, "internal", "Internal error")) =>
        reject(error),
    });
  });

beforeEach(() => {
  jest.mocked(useSession).mockReturnValue({
    status: "signedIn",
    signIn: jest.fn(),
    signOut: jest.fn(),
  });
  savedName = "Ripley's family";
  role = "admin";
  members = [ellen, dallas];
  patches = [];
  memberRequests = [];
  familyDeletes = [];
  isDeleted = false;
  listMembers = jest.fn(() => Promise.resolve({ members }));
  apiFetchMock.mockImplementation((path, _schema, options) => {
    if (path === "/me") {
      return Promise.resolve({ user: { id: "u1", name: "Ellen" } });
    }
    if (path === "/families") {
      const isMember = !isDeleted && members.some(({ id }) => id === "u1");
      return Promise.resolve({
        families: isMember ? [{ id: "f1", name: savedName, role }] : [],
      });
    }
    if (path === "/families/f1" && options?.method === "DELETE") {
      return new Promise((resolve, reject) => {
        familyDeletes.push({
          succeed: () => {
            isDeleted = true;
            resolve(undefined);
          },
          fail: reject,
        });
      });
    }
    if (path === "/families/f1/members") {
      return listMembers();
    }
    const memberId = /^\/families\/f1\/members\/(\w+)$/.exec(path)?.[1];
    if (memberId !== undefined) {
      return answerMemberRequest(memberId, options);
    }
    const { name } = options?.body as { name: string };
    return new Promise((resolve, reject) => {
      patches.push({
        name,
        succeed: () => {
          savedName = name;
          resolve({ family: { id: "f1", name, role } });
        },
        fail: () => reject(new ApiError(500, "internal", "Internal error")),
      });
    });
  });
});

afterEach(() => {
  apiFetchMock.mockReset();
  onlineManager.setOnline(true);
});

// As the route guard does, the screen opens only once there's a family.
const BehindFamilyGuard = ({ children }: { children: ReactNode }) =>
  useHasFamily() ? children : null;

const renderScreen = (queryClient = createTestQueryClient()) =>
  renderWithQueryClient(
    <TestPaperProvider>
      <SnackbarProvider>
        <ActiveFamilyProvider>
          <BehindFamilyGuard>
            <FamilyScreen />
          </BehindFamilyGuard>
        </ActiveFamilyProvider>
      </SnackbarProvider>
    </TestPaperProvider>,
    queryClient,
  );

const press = (name: string) =>
  fireEvent.press(screen.getByRole("button", { name }));

describe("FamilyScreen", () => {
  test("lists the members with their roles, marking you", async () => {
    await renderScreen();

    expect(await screen.findByText("Ellen (you)")).toBeOnTheScreen();
    expect(screen.getByText("Ripley's family")).toBeOnTheScreen();
    expect(screen.getByText("Members")).toBeOnTheScreen();
    expect(screen.getByText("Admin")).toBeOnTheScreen();
    expect(screen.getByText("Dallas")).toBeOnTheScreen();
    expect(screen.getByText("Member")).toBeOnTheScreen();
  });

  test("shows no role for one the app doesn't know", async () => {
    listMembers.mockResolvedValue({
      members: [{ ...dallas, role: "unknown" }],
    });
    await renderScreen();

    expect(await screen.findByText("Dallas")).toBeOnTheScreen();
    expect(screen.queryByText("Member")).toBeNull();
    expect(screen.queryByText("Admin")).toBeNull();
  });

  test("offers renaming only to admins", async () => {
    role = "member";
    await renderScreen();
    await screen.findByText("Ellen (you)");

    expect(screen.queryByRole("button", { name: "Rename family" })).toBeNull();
  });

  test("opens inviting a member for an admin", async () => {
    await renderScreen();
    await screen.findByText("Dallas");

    await fireEvent.press(screen.getByText("Invite a member"));

    expect(mockRouter.push).toHaveBeenCalledWith("/invite");
  });

  test("doesn't offer inviting to a member", async () => {
    role = "member";
    await renderScreen();
    await screen.findByText("Dallas");

    expect(screen.queryByText("Invite a member")).toBeNull();
  });

  test("shows loading below the name until the members load", async () => {
    listMembers.mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(await screen.findByText("Ripley's family")).toBeOnTheScreen();
    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("says so when offline with no members cached", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(familyKeys.list(), {
      families: [{ id: "f1", name: savedName, role }],
    });
    onlineManager.setOnline(false);

    await renderScreen(queryClient);

    expect(screen.getByText("Ripley's family")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "You're offline. This will load once you're back online.",
      ),
    ).toBeOnTheScreen();
  });

  test("shows an error when loading fails, and Retry loads again", async () => {
    listMembers.mockRejectedValueOnce(new NetworkError("no response"));
    await renderScreen();
    await screen.findByText(/Couldn't connect/);

    await press("Retry");

    expect(await screen.findByText("Ellen (you)")).toBeOnTheScreen();
  });

  test("refreshes the name and the members when pulled down", async () => {
    await renderScreen();
    await screen.findByText("Ellen (you)");
    savedName = "Nostromo";
    listMembers.mockResolvedValue({ members: [ellen] });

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
    await renderScreen();

    await rename("Nostromo");

    expect(await screen.findByText("Nostromo")).toBeOnTheScreen();
    expect(patches.map(({ name }) => name)).toEqual(["Nostromo"]);

    await act(async () => patches[0].succeed());

    expect(screen.getByText("Nostromo")).toBeOnTheScreen();
    expect(screen.queryByText("Couldn't rename the family.")).toBeNull();
  });

  test("restores the name when saving fails, and Retry saves it again", async () => {
    await renderScreen();
    await rename("Nostromo");
    await screen.findByText("Nostromo");

    await act(async () => patches[0].fail());

    expect(screen.getByText("Ripley's family")).toBeOnTheScreen();
    expect(screen.getByText("Couldn't rename the family.")).toBeOnTheScreen();

    await press("Retry");

    expect(await screen.findByText("Nostromo")).toBeOnTheScreen();
    expect(patches[1].name).toBe("Nostromo");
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
    role = "member";
    await renderScreen();
    await screen.findByText("Dallas");

    expect(
      screen.queryByRole("button", { name: "Options for Dallas" }),
    ).toBeNull();
  });

  test("offers an admin to change someone else's role or remove them", async () => {
    await renderScreen();

    await openMenu("Dallas");

    expect(screen.getByText("Make admin")).toBeOnTheScreen();
    expect(screen.getByText("Remove from family")).toBeOnTheScreen();
  });

  test("offers removing the admin role from another admin", async () => {
    members = [ellen, kane];
    await renderScreen();

    await openMenu("Kane");

    expect(screen.getByText("Remove admin role")).toBeOnTheScreen();
    expect(screen.queryByText("Make admin")).toBeNull();
  });

  test("isn't offered until you're known, as your own row can't be told apart", async () => {
    const me = jest.fn(() => new Promise(() => {}));
    const fetchApi = apiFetchMock.getMockImplementation();
    apiFetchMock.mockImplementation((path, schema, options) =>
      path === "/me" ? me() : fetchApi!(path, schema, options),
    );
    await renderScreen();
    await screen.findByText("Dallas");

    expect(me).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Options for/ })).toBeNull();
  });

  test("isn't on your own row, also with another admin", async () => {
    members = [ellen, kane];
    await renderScreen();
    await screen.findByText("Ellen (you)");

    expect(
      screen.queryByRole("button", { name: "Options for Ellen" }),
    ).toBeNull();
  });
});

describe("changing someone else's role", () => {
  test("shows at once and keeps it when saved", async () => {
    await renderScreen();
    await openMenu("Dallas");

    await choose("Make admin");

    expect(screen.getAllByText("Admin")).toHaveLength(2);
    expect(memberRequests).toMatchObject([
      { method: "PATCH", memberId: "u2" },
    ]);

    await act(async () => memberRequests[0].succeed());

    expect(screen.getAllByText("Admin")).toHaveLength(2);
    expect(screen.queryByText("Couldn't change the role.")).toBeNull();
  });

  test("is undone when saving fails, and Retry saves it again", async () => {
    await renderScreen();
    await openMenu("Dallas");
    await choose("Make admin");

    await act(async () => memberRequests[0].fail());

    expect(screen.getAllByText("Admin")).toHaveLength(1);
    expect(screen.getByText("Couldn't change the role.")).toBeOnTheScreen();

    await press("Retry");

    await waitFor(() => expect(screen.getAllByText("Admin")).toHaveLength(2));
    expect(memberRequests).toHaveLength(2);
  });
});

describe("removing a member", () => {
  test("asks first, then removes them at once", async () => {
    await renderScreen();
    await openMenu("Dallas");

    await choose("Remove from family");

    expect(screen.getByText("Remove Dallas?")).toBeOnTheScreen();
    expect(memberRequests).toHaveLength(0);

    await press("Remove");

    expect(screen.queryByText("Dallas")).toBeNull();
    expect(screen.queryByText("Remove Dallas?")).toBeNull();
    expect(memberRequests).toMatchObject([
      { method: "DELETE", memberId: "u2" },
    ]);

    await act(async () => memberRequests[0].succeed());

    expect(screen.queryByText("Dallas")).toBeNull();
  });

  test("counts a 404 as done, as an earlier attempt removed them", async () => {
    await renderScreen();
    await openMenu("Dallas");
    await choose("Remove from family");
    await press("Remove");

    members = [ellen];
    await act(async () =>
      memberRequests[0].fail(new ApiError(404, "not_found", "Not found")),
    );

    expect(screen.queryByText("Dallas")).toBeNull();
    expect(screen.queryByText("Couldn't remove the member.")).toBeNull();
  });
});

const cachedFamilies = (queryClient: ReturnType<typeof createTestQueryClient>) =>
  queryClient.getQueryData<{ families: unknown[] }>(familyKeys.list())
    ?.families;

describe("leaving the family", () => {
  test("isn't offered to the sole member, who can delete it instead", async () => {
    members = [ellen];
    await renderScreen();
    await screen.findByText("Ellen (you)");

    expect(screen.queryByText("Leave family")).toBeNull();
    expect(screen.getByText("Delete family")).toBeOnTheScreen();
  });

  test("isn't offered until the members load", async () => {
    listMembers.mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(await screen.findByText("Delete family")).toBeOnTheScreen();
    expect(screen.queryByText("Leave family")).toBeNull();
  });

  test("tells the sole admin to make someone else an admin first", async () => {
    await renderScreen();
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
    expect(memberRequests).toHaveLength(0);
  });

  test("asks first, waits for the server, then closes the family", async () => {
    members = [ellen, kane];
    const queryClient = createTestQueryClient();
    await renderScreen(queryClient);
    await screen.findByText("Kane");

    await choose("Leave family");
    expect(
      await screen.findByText("Leave Ripley's family?"),
    ).toBeOnTheScreen();

    await press("Leave");

    expect(memberRequests).toMatchObject([
      { method: "DELETE", memberId: "u1" },
    ]);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled(),
    );
    expect(screen.getByText("Ripley's family")).toBeOnTheScreen();

    await act(async () => memberRequests[0].succeed());

    await waitFor(() => expect(screen.queryByText("Kane")).toBeNull());
    expect(cachedFamilies(queryClient)).toEqual([]);
  });

  test("keeps the dialog open with a message when leaving fails", async () => {
    members = [ellen, kane];
    await renderScreen();
    await screen.findByText("Kane");
    await choose("Leave family");
    await press("Leave");

    await act(async () =>
      memberRequests[0].fail(
        new ApiError(409, "sole_admin", "A family must keep an admin"),
      ),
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
    const queryClient = createTestQueryClient();
    await renderScreen(queryClient);
    await screen.findByText("Kane");
    await choose("Leave family");
    await press("Leave");

    await act(async () =>
      memberRequests[0].fail(new ApiError(404, "not_found", "Not found")),
    );

    await waitFor(() => expect(screen.queryByText("Kane")).toBeNull());
    expect(cachedFamilies(queryClient)).toEqual([]);
  });
});

describe("deleting the family", () => {
  test("isn't offered to a member", async () => {
    role = "member";
    await renderScreen();

    expect(await screen.findByText("Leave family")).toBeOnTheScreen();
    expect(screen.queryByText("Delete family")).toBeNull();
  });

  test("asks first, naming the family, then closes it once deleted", async () => {
    const queryClient = createTestQueryClient();
    await renderScreen(queryClient);
    await screen.findByText("Dallas");

    await choose("Delete family");
    expect(
      await screen.findByText("Delete Ripley's family?"),
    ).toBeOnTheScreen();
    expect(familyDeletes).toHaveLength(0);

    await press("Delete");

    expect(familyDeletes).toHaveLength(1);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled(),
    );

    await act(async () => familyDeletes[0].succeed());

    await waitFor(() => expect(screen.queryByText("Dallas")).toBeNull());
    expect(cachedFamilies(queryClient)).toEqual([]);
  });

  test("counts a 404 as done, as an earlier attempt deleted it", async () => {
    await renderScreen();
    await screen.findByText("Dallas");
    await choose("Delete family");
    await press("Delete");

    await act(async () =>
      familyDeletes[0].fail(new ApiError(404, "not_found", "Not found")),
    );

    await waitFor(() => expect(screen.queryByText("Dallas")).toBeNull());
  });

  test("shows a failure in the dialog, and forgets it once closed", async () => {
    await renderScreen();
    await screen.findByText("Dallas");
    await choose("Delete family");
    await press("Delete");

    await act(async () =>
      familyDeletes[0].fail(new NetworkError("no response")),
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
