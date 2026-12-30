import type { ShoppingList } from "@/features/shopping/api";
import { dateLocale, i18n } from "@/i18n/i18n";

const dateFormat = new Intl.DateTimeFormat(dateLocale, {
  day: "numeric",
  month: "short",
});

export const listTitle = ({
  name,
  createdAt,
}: Pick<ShoppingList, "name" | "createdAt">): string =>
  name ??
  i18n.t("shopping.unnamedList", {
    date: dateFormat.format(new Date(createdAt)),
  });
