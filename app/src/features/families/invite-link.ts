// Finds an invite link anywhere in a text, such as a whole chat message, and
// returns its token. The token is base64url, so punctuation after it is left out.
export const parseInviteToken = (text: string): string | null =>
  /\blifeapp(?:-dev)?:\/\/join\?token=([\w-]+)/.exec(text)?.[1] ?? null;
