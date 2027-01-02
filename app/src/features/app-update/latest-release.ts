import { queryOptions } from "@tanstack/react-query";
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

// Every failure is null, not an error, because the user is never told why a
// check failed. Hence a plain fetch, not apiFetch. Not undefined, which
// TanStack Query doesn't accept from a query.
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

const latestReleaseQuery = queryOptions({
  queryKey: appUpdateKeys.latestRelease(),
  queryFn: () =>
    latestReleaseUrl === undefined
      ? null
      : fetchLatestRelease(latestReleaseUrl),
  staleTime: checkIntervalMs,
  // What is newer depends on the running build, and an old answer would
  // show a banner offline at launch, where Install can't work.
  meta: { persist: false },
});

export const useNewerRelease = () =>
  useApiQuery({
    ...latestReleaseQuery,
    select: (latest) =>
      latest && isNewer(latest, ownVersionCode()) ? latest : undefined,
  });

type UpdateCheck =
  | { status: "failed" }
  | { status: "upToDate" }
  | { status: "available"; release: LatestRelease };

// For a user who asks, and so has to be told also when the check failed or
// found nothing.
export const useUpdateCheck = () =>
  useApiQuery({
    ...latestReleaseQuery,
    select: (latest): UpdateCheck => {
      if (latest === null) {
        return { status: "failed" };
      }
      return isNewer(latest, ownVersionCode())
        ? { status: "available", release: latest }
        : { status: "upToDate" };
    },
  });
