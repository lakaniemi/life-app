import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Share } from "react-native";

import { NetworkError } from "@/api/errors";
import { createTestQueryClient } from "@/testing/query-client";
import { InviteScreen } from "@/features/families/invite-screen";
import type * as Fixtures from "@/testing/fixtures";
import { mockApi } from "@/testing/mock-api";
import { never } from "@/testing/promises";
import { renderScreen } from "@/testing/render-screen";

jest.mock("@/api/client");
jest.mock("@/features/families/active-family", () => ({
  useActiveFamily: () =>
    jest
      .requireActual<typeof Fixtures>("@/testing/fixtures")
      .familyFixture({ name: "Nostromo" }),
}));
jest.mock("expo-linking", () => ({
  createURL: (path: string, options: { queryParams: { token: string } }) =>
    `lifeapp://${path}?token=${options.queryParams.token}`,
}));

const newInvite = "POST /families/f1/invites";

let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  api = mockApi({ [newInvite]: () => ({ invite: { token: "t0k3n" } }) });
});

afterEach(() => {
  onlineManager.setOnline(true);
});

const renderInvite = (queryClient = createTestQueryClient()) =>
  renderScreen(<InviteScreen />, { queryClient });

const findQrCode = () => screen.findByLabelText("QR code of the invite");
const queryQrCode = () => screen.queryByLabelText("QR code of the invite");
const pressShare = () => fireEvent.press(screen.getByText("Share link"));

describe("InviteScreen", () => {
  test("shows a new invite to the family as a QR code", async () => {
    await renderInvite();

    expect(await findQrCode()).toBeOnTheScreen();
    expect(screen.getByText(/It works for 24 hours/)).toBeOnTheScreen();
  });

  test("shares a message naming the family, with the link", async () => {
    const share = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: "sharedAction", activityType: undefined });
    await renderInvite();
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
    await renderInvite();
    await findQrCode();

    await pressShare();

    expect(await findQrCode()).toBeOnTheScreen();
  });

  test("makes a new invite each time it's opened", async () => {
    const queryClient = createTestQueryClient();
    const { unmount } = await renderInvite(queryClient);
    await findQrCode();
    await unmount();
    // The cache drops the first invite in a timeout.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    api.on(newInvite, never);

    await renderInvite(queryClient);

    expect(api.requests(newInvite)).toHaveLength(2);
    expect(queryQrCode()).toBeNull();
  });

  test("shows loading until the invite is ready", async () => {
    api.on(newInvite, never);

    await renderInvite();

    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("shows an error when creating fails, and Retry tries again", async () => {
    api.once(newInvite, () => {
      throw new NetworkError("no response");
    });
    await renderInvite();
    const retry = await screen.findByRole("button", { name: "Retry" });
    expect(queryQrCode()).toBeNull();

    await fireEvent.press(retry);

    expect(await findQrCode()).toBeOnTheScreen();
  });

  test("says it's offline, and creates the invite once back online", async () => {
    onlineManager.setOnline(false);

    await renderInvite();
    expect(screen.getByText(/You're offline/)).toBeOnTheScreen();

    await act(() => {
      onlineManager.setOnline(true);
    });

    expect(await findQrCode()).toBeOnTheScreen();
  });
});
