import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Share } from "react-native";

import { apiFetch } from "@/api/client";
import { NetworkError } from "@/api/errors";
import { createTestQueryClient, renderWithQueryClient } from "@/api/test-utils";
import { InviteScreen } from "@/features/families/invite-screen";
import { TestPaperProvider } from "@/ui/test-utils";

jest.mock("@/api/client");
jest.mock("@/features/families/active-family", () => ({
  useActiveFamily: () => ({ id: "f1", name: "Nostromo", role: "admin" }),
}));
jest.mock("expo-linking", () => ({
  createURL: (path: string, options: { queryParams: { token: string } }) =>
    `lifeapp://${path}?token=${options.queryParams.token}`,
}));

const apiFetchMock = jest.mocked(apiFetch);

const answerWithToken = (token: string) =>
  apiFetchMock.mockResolvedValueOnce({ invite: { token } });

afterEach(() => {
  apiFetchMock.mockReset();
  onlineManager.setOnline(true);
});

const renderScreen = (queryClient = createTestQueryClient()) =>
  renderWithQueryClient(
    <TestPaperProvider>
      <InviteScreen />
    </TestPaperProvider>,
    queryClient,
  );

const findQrCode = () => screen.findByLabelText("QR code of the invite");
const queryQrCode = () => screen.queryByLabelText("QR code of the invite");
const pressShare = () => fireEvent.press(screen.getByText("Share link"));

describe("InviteScreen", () => {
  test("shows a new invite to the family as a QR code", async () => {
    answerWithToken("t0k3n");

    await renderScreen();

    expect(await findQrCode()).toBeOnTheScreen();
    expect(screen.getByText(/It works for 24 hours/)).toBeOnTheScreen();
    expect(apiFetch).toHaveBeenCalledWith(
      "/families/f1/invites",
      expect.anything(),
      expect.objectContaining({ method: "POST" }),
    );
  });

  test("shares a message naming the family, with the link", async () => {
    const share = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: "sharedAction", activityType: undefined });
    answerWithToken("t0k3n");
    await renderScreen();
    await findQrCode();

    await pressShare();

    expect(share).toHaveBeenCalledWith({
      message: expect.stringContaining(
        "Join Nostromo in Life App: lifeapp://join?token=t0k3n\n",
      ),
    });
  });

  test("keeps the invite when sharing fails", async () => {
    jest.spyOn(Share, "share").mockRejectedValue(new Error("no share sheet"));
    answerWithToken("t0k3n");
    await renderScreen();
    await findQrCode();

    await pressShare();

    expect(await findQrCode()).toBeOnTheScreen();
  });

  test("makes a new invite each time it's opened", async () => {
    const queryClient = createTestQueryClient();
    answerWithToken("first");
    const { unmount } = await renderScreen(queryClient);
    await findQrCode();
    await unmount();
    // The cache drops the first invite in a timeout.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    apiFetchMock.mockReturnValue(new Promise(() => {}));

    await renderScreen(queryClient);

    expect(apiFetch).toHaveBeenCalledTimes(2);
    expect(queryQrCode()).toBeNull();
  });

  test("shows loading until the invite is ready", async () => {
    apiFetchMock.mockReturnValue(new Promise(() => {}));

    await renderScreen();

    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("shows an error when creating fails, and Retry tries again", async () => {
    apiFetchMock.mockRejectedValueOnce(new NetworkError("no response"));
    await renderScreen();
    const retry = await screen.findByRole("button", { name: "Retry" });
    expect(queryQrCode()).toBeNull();
    answerWithToken("t0k3n");

    await fireEvent.press(retry);

    expect(await findQrCode()).toBeOnTheScreen();
  });

  test("says it's offline, and creates the invite once back online", async () => {
    onlineManager.setOnline(false);
    answerWithToken("t0k3n");

    await renderScreen();
    expect(screen.getByText(/You're offline/)).toBeOnTheScreen();

    await act(() => onlineManager.setOnline(true));

    expect(await findQrCode()).toBeOnTheScreen();
  });
});
