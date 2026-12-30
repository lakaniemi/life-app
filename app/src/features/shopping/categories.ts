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

// Material Design Icons names.
export const categoryIcons: Record<Category, string> = {
  produce: "food-apple-outline",
  bread: "bread-slice-outline",
  meat_fish: "food-drumstick-outline",
  ready_meals: "pot-steam-outline",
  dairy: "cheese",
  dry_goods: "barley",
  canned: "package-variant-closed",
  condiments: "shaker-outline",
  drinks: "bottle-soda-outline",
  baby: "baby-bottle-outline",
  household: "spray-bottle",
  snacks: "candy-outline",
  frozen: "snowflake",
  other: "basket-outline",
};
