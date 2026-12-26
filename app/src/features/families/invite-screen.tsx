import { useTranslation } from "react-i18next";
import { ScrollView, Share, StyleSheet, View } from "react-native";
import { Button, Text, useTheme } from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { isWaitingForConnection } from "@/api/query-state";
import { useActiveFamily } from "@/features/families/active-family";
import { useNewInvite } from "@/features/families/api";
import { inviteLink } from "@/features/families/invite-link";
import { ErrorState } from "@/ui/error-state";
import { LoadingState } from "@/ui/loading-state";
import { QrCode } from "@/ui/qr-code";
import { Screen } from "@/ui/screen";

export const InviteScreen = () => (
  <Screen>
    <NewInvite />
  </Screen>
);

const NewInvite = () => {
  const { t } = useTranslation();
  const { id: familyId } = useActiveFamily();
  const invite = useNewInvite(familyId);

  if (isWaitingForConnection(invite)) {
    return <ErrorState message={t("errors.offline")} />;
  }

  if (invite.isPending) {
    return <LoadingState />;
  }

  if (invite.isError) {
    return (
      <ErrorState
        message={errorMessage(invite.error)}
        onRetry={() => void invite.refetch()}
      />
    );
  }

  return <Invite link={inviteLink(invite.data.invite.token)} />;
};

const Invite = ({ link }: { link: string }) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { name } = useActiveFamily();

  // Nothing to do about a failure: the share sheet is Android's own.
  const share = () =>
    Share.share({ message: t("invite.shareMessage", { name, link }) }).catch(
      () => undefined,
    );

  return (
    <ScrollView contentContainerStyle={styles.invite}>
      <View style={styles.code}>
        <QrCode
          value={link}
          size={280}
          accessibilityLabel={t("invite.qrCode")}
        />
      </View>
      <Text
        variant="bodyLarge"
        style={[styles.centered, { color: colors.onSurfaceVariant }]}
      >
        {t("invite.description")}
      </Text>
      <Button
        mode="contained"
        icon="share-variant"
        onPress={() => void share()}
        style={styles.fullWidth}
      >
        {t("invite.share")}
      </Button>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  invite: {
    // Fills the screen to center the content, and scrolls when it doesn't fit.
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 24,
  },
  code: {
    borderRadius: 24,
    overflow: "hidden",
  },
  centered: {
    textAlign: "center",
  },
  fullWidth: {
    alignSelf: "stretch",
  },
});
