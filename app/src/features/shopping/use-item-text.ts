import { useState } from "react";

import { parseItemText } from "@/features/shopping/parse-item-text";

// A hook, because React Compiler takes what a hook returns as read-only. With
// the text parsed in the screen, the handlers that use the quantity would be
// new on every render, and so would every row.
export const useItemText = () => {
  const [text, setText] = useState("");

  return { text, setText, ...parseItemText(text) };
};
