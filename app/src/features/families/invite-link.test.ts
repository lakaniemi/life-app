import type * as Constants from "expo-constants";

import { inviteLink, parseInviteToken } from "@/features/families/invite-link";

const mockExpoConfig = { name: "Life App", slug: "life-app", scheme: "" };
jest.mock("expo-constants", () => ({
  ...jest.requireActual<typeof Constants>("expo-constants"),
  __esModule: true,
  default: {
    executionEnvironment: "bare",
    get expoConfig() {
      return mockExpoConfig;
    },
  },
}));

describe("inviteLink", () => {
  test.each(["lifeapp", "lifeapp-dev"])(
    "makes a link with the scheme %s that the app can read",
    (scheme) => {
      mockExpoConfig.scheme = scheme;

      const link = inviteLink("t0k-3n_");

      expect(link).toBe(`${scheme}://join?token=t0k-3n_`);
      expect(parseInviteToken(link)).toBe("t0k-3n_");
    },
  );
});

describe("parseInviteToken", () => {
  test.each([
    ["a link", "lifeapp://join?token=t0k-3n_"],
    ["the dev variant's link", "lifeapp-dev://join?token=t0k-3n_"],
    ["a link inside a sentence", "Join us: lifeapp://join?token=t0k-3n_, ok?"],
    ["a link at the end of a sentence", "Open lifeapp://join?token=t0k-3n_."],
    ["a link between lines", "Join us\nlifeapp://join?token=t0k-3n_\nBye"],
  ])("finds the token in %s", (_, text) => {
    expect(parseInviteToken(text)).toBe("t0k-3n_");
  });

  test.each([
    ["an empty text", ""],
    ["a text without a link", "See you at the cinema"],
    ["a link without a token", "lifeapp://join?token="],
    ["a link to another screen", "lifeapp://update?token=t0k3n"],
    ["another app's link", "https://example.com/join?token=t0k3n"],
  ])("finds nothing in %s", (_, text) => {
    expect(parseInviteToken(text)).toBeUndefined();
  });
});
