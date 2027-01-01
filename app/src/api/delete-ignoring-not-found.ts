import { z } from "zod";

import { apiFetch } from "@/api/client";
import { isNotFoundError } from "@/api/errors";

// For a repeated delete: a 404 means an earlier attempt succeeded and only its
// answer was lost.
export const deleteIgnoringNotFound = async (path: string) => {
  try {
    await apiFetch(path, z.void(), { method: "DELETE" });
  } catch (error) {
    if (!isNotFoundError(error)) {
      throw error;
    }
  }
};
