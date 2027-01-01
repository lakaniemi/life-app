import type { ShoppingListItem } from "@/features/shopping/api";
import { i18n } from "@/i18n/i18n";

export const isSameName = (a: string, b: string): boolean =>
  a.toLowerCase() === b.toLowerCase();

export const itemLabel = ({
  name,
  quantity,
}: Pick<ShoppingListItem, "name" | "quantity">): string =>
  quantity > 1 ? i18n.t("shopping.itemWithQuantity", { quantity, name }) : name;
