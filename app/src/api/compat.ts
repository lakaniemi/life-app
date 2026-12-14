import { createExternalStore, useExternalStore } from "@/api/external-store";

// The API compatibility level this build speaks, sent with every request. The
// API turns away levels below its minimum. Bump it in the update that starts
// depending on a breaking API change (docs/ARCHITECTURE.md, "Version
// compatibility").
export const appCompatLevel = 1;

export const appCompatLevelHeader = "App-Compat-Level";

// The error code of a request the API turned away for its level being too low.
export const appOutdatedCode = "app_outdated";

// Whether the API has turned this build away. Never reset: only a new version
// of the app fixes it.
const isOutdated = createExternalStore(false);

export const markAppOutdated = () => {
  if (!isOutdated.get()) {
    isOutdated.set(true);
  }
};

export const useIsAppOutdated = () => useExternalStore(isOutdated);
