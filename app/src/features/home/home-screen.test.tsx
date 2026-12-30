import { onlineManager } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react-native";

import { NetworkError } from "@/api/errors";
import { HomeScreen } from "@/features/home/home-screen";
import { healthFixture } from "@/testing/fixtures";
import { mockApi } from "@/testing/mock-api";
import type * as MockRelease from "@/testing/mock-release";
import { mockNoRelease, mockRelease } from "@/testing/mock-release";
import { never } from "@/testing/promises";
import { press, renderScreen } from "@/testing/render-screen";

jest.mock("@/api/client");
jest.mock("expo-application", () =>
  jest
    .requireActual<typeof MockRelease>("@/testing/mock-release")
    .mockExpoApplication(),
);

let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  api = mockApi({ "GET /health": () => healthFixture() });
  mockNoRelease();
});

afterEach(() => {
  onlineManager.setOnline(true);
});

describe("HomeScreen", () => {
  test("shows the update banner above whatever state Home is in", async () => {
    mockRelease(6);
    api.on("GET /health", never);

    await renderScreen(<HomeScreen />);

    expect(
      await screen.findByText(/A new version is available/),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("shows the API's health", async () => {
    api.on("GET /health", () => healthFixture({ version: "0123456789abcdef" }));

    await renderScreen(<HomeScreen />);

    expect(await screen.findByText("The API is up.")).toBeOnTheScreen();
    expect(screen.getByText("API version 0123456")).toBeOnTheScreen();
  });

  test("shows loading until the API answers", async () => {
    api.on("GET /health", never);

    await renderScreen(<HomeScreen />);

    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("shows the error with Retry, and Retry loads again", async () => {
    api.once("GET /health", () => {
      throw new NetworkError("no response");
    });

    await renderScreen(<HomeScreen />);

    expect(await screen.findByText(/^Couldn't connect/)).toBeOnTheScreen();

    await press("Retry");

    expect(await screen.findByText("The API is up.")).toBeOnTheScreen();
  });

  test("says it's offline with nothing cached, and loads once back online", async () => {
    onlineManager.setOnline(false);

    await renderScreen(<HomeScreen />);

    expect(
      screen.getByText(
        "You're offline. This will load once you're back online.",
      ),
    ).toBeOnTheScreen();
    expect(api.requests("GET /health")).toEqual([]);

    await act(() => {
      onlineManager.setOnline(true);
    });

    expect(await screen.findByText("The API is up.")).toBeOnTheScreen();
  });
});
