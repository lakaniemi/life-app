import { Redirect, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Button, HelperText, Icon, Text, useTheme } from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { ApiError } from "@/api/errors";
import { isWaitingForConnection } from "@/api/query-state";
import { useActiveFamilyIfAny } from "@/features/families/active-family";
import {
  useAcceptInvite,
  useFamilies,
  useInvitePreview,
  type Family,
  type InvitedFamily,
} from "@/features/families/api";
import { EmptyState } from "@/ui/empty-state";
import { ErrorState } from "@/ui/error-state";
import { LoadingState } from "@/ui/loading-state";
import { Screen } from "@/ui/screen";

type JoinScreenProps = {
  // From the invite link, which may lack it.
  token: string | undefined;
};

// Outside the family guard: the user may have no family, this one or another.
export const JoinScreen = ({ token }: JoinScreenProps) => (
  <Screen>
    {token ? <InvitePreview key={token} token={token} /> : <InvalidInvite />}
  </Screen>
);

const InvitePreview = ({ token }: { token: string }) => {
  const { t } = useTranslation();
  const families = useFamilies();
  const activeFamily = useActiveFamilyIfAny();
  const preview = useInvitePreview(token);

  if (preview.isLoadingError && isNotFound(preview.error)) {
    return <InvalidInvite />;
  }

  if (isWaitingForConnection(preview) || isWaitingForConnection(families)) {
    return <ErrorState message={t("errors.offline")} />;
  }

  if (preview.isLoadingError) {
    return (
      <ErrorState
        message={errorMessage(preview.error)}
        onRetry={() => void preview.refetch()}
      />
    );
  }

  if (families.isLoadingError) {
    return (
      <ErrorState
        message={errorMessage(families.error)}
        onRetry={() => void families.refetch()}
      />
    );
  }

  if (preview.isPending || families.isPending) {
    return <LoadingState />;
  }

  return (
    <Invitation
      token={token}
      invitedFamily={preview.data.family}
      activeFamily={activeFamily}
    />
  );
};

type InvitationProps = {
  token: string;
  invitedFamily: InvitedFamily;
  activeFamily: Family | null;
};

const Invitation = ({
  token,
  invitedFamily,
  activeFamily,
}: InvitationProps) => {
  const { t } = useTranslation();
  const router = useRouter();
  const acceptInvite = useAcceptInvite();

  if (acceptInvite.isSuccess) {
    return <Redirect href="/" />;
  }

  if (isNotFound(acceptInvite.error)) {
    return <InvalidInvite />;
  }

  // The joined family becomes the active one just before the mutation is done.
  if (activeFamily !== null && !acceptInvite.isPending) {
    const title = t("join.alreadyIn", { name: activeFamily.name });

    return activeFamily.id === invitedFamily.id ? (
      <EmptyState
        icon="account-check-outline"
        title={title}
        action={{
          label: t("join.continue"),
          onPress: () => router.dismissTo("/"),
        }}
      />
    ) : (
      <EmptyState
        icon="account-group-outline"
        title={title}
        description={t("join.inAnotherFamily", { name: invitedFamily.name })}
        action={{
          label: t("join.openFamily"),
          onPress: () => router.push("/family"),
        }}
      />
    );
  }

  return (
    <JoinForm
      familyName={invitedFamily.name}
      onJoin={() => acceptInvite.mutate({ token, family: invitedFamily })}
      isJoining={acceptInvite.isPending}
      error={acceptInvite.error}
    />
  );
};

type JoinFormProps = {
  familyName: string;
  onJoin: () => void;
  isJoining: boolean;
  error: Error | null;
};

const JoinForm = ({ familyName, onJoin, isJoining, error }: JoinFormProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View style={styles.form}>
      <Icon source="account-group-outline" size={48} color={colors.primary} />
      <Text variant="headlineMedium" style={styles.centered}>
        {t("join.title", { name: familyName })}
      </Text>
      <Text
        variant="bodyLarge"
        style={[styles.centered, { color: colors.onSurfaceVariant }]}
      >
        {t("join.description")}
      </Text>
      {error !== null && (
        <HelperText type="error" accessibilityLiveRegion="polite">
          {errorMessage(error)}
        </HelperText>
      )}
      <Button
        mode="contained"
        onPress={onJoin}
        loading={isJoining}
        disabled={isJoining}
        style={styles.fullWidth}
      >
        {t("join.join")}
      </Button>
    </View>
  );
};

const InvalidInvite = () => {
  const { t } = useTranslation();

  return (
    <EmptyState
      icon="link-off"
      title={t("join.invalid.title")}
      description={t("join.invalid.description")}
    />
  );
};

const isNotFound = (error: Error | null): boolean =>
  error instanceof ApiError && error.status === 404;

const styles = StyleSheet.create({
  form: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  centered: {
    textAlign: "center",
  },
  fullWidth: {
    alignSelf: "stretch",
  },
});
