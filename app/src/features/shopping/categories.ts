// Lists are shown in this order, a typical walk through the store.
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

export const groupByCategory = <T extends { category: Category }>(items: T[]) =>
  categories
    .map((category) => ({
      category,
      items: items.filter((item) => item.category === category),
    }))
    .filter((group) => group.items.length > 0);
