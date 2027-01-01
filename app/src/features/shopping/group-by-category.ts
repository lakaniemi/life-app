import { categories, type Category } from "@/features/shopping/categories";

export const groupByCategory = <T extends { category: Category }>(items: T[]) =>
  categories
    .map((category) => ({
      category,
      items: items.filter((item) => item.category === category),
    }))
    .filter((group) => group.items.length > 0);
