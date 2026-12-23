import { createContext, useContext, type ReactNode } from "react";

import { useFamilies, type Family } from "@/features/families/api";
import { useNoticeLostAccess } from "@/features/families/lost-access";
import { useSession } from "@/features/session/session-provider";

const ActiveFamilyContext = createContext<Family | null>(null);

// Above the navigator, so that the route guard and the screens it protects
// always agree on whether there's a family.
export const ActiveFamilyProvider = ({ children }: { children: ReactNode }) => {
  const isSignedIn = useSession().status === "signedIn";
  const families = useFamilies({ enabled: isSignedIn });
  useNoticeLostAccess();
  // Signing out clears the cache, but this query keeps its last result.
  const activeFamily = isSignedIn ? families.data?.families.at(0) : undefined;

  return (
    <ActiveFamilyContext.Provider value={activeFamily ?? null}>
      {children}
    </ActiveFamilyContext.Provider>
  );
};

// For screens outside the family guard. Null also while the families are still
// unknown.
export const useActiveFamilyIfAny = (): Family | null =>
  useContext(ActiveFamilyContext);

// For the route guard.
export const useHasFamily = (): boolean => useActiveFamilyIfAny() !== null;

// For screens behind the route guard, where there always is one.
export const useActiveFamily = (): Family => {
  const family = useContext(ActiveFamilyContext);
  if (family === null) {
    throw new Error("useActiveFamily needs a screen behind the family guard");
  }
  return family;
};
