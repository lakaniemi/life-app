import { Avatar } from "react-native-paper";

type UserAvatarProps = {
  name: string | undefined;
  size: number;
};

export const UserAvatar = ({ name, size }: UserAvatarProps) => {
  const initial = initialOf(name ?? "");

  return initial === undefined ? (
    <Avatar.Icon icon="account" size={size} />
  ) : (
    <Avatar.Text label={initial} size={size} />
  );
};

// The first code point, not the first UTF-16 unit, so that a letter outside
// the Basic Multilingual Plane isn't cut in half.
const initialOf = (name: string) =>
  Array.from(name.trim())[0]?.toLocaleUpperCase();
