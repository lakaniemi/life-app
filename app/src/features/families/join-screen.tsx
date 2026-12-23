import { Redirect, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, View } from "react-native";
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

  // Also with a cached preview, from when the invite still worked.
  if (isNotFound(preview.error)) {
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

  const invitedFamily = preview.data.family;

  return (
    <Invitation
      token={token}
      invitedFamily={invitedFamily}
      isMember={families.data.families.some(({ id }) => id === invitedFamily.id)}
      activeFamily={activeFamily}
    />
  );
};

type InvitationProps = {
  token: string;
  invitedFamily: InvitedFamily;
  // Of the invited family.
  isMember: boolean;
  activeFamily: Family | null;
};

const Invitation = ({
  token,
  invitedFamily,
  isMember,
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

  // Not while joining: the user becomes a member just before the mutation is
  // done.
  if (isMember && !acceptInvite.isPending) {
    return (
      <InvitationLayout
        familyName={invitedFamily.name}
        description={t("join.alreadyMember")}
        actionLabel={t("join.continue")}
        onAction={() => router.dismissTo("/")}
      />
    );
  }

  if (activeFamily !== null && !acceptInvite.isPending) {
    // Closes the invite first: nothing opens on top of it, or going back would
    // return to it.
    const openCurrentFamily = () => {
      router.dismissTo("/");
      router.push("/family");
    };

    return (
      <InvitationLayout
        familyName={invitedFamily.name}
        description={t("join.inAnotherFamily", { name: activeFamily.name })}
        actionLabel={t("join.openCurrentFamily")}
        onAction={openCurrentFamily}
      />
    );
  }

  return (
    <InvitationLayout
      familyName={invitedFamily.name}
      description={t("join.description")}
      actionLabel={t("join.join")}
      onAction={() => acceptInvite.mutate({ token, family: invitedFamily })}
      isPending={acceptInvite.isPending}
      error={acceptInvite.error}
    />
  );
};

type InvitationLayoutProps = {
  familyName: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  isPending?: boolean;
  error?: Error | null;
};

// The invitation reads the same whatever the user's situation. Only what they
// can do about it differs.
const InvitationLayout = ({
  familyName,
  description,
  actionLabel,
  onAction,
  isPending = false,
  error = null,
}: InvitationLayoutProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const secondaryText = [styles.centered, { color: colors.onSurfaceVariant }];

  return (
    <ScrollView contentContainerStyle={styles.invitation}>
      <Icon source="account-group-outline" size={48} color={colors.primary} />
      <View style={styles.heading}>
        <Text variant="bodyLarge" style={secondaryText}>
          {t("join.invitedTo")}
        </Text>
        <Text variant="headlineMedium" style={styles.centered}>
          {familyName}
        </Text>
      </View>
      <Text variant="bodyLarge" style={secondaryText}>
        {description}
      </Text>
      {error !== null && (
        <HelperText type="error" accessibilityLiveRegion="polite">
          {errorMessage(error)}
        </HelperText>
      )}
      <Button
        mode="contained"
        onPress={onAction}
        loading={isPending}
        disabled={isPending}
        style={styles.fullWidth}
      >
        {actionLabel}
      </Button>
    </ScrollView>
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
  invitation: {
    // Fills the screen to center the content, and scrolls when it doesn't fit.
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 24,
  },
  heading: {
    gap: 8,
  },
  centered: {
    textAlign: "center",
  },
  fullWidth: {
    alignSelf: "stretch",
  },
});
