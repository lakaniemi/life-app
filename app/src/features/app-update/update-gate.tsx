import type { ReactNode } from "react";

import { useIsAppOutdated } from "@/api/compat";
import { InstallUpdateScreen } from "@/features/app-update/install-update-screen";

export const UpdateGate = ({ children }: { children: ReactNode }) => {
  const isOutdated = useIsAppOutdated();

  return isOutdated ? <InstallUpdateScreen required /> : children;
};
