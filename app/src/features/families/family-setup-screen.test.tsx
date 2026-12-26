import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";

import { apiFetch } from "@/api/client";
import { NetworkError } from "@/api/errors";
import { createTestQueryClient, renderWithQueryClient } from "@/api/test-utils";
import { familyKeys } from "@/features/families/api";
import { FamilySetupScreen } from "@/features/families/family-setup-screen";
import { useSession } from "@/features/session/session-provider";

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

let mockUuidCount = 0;
jest.mock("expo-crypto", () => ({
  randomUUID: () => `uuid-${++mockUuidCount}`,
}));

type NewFamily = { id: string; name: string };

const signOut = jest.fn();
const listFamilies = jest.fn();

// Each POST waits until the test answers it, and so does GET /me.
let posts: {
  body: NewFamily;
  succeed: () => void;
  fail: () => void;
}[];
let answerMe: (userName: string) => void;
let failMe: () => void;

beforeEach(() => {
  jest
    .mocked(useSession)
    .mockReturnValue({ status: "signedIn", signIn: jest.fn(), signOut });
  listFamilies.mockResolvedValue({ families: [] });
  posts = [];
  const me = new Promise((resolve, reject) => {
    answerMe = (name) => resolve({ user: { id: "u1", name } });
    failMe = () => reject(new NetworkError("no response"));
  });
  jest.mocked(apiFetch).mockImplementation((path, _schema, options) => {
    if (path === "/me") {
      return me;
    }
    if (options?.method !== "POST") {
      return listFamilies();
    }
    const body = options.body as NewFamily;
    return new Promise((resolve, reject) => {
      posts.push({
        body,
        succeed: () => resolve({ family: { ...body, role: "admin" } }),
        fail: () => reject(new NetworkError("no response")),
      });
    });
  });
});

afterEach(() => {
  jest.mocked(apiFetch).mockReset();
  listFamilies.mockReset();
  signOut.mockReset();
  mockRouter.push.mockReset();
  onlineManager.setOnline(true);
});

const nameField = () => screen.getByLabelText("Family name");
const createButton = () => screen.getByRole("button", { name: "Create family" });

const renderForm = async (queryClient = createTestQueryClient()) => {
  await renderWithQueryClient(<FamilySetupScreen />, queryClient);
  await screen.findByText("Let's set up your family");
};

describe("FamilySetupScreen", () => {
  test("shows loading, not the form, until the families are known", async () => {
    listFamilies.mockReturnValue(new Promise(() => {}));

    await renderWithQueryClient(<FamilySetupScreen />);

    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Family name")).toBeNull();
  });

  test("shows an error, not the form, when loading fails, and Retry loads again", async () => {
    listFamilies.mockRejectedValueOnce(new NetworkError("no response"));

    await renderWithQueryClient(<FamilySetupScreen />);

    const retry = await screen.findByRole("button", { name: "Retry" });
    expect(screen.queryByLabelText("Family name")).toBeNull();

    await fireEvent.press(retry);

    expect(await screen.findByLabelText("Family name")).toBeOnTheScreen();
  });

  test("says it's offline, and loads once back online", async () => {
    onlineManager.setOnline(false);

    await renderWithQueryClient(<FamilySetupScreen />);

    expect(screen.getByText(/You're offline/)).toBeOnTheScreen();
    expect(screen.queryByLabelText("Family name")).toBeNull();

    await act(() => onlineManager.setOnline(true));

    expect(await screen.findByLabelText("Family name")).toBeOnTheScreen();
  });

  test("offers sign-out and shows the banner, also before the families are known", async () => {
    listFamilies.mockReturnValue(new Promise(() => {}));

    await renderWithQueryClient(
      <FamilySetupScreen banner={<Text>Update available</Text>} />,
    );
    await act(async () => answerMe("Ellen Ripley"));

    expect(screen.getByText("Update available")).toBeOnTheScreen();
    expect(
      await screen.findByText("Signed in as Ellen Ripley"),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));

    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

describe("joining with an invite", () => {
  const joinButton = () =>
    screen.getByRole("button", { name: "Join with an invite" });

  test("opens its own screen", async () => {
    await renderForm();

    await fireEvent.press(joinButton());

    expect(mockRouter.push).toHaveBeenCalledWith("/join-with-invite");
  });

  test("isn't possible while a family is being created", async () => {
    await renderForm();
    await fireEvent.changeText(nameField(), "Nostromo");

    await fireEvent.press(createButton());

    await waitFor(() => expect(joinButton()).toBeDisabled());
  });
});

describe("creating a family", () => {
  test("suggests a name from the user's first name", async () => {
    await renderForm();

    await act(async () => answerMe("Ellen Ripley"));

    expect(
      await screen.findByDisplayValue("Ellen's family"),
    ).toBeOnTheScreen();
  });

  test("leaves the name empty when the user's name isn't available", async () => {
    await renderForm();

    await act(async () => failMe());

    expect(nameField()).toHaveDisplayValue("");
    expect(createButton()).toBeDisabled();
  });

  test("never replaces what was typed, not even when it was cleared", async () => {
    await renderForm();
    await fireEvent.changeText(nameField(), "Nostromo");
    await fireEvent.changeText(nameField(), "");

    await act(async () => answerMe("Ellen Ripley"));
    await screen.findByText("Signed in as Ellen Ripley");

    expect(nameField()).toHaveDisplayValue("");
  });

  test("adds the family, with a trimmed name, once the server has created it", async () => {
    const queryClient = createTestQueryClient();
    await renderForm(queryClient);
    await fireEvent.changeText(nameField(), "  Nostromo ");

    await fireEvent.press(createButton());

    expect(posts.map(({ body }) => body.name)).toEqual(["Nostromo"]);
    expect(queryClient.getQueryData(familyKeys.list())).toEqual({
      families: [],
    });

    await act(async () => posts[0].succeed());

    expect(queryClient.getQueryData(familyKeys.list())).toEqual({
      families: [{ ...posts[0].body, role: "admin" }],
    });
  });

  test("can't be submitted again while the family is being created", async () => {
    await renderForm();
    await fireEvent.changeText(nameField(), "Nostromo");
    await fireEvent.press(createButton());

    await waitFor(() => expect(createButton()).toBeDisabled());
    await fireEvent.press(createButton());

    expect(posts).toHaveLength(1);
  });

  test("keeps the name when creating fails, and tries again with the same id", async () => {
    await renderForm();
    await fireEvent.changeText(nameField(), "Nostromo");
    await fireEvent.press(createButton());

    await act(async () => posts[0].fail());

    expect(
      await screen.findByText(
        "Couldn't connect. Check your connection and try again.",
      ),
    ).toBeOnTheScreen();
    expect(nameField()).toHaveDisplayValue("Nostromo");

    await fireEvent.press(createButton());

    expect(posts[1].body).toEqual(posts[0].body);
    await waitFor(() =>
      expect(screen.queryByText(/Couldn't connect/)).toBeNull(),
    );
  });
});
