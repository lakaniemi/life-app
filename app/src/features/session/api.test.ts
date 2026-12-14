import { loginWithGoogle, logout, requestNonce } from "@/features/session/api";

// jest.setup.ts mocks the API URL as https://api.test.
const fetchMock = jest.spyOn(globalThis, "fetch");

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

afterEach(() => {
  fetchMock.mockReset();
});

describe("requestNonce", () => {
  test("returns a new nonce", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { nonce: "n-1" }));

    await expect(requestNonce()).resolves.toBe("n-1");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/auth/nonce",
      expect.objectContaining({ method: "POST" }),
    );
  });
});

describe("loginWithGoogle", () => {
  test("exchanges Google's ID token for a session", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        token: "session-token",
        user: { id: "u-1", name: "Ada" },
      }),
    );

    await expect(loginWithGoogle("id-token")).resolves.toEqual({
      token: "session-token",
      user: { id: "u-1", name: "Ada" },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/auth/google",
      expect.objectContaining({
        method: "POST",
        body: '{"idToken":"id-token"}',
      }),
    );
  });
});

describe("logout", () => {
  test("ends the session in the API", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(logout()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/auth/logout",
      expect.objectContaining({ method: "POST" }),
    );
  });
});
