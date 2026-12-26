import { parseInviteToken } from "@/features/families/invite-link";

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
