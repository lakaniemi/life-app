import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";

import { apiFetch } from "@/api/client";
import { NetworkError } from "@/api/errors";
import { renderWithQueryClient } from "@/api/test-utils";
import { HomeScreen } from "@/features/home/home-screen";

jest.mock("@/api/client");
// The running build's versionCode is 5.
jest.mock("expo-application", () => ({
  nativeApplicationVersion: "0.0.5",
  nativeBuildVersion: "5",
}));

const fetchMock = jest.fn();
const healthMock = jest.fn();
let families: { id: string; name: string; role: string }[];

const healthy = { status: "ok", database: "ok", version: "0123456789abcdef" };

beforeEach(() => {
  // The update banner's check. No release unless a test says otherwise.
  globalThis.fetch = fetchMock;
  fetchMock.mockResolvedValue({
    ok: false,
    status: 404,
    text: () => Promise.resolve("Not Found"),
  });

  families = [{ id: "f1", name: "Ripley's family", role: "admin" }];
  healthMock.mockResolvedValue(healthy);
  jest.mocked(apiFetch).mockImplementation((path) => {
    switch (path) {
      case "/families":
        return Promise.resolve({ families });
      case "/me":
        return Promise.resolve({ user: { id: "u1", name: "Ellen Ripley" } });
      case "/health":
        return healthMock();
      default:
        return Promise.reject(new Error(`unexpected request to ${path}`));
    }
  });
});

afterEach(() => {
  jest.mocked(apiFetch).mockReset();
  healthMock.mockReset();
  fetchMock.mockReset();
  onlineManager.setOnline(true);
});

describe("HomeScreen", () => {
  const offerUpdate = () =>
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      text: () => Promise.resolve('{"version":"0.0.6","versionCode":6}'),
    });

  test("shows the update banner above whatever state Home is in", async () => {
    offerUpdate();
    healthMock.mockReturnValue(new Promise(() => {}));

    await renderWithQueryClient(<HomeScreen />);

    expect(
      await screen.findByText(/A new version is available/),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("shows the first run, below the update banner, without a family", async () => {
    offerUpdate();
    families = [];

    await renderWithQueryClient(<HomeScreen />);

    expect(await screen.findByText("Welcome to Life App")).toBeOnTheScreen();
    expect(
      await screen.findByText(/A new version is available/),
    ).toBeOnTheScreen();
    expect(healthMock).not.toHaveBeenCalled();
  });

  test("shows the API's health", async () => {
    await renderWithQueryClient(<HomeScreen />);

    expect(await screen.findByText("The API is up.")).toBeOnTheScreen();
    expect(screen.getByText("API version 0123456")).toBeOnTheScreen();
  });

  test("shows the error with Retry, and Retry loads again", async () => {
    healthMock.mockRejectedValueOnce(new NetworkError("no response"));

    await renderWithQueryClient(<HomeScreen />);

    expect(
      await screen.findByText(
        "Couldn't connect. Check your connection and try again.",
      ),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("The API is up.")).toBeOnTheScreen();
  });

  test("says it's offline with nothing cached, and loads once back online", async () => {
    onlineManager.setOnline(false);

    await renderWithQueryClient(<HomeScreen />);

    expect(
      screen.getByText(
        "You're offline. This will load once you're back online.",
      ),
    ).toBeOnTheScreen();
    expect(apiFetch).not.toHaveBeenCalled();

    await act(() => onlineManager.setOnline(true));

    expect(await screen.findByText("The API is up.")).toBeOnTheScreen();
  });
});
