import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";

import { apiFetch } from "@/api/client";
import { NetworkError } from "@/api/errors";
import { createTestQueryClient, renderWithQueryClient } from "@/api/test-utils";
import { familyKeys } from "@/features/families/api";
import { CreateFamilyScreen } from "@/features/families/create-family-screen";

jest.mock("@/api/client");
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ status: "signedIn", signOut: jest.fn() }),
}));

let mockUuidCount = 0;
jest.mock("expo-crypto", () => ({
  randomUUID: () => `uuid-${++mockUuidCount}`,
}));

type NewFamily = { id: string; name: string };

const listFamilies = jest.fn();
let answerMe: (userName: string) => void;
// Each POST waits until the test answers it.
let posts: {
  body: NewFamily;
  succeed: () => void;
  fail: () => void;
}[];

beforeEach(() => {
  const me = new Promise((resolve) => {
    answerMe = (name) => resolve({ user: { id: "u1", name } });
  });
  posts = [];
  listFamilies.mockResolvedValue({ families: [] });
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
});

const nameField = () => screen.getByLabelText("Family name");
const createButton = () => screen.getByRole("button", { name: "Create family" });

const submit = async (name: string) => {
  await fireEvent.changeText(nameField(), name);
  await fireEvent.press(createButton());
};

const renderScreen = (queryClient = createTestQueryClient()) =>
  renderWithQueryClient(<CreateFamilyScreen />, queryClient);

describe("CreateFamilyScreen", () => {
  test("suggests a name from the user's first name", async () => {
    await renderScreen();
    await act(async () => answerMe("Ellen Ripley"));

    expect(nameField()).toHaveDisplayValue("Ellen's family");
    await fireEvent.press(createButton());
    expect(posts.map(({ body }) => body.name)).toEqual(["Ellen's family"]);
  });

  test("starts empty without the user's name, and suggests one once it's known", async () => {
    await renderScreen();
    expect(nameField()).toHaveDisplayValue("");
    expect(createButton()).toBeDisabled();

    await act(async () => answerMe("Ellen Ripley"));

    expect(
      await screen.findByDisplayValue("Ellen's family"),
    ).toBeOnTheScreen();
  });

  test("never replaces what was typed, not even when it was cleared", async () => {
    await renderScreen();
    await fireEvent.changeText(nameField(), "Nostromo");
    await fireEvent.changeText(nameField(), "");

    await act(async () => answerMe("Ellen Ripley"));
    await screen.findByText("Signed in as Ellen Ripley");

    expect(nameField()).toHaveDisplayValue("");
  });

  test("adds the family, with a trimmed name, once the server has created it", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(familyKeys.list(), { families: [] });
    await renderScreen(queryClient);

    await submit("  Nostromo ");

    expect(posts.map(({ body }) => body.name)).toEqual(["Nostromo"]);
    expect(queryClient.getQueryData(familyKeys.list())).toEqual({
      families: [],
    });

    await act(async () => posts[0].succeed());

    expect(queryClient.getQueryData(familyKeys.list())).toEqual({
      families: [{ ...posts[0].body, role: "admin" }],
    });
  });

  test("can't create before a new answer says there's no family, even with a fresh list", async () => {
    let answerFamilies: () => void = () => undefined;
    listFamilies.mockReturnValue(
      new Promise((resolve) => {
        answerFamilies = () => resolve({ families: [] });
      }),
    );
    const queryClient = createTestQueryClient();
    queryClient.setQueryDefaults(familyKeys.list(), { staleTime: Infinity });
    queryClient.setQueryData(familyKeys.list(), { families: [] });
    await renderScreen(queryClient);

    await fireEvent.changeText(nameField(), "Nostromo");
    expect(createButton()).toBeDisabled();
    await fireEvent(nameField(), "submitEditing");
    expect(posts).toHaveLength(0);

    await act(async () => answerFamilies());

    await waitFor(() => expect(createButton()).toBeEnabled());
  });

  test("can't be submitted again while the family is being created", async () => {
    await renderScreen();

    await submit("Nostromo");

    await waitFor(() => expect(createButton()).toBeDisabled());
    await fireEvent.press(createButton());
    expect(posts).toHaveLength(1);
  });

  test("keeps the name when creating fails, and tries again with the same id", async () => {
    await renderScreen();
    await submit("Nostromo");

    await act(async () => posts[0].fail());

    expect(await screen.findByText(/Couldn't connect/)).toBeOnTheScreen();
    expect(nameField()).toHaveDisplayValue("Nostromo");

    await waitFor(() => expect(createButton()).toBeEnabled());
    await fireEvent.press(createButton());

    expect(posts[1].body).toEqual(posts[0].body);
    await waitFor(() =>
      expect(screen.queryByText(/Couldn't connect/)).toBeNull(),
    );
  });
});
