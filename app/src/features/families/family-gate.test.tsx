import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { apiFetch } from "@/api/client";
import { ApiError } from "@/api/errors";
import { createTestQueryClient, renderWithQueryClient } from "@/api/test-utils";
import { familyKeys } from "@/features/families/api";
import { FamilyGate, useActiveFamily } from "@/features/families/family-gate";

jest.mock("@/api/client");

const apiFetchMock = jest.mocked(apiFetch);

const families = [
  { id: "f1", name: "Nostromo", role: "admin" },
  { id: "f2", name: "Sulaco", role: "member" },
];

const ActiveFamilyName = () => <Text>{useActiveFamily().name}</Text>;

const renderGate = (queryClient = createTestQueryClient()) =>
  renderWithQueryClient(
    <FamilyGate fallback={<Text>No family</Text>}>
      <ActiveFamilyName />
    </FamilyGate>,
    queryClient,
  );

afterEach(() => {
  apiFetchMock.mockReset();
  onlineManager.setOnline(true);
});

describe("FamilyGate", () => {
  test("provides the first family as the active one", async () => {
    apiFetchMock.mockResolvedValue({ families });

    await renderGate();

    expect(await screen.findByText("Nostromo")).toBeOnTheScreen();
  });

  test("shows the fallback without a family", async () => {
    apiFetchMock.mockResolvedValue({ families: [] });

    await renderGate();

    expect(await screen.findByText("No family")).toBeOnTheScreen();
  });

  test("shows loading until the families are known", async () => {
    apiFetchMock.mockReturnValue(new Promise(() => {}));

    await renderGate();

    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
    expect(screen.queryByText("No family")).toBeNull();
  });

  test("shows an error instead of the fallback when loading fails, and Retry loads again", async () => {
    apiFetchMock.mockRejectedValueOnce(
      new ApiError(500, "internal", "Internal error"),
    );
    apiFetchMock.mockResolvedValueOnce({ families });

    await renderGate();

    const retry = await screen.findByRole("button", { name: "Retry" });
    expect(screen.queryByText("No family")).toBeNull();

    await fireEvent.press(retry);

    expect(await screen.findByText("Nostromo")).toBeOnTheScreen();
  });

  test("says it's offline with nothing cached, and loads once back online", async () => {
    apiFetchMock.mockResolvedValue({ families });
    onlineManager.setOnline(false);

    await renderGate();

    expect(screen.getByText(/You're offline/)).toBeOnTheScreen();
    expect(screen.queryByText("No family")).toBeNull();

    await act(() => onlineManager.setOnline(true));

    expect(await screen.findByText("Nostromo")).toBeOnTheScreen();
  });

  test("uses the cached family while offline", async () => {
    onlineManager.setOnline(false);
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(familyKeys.list(), { families });

    await renderGate(queryClient);

    expect(screen.getByText("Nostromo")).toBeOnTheScreen();
  });
});
