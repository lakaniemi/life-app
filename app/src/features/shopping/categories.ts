// In the order of a typical walk through the store, which is the order lists
// are shown in. The keys are the API's.
export const categories = [
  "produce",
  "bread",
  "meat_fish",
  "ready_meals",
  "dairy",
  "dry_goods",
  "canned",
  "condiments",
  "drinks",
  "baby",
  "household",
  "snacks",
  "frozen",
  "other",
] as const;

export type Category = (typeof categories)[number];
