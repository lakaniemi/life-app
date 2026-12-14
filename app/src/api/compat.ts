import { createExternalStore, useExternalStore } from "@/lib/external-store";

// Bump it in the update that starts depending on a breaking API change.
export const appCompatLevel = 1;

export const appCompatLevelHeader = "App-Compat-Level";

export const appOutdatedCode = "app_outdated";

// Never reset: only a new version of the app fixes it.
const isOutdated = createExternalStore(false);

export const markAppOutdated = () => {
  if (!isOutdated.get()) {
    isOutdated.set(true);
  }
};

export const useIsAppOutdated = () => useExternalStore(isOutdated);
