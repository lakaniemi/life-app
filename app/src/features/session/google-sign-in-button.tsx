import { useTranslation } from "react-i18next";
import {
  Image,
  Pressable,
  StyleSheet,
  type ImageSourcePropType,
} from "react-native";
import { useTheme } from "react-native-paper";

// Google's pre-approved button, whose look Google's branding rules fix. The
// text is part of the image, so another language needs Google's localized
// asset. Metro picks the @2x/@3x file for the screen density.
const lightButton =
  require("@/assets/images/google-sign-in-light.png") as ImageSourcePropType;
const darkButton =
  require("@/assets/images/google-sign-in-dark.png") as ImageSourcePropType;

type GoogleSignInButtonProps = {
  onPress: () => void;
  disabled?: boolean;
};

export const GoogleSignInButton = ({
  onPress,
  disabled = false,
}: GoogleSignInButtonProps) => {
  const { t } = useTranslation();
  const { dark } = useTheme();

  return (
    <Pressable
      role="button"
      accessibilityLabel={t("signIn.button")}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, disabled && styles.disabled]}
    >
      <Image source={dark ? darkButton : lightButton} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  // The image is 40dp high, and a touch target is at least 48dp.
  button: {
    minHeight: 48,
    justifyContent: "center",
  },
  disabled: {
    opacity: 0.5,
  },
});
