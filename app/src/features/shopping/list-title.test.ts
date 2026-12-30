import { listTitle } from "@/features/shopping/list-title";

const createdAt = "2026-10-12T10:00:00Z";

describe("listTitle", () => {
  test("is the list's name", () => {
    expect(listTitle({ name: "Cottage trip", createdAt })).toBe("Cottage trip");
  });

  test("is the creation date without a name", () => {
    expect(listTitle({ name: null, createdAt })).toBe("List · 12 Oct");
  });
});
