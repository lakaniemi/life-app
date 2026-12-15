import { createContext, useContext, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { errorMessage } from "@/api/error-message";
import { isWaitingForConnection } from "@/api/query-state";
import { useFamilies, type Family } from "@/features/families/api";
import { ErrorState } from "@/ui/error-state";
import { LoadingState } from "@/ui/loading-state";

const ActiveFamilyContext = createContext<Family | null>(null);

type FamilyGateProps = {
  children: ReactNode;
  // Shown to a user who has no family.
  fallback: ReactNode;
};

// Renders its children only once there's an active family, which they read
// with useActiveFamily.
export const FamilyGate = ({ children, fallback }: FamilyGateProps) => {
  const { t } = useTranslation();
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

  const activeFamily = families.data.families.at(0);
  if (activeFamily === undefined) {
    return fallback;
  }

  return (
    <ActiveFamilyContext.Provider value={activeFamily}>
      {children}
    </ActiveFamilyContext.Provider>
  );
};

export const useActiveFamily = (): Family => {
  const family = useContext(ActiveFamilyContext);
  if (family === null) {
    throw new Error("useActiveFamily must be used inside a FamilyGate");
  }
  return family;
};
