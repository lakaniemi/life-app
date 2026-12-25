import { ApiError, isNotFoundError, NetworkError } from "@/api/errors";

describe("isNotFoundError", () => {
  test("is true for the API's own not_found", () => {
    expect(isNotFoundError(new ApiError(404, "not_found", "x"))).toBe(true);
  });

  test("is false for a 404 without the API's error envelope", () => {
    expect(isNotFoundError(new ApiError(404, "unknown", "x"))).toBe(false);
  });

  test("is false for other errors and for none", () => {
    expect(isNotFoundError(new NetworkError("x"))).toBe(false);
    expect(isNotFoundError(null)).toBe(false);
  });
});
