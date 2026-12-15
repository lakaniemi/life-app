import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";

import { apiFetch } from "@/api/client";
import { NetworkError } from "@/api/errors";
import { renderWithQueryClient } from "@/api/test-utils";
import { FamilyGate } from "@/features/families/family-gate";
import { FirstRun } from "@/features/families/first-run";

jest.mock("@/api/client");

let mockUuidCount = 0;
jest.mock("expo-crypto", () => ({
  randomUUID: () => `uuid-${++mockUuidCount}`,
}));

type NewFamily = { id: string; name: string };

// Each POST waits until the test answers it, and so does GET /me.
let posts: {
  body: NewFamily;
  succeed: () => void;
  fail: () => void;
}[];
let answerMe: (userName: string) => void;
let failMe: () => void;

beforeEach(() => {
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
      return Promise.resolve({ families: [] });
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
});

const renderFirstRun = async () => {
  await renderWithQueryClient(
    <FamilyGate fallback={<FirstRun />}>
      <Text>Home content</Text>
    </FamilyGate>,
  );
  await screen.findByText("Welcome to Life App");
};

const nameField = () => screen.getByLabelText("Family name");
const createButton = () => screen.getByRole("button", { name: "Create family" });

describe("FirstRun", () => {
  test("suggests a name from the user's first name", async () => {
    await renderFirstRun();

    await act(async () => answerMe("Ellen Ripley"));

    expect(
      await screen.findByDisplayValue("Ellen's family"),
    ).toBeOnTheScreen();
  });

  test("leaves the name empty when the user's name isn't available", async () => {
    await renderFirstRun();

    await act(async () => failMe());

    expect(nameField()).toHaveDisplayValue("");
    expect(createButton()).toBeDisabled();
  });

  test("never replaces what was typed, not even when it was cleared", async () => {
    await renderFirstRun();
    await fireEvent.changeText(nameField(), "Nostromo");
    await fireEvent.changeText(nameField(), "");

    await act(async () => answerMe("Ellen Ripley"));

    expect(nameField()).toHaveDisplayValue("");
  });

  test("creates the family with a trimmed name, and then shows the content", async () => {
    await renderFirstRun();
    await fireEvent.changeText(nameField(), "  Nostromo ");

    await fireEvent.press(createButton());

    expect(posts.map(({ body }) => body.name)).toEqual(["Nostromo"]);
    expect(screen.queryByText("Home content")).toBeNull();

    await act(async () => posts[0].succeed());

    expect(await screen.findByText("Home content")).toBeOnTheScreen();
    expect(screen.queryByText("Welcome to Life App")).toBeNull();
  });

  test("can't be submitted again while the family is being created", async () => {
    await renderFirstRun();
    await fireEvent.changeText(nameField(), "Nostromo");
    await fireEvent.press(createButton());

    await waitFor(() => expect(createButton()).toBeDisabled());
    await fireEvent.press(createButton());

    expect(posts).toHaveLength(1);
  });

  test("keeps the name when creating fails, and tries again with the same id", async () => {
    await renderFirstRun();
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
