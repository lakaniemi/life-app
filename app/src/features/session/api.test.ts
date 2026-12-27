import { loginWithGoogle, logout, requestNonce } from "@/features/session/api";
import { userFixture } from "@/testing/fixtures";
import { mockApi } from "@/testing/mock-api";

jest.mock("@/api/client");

describe("requestNonce", () => {
  test("returns a new nonce", async () => {
    mockApi({ "POST /auth/nonce": () => ({ nonce: "n-1" }) });

    await expect(requestNonce()).resolves.toBe("n-1");
  });
});

describe("loginWithGoogle", () => {
  test("exchanges Google's ID token for a session", async () => {
    const api = mockApi({
      "POST /auth/google": () => ({
        token: "session-token",
        user: userFixture(),
      }),
    });

    await expect(loginWithGoogle("id-token")).resolves.toEqual({
      token: "session-token",
      user: userFixture(),
    });
    expect(api.requests("POST /auth/google")).toEqual([
      { body: { idToken: "id-token" } },
    ]);
  });
});

describe("logout", () => {
  test("ends the session in the API", async () => {
    const api = mockApi({ "POST /auth/logout": () => undefined });

    await expect(logout()).resolves.toBeUndefined();
    expect(api.requests("POST /auth/logout")).toHaveLength(1);
  });
});
