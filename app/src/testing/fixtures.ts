import type { Family, Member } from "@/features/families/api";
import type { Health } from "@/features/home/api";
import type { useCurrentUser } from "@/features/session/api";

// The session feature exports no type for its user, only the hook.
type User = NonNullable<ReturnType<typeof useCurrentUser>["data"]>["user"];

export const userFixture = (overrides: Partial<User> = {}): User => ({
  id: "u1",
  name: "Ellen",
  ...overrides,
});

// The current user's family, as in the families list.
export const familyFixture = (overrides: Partial<Family> = {}): Family => ({
  id: "f1",
  name: "Nostromo",
  role: "admin",
  ...overrides,
});

// By default the member that `userFixture()` is.
export const memberFixture = (overrides: Partial<Member> = {}): Member => ({
  id: "u1",
  name: "Ellen",
  role: "admin",
  joinedAt: "2026-12-01T10:00:00Z",
  ...overrides,
});

export const healthFixture = (overrides: Partial<Health> = {}): Health => ({
  status: "ok",
  database: "ok",
  version: "0123456789abcdef",
  ...overrides,
});
