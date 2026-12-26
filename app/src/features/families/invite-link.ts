import { createURL } from "expo-linking";

// With this build's own scheme, so a dev build's invite opens in a dev build.
export const inviteLink = (token: string): string =>
  createURL("join", { queryParams: { token } });

// Finds an invite link anywhere in a text, such as a whole chat message, and
// returns its token. The token is base64url, so punctuation after it is left out.
export const parseInviteToken = (text: string): string | undefined =>
  /\blifeapp(?:-dev)?:\/\/join\?token=([\w-]+)/.exec(text)?.[1];
