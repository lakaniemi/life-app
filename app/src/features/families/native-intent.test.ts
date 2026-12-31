import { redirectSystemPath } from "@/app/+native-intent";

describe("redirectSystemPath", () => {
  test.each([
    ["an invite link", "lifeapp://join?token=t0k-3n_"],
    ["the dev variant's invite link", "lifeapp-dev://join?token=t0k-3n_"],
    ["an invite link without a token", "lifeapp://join"],
  ])("opens %s", (_, path) => {
    expect(redirectSystemPath({ path, initial: true })).toBe(path);
    expect(redirectSystemPath({ path, initial: false })).toBe(path);
  });

  test.each([
    ["the root URL", "lifeapp:///"],
    ["a link to the update screen", "lifeapp://update"],
    ["a link to a new invite", "lifeapp://invite"],
    ["a link to a nested screen", "lifeapp://shopping-lists/l1/finish"],
    ["a screen whose name starts with join", "lifeapp://join-with-invite"],
    ["a path that leads out of join", "lifeapp://join/../update"],
    [
      "another screen's link with an invite link in it",
      "lifeapp://update?next=lifeapp://join?token=t0k3n",
    ],
  ])("starts at the root, or stays on the screen, for %s", (_, path) => {
    expect(redirectSystemPath({ path, initial: true })).toBe("/");
    expect(redirectSystemPath({ path, initial: false })).toBeNull();
  });
});
