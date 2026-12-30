import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { List, useTheme } from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { isWaitingForConnection } from "@/api/query-state";
import { useFamilies } from "@/features/families/api";
import {
  FamilySetupPage,
  FamilySetupStep,
} from "@/features/families/family-setup-layout";
import { ErrorState } from "@/ui/error-state";
import { LoadingState } from "@/ui/loading-state";

type FamilySetupScreenProps = {
  banner?: ReactNode;
};

// Where a signed-in user is while the app knows of no family of theirs: there
// is none, or the list hasn't loaded yet. The route guard opens Home as soon
// as there is one.
export const FamilySetupScreen = ({ banner }: FamilySetupScreenProps) => (
  <FamilySetupPage banner={banner}>
    <FamilySetup />
  </FamilySetupPage>
);

const FamilySetup = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const families = useFamilies();

  if (isWaitingForConnection(families)) {
    return <ErrorState message={t("errors.offline")} />;
  }

  if (families.isPending) {
    return <LoadingState />;
  }

  if (families.isLoadingError) {
    return (
      <ErrorState
        message={errorMessage(families.error)}
        onRetry={() => void families.refetch()}
      />
    );
  }

  return (
    <FamilySetupStep
      title={t("familySetup.title")}
      description={t("familySetup.description")}
    >
      <View style={styles.cards}>
        <ChoiceCard
          icon="home-plus-outline"
          title={t("familySetup.create.title")}
          description={t("familySetup.create.description")}
          onPress={() => {
            router.push("/create-family");
          }}
        />
        <ChoiceCard
          icon="account-multiple-plus-outline"
          title={t("familySetup.join.title")}
          description={t("familySetup.join.description")}
          onPress={() => {
            router.push("/scan-invite");
          }}
        />
      </View>
    </FamilySetupStep>
  );
};

type ChoiceCardProps = {
  icon: string;
  title: string;
  description: string;
  onPress: () => void;
};

// Not Paper's Card, which has no ripple and can't be given the button role.
const ChoiceCard = ({ icon, title, description, onPress }: ChoiceCardProps) => {
  const { colors } = useTheme();

  return (
    <View style={[styles.card, { borderColor: colors.outlineVariant }]}>
      <List.Item
        title={title}
        titleNumberOfLines={0}
        description={description}
        descriptionNumberOfLines={0}
        left={(props) => (
          <List.Icon
            icon={icon}
            color={colors.primary}
            style={[props.style, styles.cardIcon]}
          />
        )}
        right={(props) => (
          <List.Icon
            icon="chevron-right"
            color={props.color}
            style={[props.style, styles.cardIcon]}
          />
        )}
        onPress={onPress}
        accessibilityRole="button"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  cards: {
    gap: 12,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    // Clips the ripple to the rounded corners.
    overflow: "hidden",
  },
  // Paper moves the icons to the top once the description wraps.
  cardIcon: {
    alignSelf: "center",
  },
});
