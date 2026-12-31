import type { NativeIntent } from "expo-router";

import { isInviteLink } from "@/features/families/invite-link";

// Expo Router passes every link from outside the app through this, and also the
// root URL when the app is started without a link.
export const redirectSystemPath: NonNullable<
  NativeIntent["redirectSystemPath"]
> = ({ path, initial }) => {
  if (isInviteLink(path)) {
    return path;
  }
  // null stays on the current screen, but at launch there isn't one yet.
  return initial ? "/" : null;
};
