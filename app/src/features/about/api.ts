import { z } from "zod";

import { apiFetch } from "@/api/client";
import { useApiQuery } from "@/api/use-api-query";

const healthSchema = z.object({
  // The API build's git commit, or "dev" in a local build.
  version: z.string(),
});

export type Health = z.infer<typeof healthSchema>;

const aboutKeys = {
  apiVersion: () => ["about", "api-version"] as const,
};

export const useApiVersion = () =>
  useApiQuery({
    queryKey: aboutKeys.apiVersion(),
    queryFn: ({ signal }) => apiFetch("/health", healthSchema, { signal }),
    // The API may have been deployed since, so a stored version could be wrong.
    meta: { persist: false },
    select: (health) => health.version,
  });
