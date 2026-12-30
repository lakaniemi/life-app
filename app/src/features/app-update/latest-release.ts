import { skipToken } from "@tanstack/react-query";
import { nativeBuildVersion } from "expo-application";
import { z } from "zod";

import { useApiQuery } from "@/api/use-api-query";
import { latestReleaseUrl } from "@/lib/config";

// As the staleTime, this is also the throttle: returning to the foreground
// refetches only a stale query.
const checkIntervalMs = 60 * 60 * 1000;

// React Native's fetch has no timeout of its own.
const requestTimeoutMs = 10_000;

const latestReleaseSchema = z.object({
  version: z.string(),
  versionCode: z.number().int().positive(),
});

export type LatestRelease = z.infer<typeof latestReleaseSchema>;

export const appUpdateKeys = {
  latestRelease: () => ["app-update", "latest-release"] as const,
};

// Every failure is null, not an error: to the user they all mean nothing to
// see. Hence a plain fetch, not apiFetch. Not undefined, which TanStack Query
// doesn't accept from a query.
export const fetchLatestRelease = async (
  url: string,
): Promise<LatestRelease | null> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, requestTimeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      return null;
    }
    // GitHub serves release assets as application/octet-stream.
    const parsed = latestReleaseSchema.safeParse(
      JSON.parse(await response.text()),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
};

const ownVersionCode = (): number | undefined => {
  const code = Number(nativeBuildVersion);
  return Number.isInteger(code) && code > 0 ? code : undefined;
};

export const isNewer = (
  latest: LatestRelease,
  ownCode: number | undefined,
): boolean => ownCode !== undefined && latest.versionCode > ownCode;

export const useNewerRelease = () => {
  // A local copy, as TypeScript doesn't narrow an import inside a callback.
  const url = latestReleaseUrl;

  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- the URL is fixed at build time
  return useApiQuery({
    queryKey: appUpdateKeys.latestRelease(),
    queryFn: url === undefined ? skipToken : () => fetchLatestRelease(url),
    staleTime: checkIntervalMs,
    // What is newer depends on the running build, and an old answer would
    // show a banner offline at launch, where Install can't work.
    meta: { persist: false },
    select: (latest) =>
      latest && isNewer(latest, ownVersionCode()) ? latest : undefined,
  });
};
