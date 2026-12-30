import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";

import { NetworkError } from "@/api/errors";
import { createTestQueryClient } from "@/testing/query-client";
import { familyKeys } from "@/features/families/api";
import { CreateFamilyScreen } from "@/features/families/create-family-screen";
import { familyFixture, userFixture } from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import { renderScreen } from "@/testing/render-screen";

jest.mock("@/api/client");
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ status: "signedIn", signOut: jest.fn() }),
}));

let mockUuidCount = 0;
jest.mock("expo-crypto", () => ({
  randomUUID: () => `uuid-${++mockUuidCount}`,
}));

type NewFamily = { id: string; name: string };

// Ellen Ripley, without a family. The API answers with her name, and creates
// a family, when the test says so.
let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  api = mockApi({
    "GET /me": controlled(() => ({
      user: userFixture({ name: "Ellen Ripley" }),
    })),
    "GET /families": () => ({ families: [] }),
    "POST /families": controlled(({ body }) => ({
      family: familyFixture(body as NewFamily),
    })),
  });
});

const answerMe = () =>
  act(() => {
    api.nextPending("GET /me").succeed();
  });

const sentFamilies = () =>
  api.requests("POST /families").map(({ body }) => body as NewFamily);
const pendingCreate = () => api.nextPending("POST /families");

const nameField = () => screen.getByLabelText("Family name");
const createButton = () =>
  screen.getByRole("button", { name: "Create family" });

const submit = async (name: string) => {
  await fireEvent.changeText(nameField(), name);
  await fireEvent.press(createButton());
};

const renderCreateFamily = (queryClient = createTestQueryClient()) =>
  renderScreen(<CreateFamilyScreen />, { queryClient });

describe("CreateFamilyScreen", () => {
  test("suggests a name from the user's first name", async () => {
    await renderCreateFamily();
    await answerMe();

    expect(nameField()).toHaveDisplayValue("Ellen's family");
    await fireEvent.press(createButton());
    expect(sentFamilies().map(({ name }) => name)).toEqual(["Ellen's family"]);
  });

  test("starts empty without the user's name, and suggests one once it's known", async () => {
    await renderCreateFamily();
    expect(nameField()).toHaveDisplayValue("");
    expect(createButton()).toBeDisabled();

    await answerMe();

    expect(await screen.findByDisplayValue("Ellen's family")).toBeOnTheScreen();
  });

  test("never replaces what was typed, not even when it was cleared", async () => {
    await renderCreateFamily();
    await fireEvent.changeText(nameField(), "Nostromo");
    await fireEvent.changeText(nameField(), "");

    await answerMe();
    await screen.findByText(/^Signed in as/);

    expect(nameField()).toHaveDisplayValue("");
  });

  test("adds the family, with a trimmed name, once the server has created it", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(familyKeys.list(), { families: [] });
    await renderCreateFamily(queryClient);

    await submit("  Nostromo ");

    expect(sentFamilies().map(({ name }) => name)).toEqual(["Nostromo"]);
    expect(queryClient.getQueryData(familyKeys.list())).toEqual({
      families: [],
    });

    await act(() => {
      pendingCreate().succeed();
    });

    expect(queryClient.getQueryData(familyKeys.list())).toEqual({
      families: [familyFixture(sentFamilies()[0])],
    });
  });

  test("can't create before a new answer says there's no family, even with a fresh list", async () => {
    api.on(
      "GET /families",
      controlled(() => ({ families: [] })),
    );
    const queryClient = createTestQueryClient();
    queryClient.setQueryDefaults(familyKeys.list(), { staleTime: Infinity });
    queryClient.setQueryData(familyKeys.list(), { families: [] });
    await renderCreateFamily(queryClient);

    await fireEvent.changeText(nameField(), "Nostromo");
    expect(createButton()).toBeDisabled();
    await fireEvent(nameField(), "submitEditing");
    expect(sentFamilies()).toHaveLength(0);

    await act(() => {
      api.nextPending("GET /families").succeed();
    });

    await waitFor(() => {
      expect(createButton()).toBeEnabled();
    });
  });

  test("can't be submitted again while the family is being created", async () => {
    await renderCreateFamily();

    await submit("Nostromo");

    await waitFor(() => {
      expect(createButton()).toBeDisabled();
    });
    await fireEvent.press(createButton());
    expect(sentFamilies()).toHaveLength(1);
  });

  test("keeps the name when creating fails, and tries again with the same id", async () => {
    await renderCreateFamily();
    await submit("Nostromo");

    await act(() => {
      pendingCreate().fail(new NetworkError("no response"));
    });

    expect(await screen.findByText(/Couldn't connect/)).toBeOnTheScreen();
    expect(nameField()).toHaveDisplayValue("Nostromo");

    await waitFor(() => {
      expect(createButton()).toBeEnabled();
    });
    await fireEvent.press(createButton());

    expect(sentFamilies()[1]).toEqual(sentFamilies()[0]);
    await waitFor(() => {
      expect(screen.queryByText(/Couldn't connect/)).toBeNull();
    });
  });
});
