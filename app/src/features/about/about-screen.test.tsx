import { screen } from "@testing-library/react-native";

import { NetworkError } from "@/api/errors";
import { AboutScreen } from "@/features/about/about-screen";
import { healthFixture } from "@/testing/fixtures";
import { mockApi } from "@/testing/mock-api";
import type * as MockRelease from "@/testing/mock-release";
import { mockNoRelease } from "@/testing/mock-release";
import type * as MockRouter from "@/testing/mock-router";
import { renderScreen } from "@/testing/render-screen";

jest.mock("@/api/client");
jest.mock("expo-application", () =>
  jest
    .requireActual<typeof MockRelease>("@/testing/mock-release")
    .mockExpoApplication(),
);
jest.mock("expo-router", () =>
  jest
    .requireActual<typeof MockRouter>("@/testing/mock-router")
    .mockExpoRouter(),
);

beforeEach(() => {
  mockNoRelease();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("AboutScreen", () => {
  test("shows the app's version and build, and the API's short commit", async () => {
    mockApi({
      "GET /health": () => healthFixture({ version: "0123456789abcdef" }),
    });

    await renderScreen(<AboutScreen />);

    expect(screen.getByText("0.0.5 (5)")).toBeOnTheScreen();
    expect(await screen.findByText("0123456")).toBeOnTheScreen();
  });

  test("still shows the app's version when the API can't be reached", async () => {
    mockApi({
      "GET /health": () => {
        throw new NetworkError("Network request failed");
      },
    });

    await renderScreen(<AboutScreen />);

    expect(await screen.findByText("Not available")).toBeOnTheScreen();
    expect(screen.getByText("0.0.5 (5)")).toBeOnTheScreen();
  });
});
