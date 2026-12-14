import { signInErrorCode } from "@/modules/google-sign-in/error-code";

const withCode = (code: string) => Object.assign(new Error("x"), { code });

describe("signInErrorCode", () => {
  test.each(["cancelled", "no_credential", "failed"] as const)(
    "passes the module's %s through",
    (code) => {
      expect(signInErrorCode(withCode(code))).toBe(code);
    },
  );

  test("treats Expo's own codes as failed", () => {
    expect(signInErrorCode(withCode("ERR_UNEXPECTED"))).toBe("failed");
  });

  test("treats an error without a code as failed", () => {
    expect(signInErrorCode(new Error("x"))).toBe("failed");
    expect(signInErrorCode("x")).toBe("failed");
  });
});
