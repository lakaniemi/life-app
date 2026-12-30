import type { ShoppingList } from "@/features/shopping/api";
import { i18n } from "@/i18n/i18n";

// en-GB puts the day first ("12 Oct"), where plain "en" gives "Oct 12".
const dateFormat = new Intl.DateTimeFormat("en-GB", {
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
