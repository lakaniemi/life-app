import { z } from "zod";

import {
  appCompatLevel,
  appCompatLevelHeader,
  appOutdatedCode,
  markAppOutdated,
} from "@/api/compat";
import { ApiError, NetworkError } from "@/api/errors";
import { getSessionToken, notifySessionRejected } from "@/api/session-token";
import { apiUrl } from "@/lib/config";

// React Native's fetch has no timeout of its own, so on a flaky connection a
// request could otherwise hang until the OS gives up.
const requestTimeoutMs = 15_000;

const unauthorizedCode = "unauthorized";

const forbiddenOrNotFoundListeners = new Set<(path: string) => void>();

// api/ doesn't know what a path's 403 or 404 means, so the features that do
// register here.
export const onForbiddenOrNotFound = (listener: (path: string) => void) => {
  forbiddenOrNotFoundListeners.add(listener);
  return () => {
    forbiddenOrNotFoundListeners.delete(listener);
  };
};

const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    fields: z
      .array(z.object({ field: z.string(), rule: z.string() }))
      .optional(),
  }),
});

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
};

// Throws ApiError for an error status and NetworkError when there's no
// response. A 204 is parsed as `undefined` (use `z.void()`).
export const apiFetch = async <T>(
  path: string,
  schema: z.ZodType<T>,
  options: RequestOptions = {},
): Promise<T> => {
  // Read once, so that a 401 is matched with the token this request sent.
  const token = getSessionToken();
  const response = await send(path, options, token);

  if (!response.ok) {
    const error = await toApiError(response);
    // Here rather than in the query cache, so that every kind of request is
    // covered, mutations and one-off calls included.
    if (error.code === appOutdatedCode) {
      markAppOutdated();
    }
    // A 401 without the API's error envelope comes from something in between,
    // such as a proxy.
    if (error.status === 401 && error.code === unauthorizedCode && token) {
      notifySessionRejected(token);
    }
    if (error.status === 403 || error.status === 404) {
      forbiddenOrNotFoundListeners.forEach((listener) => {
        listener(path);
      });
    }
    throw error;
  }
  if (response.status === 204) {
    return schema.parse(undefined);
  }
  return schema.parse(await readJson(response, options.method ?? "GET", path));
};

// The API always answers in JSON, so a body that isn't means the request
// never reached it: typically a captive portal's login page.
const readJson = async (
  response: Response,
  method: string,
  path: string,
): Promise<unknown> => {
  try {
    return await response.json();
  } catch {
    throw new NetworkError(`${method} ${path} got a response that isn't JSON`);
  }
};

const send = async (
  path: string,
  { method = "GET", body, signal }: RequestOptions,
  token: string | undefined,
): Promise<Response> => {
  const controller = new AbortController();
  const abort = () => {
    controller.abort();
  };
  const timeout = setTimeout(abort, requestTimeoutMs);
  if (signal?.aborted) {
    abort();
  }
  signal?.addEventListener("abort", abort);

  const headers: Record<string, string> = {
    Accept: "application/json",
    [appCompatLevelHeader]: String(appCompatLevel),
  };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    return await fetch(`${apiUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    // A cancellation by the caller is passed on as it is, for TanStack Query
    // to recognize. Anything else means no response.
    if (signal?.aborted) {
      throw error;
    }
    if (controller.signal.aborted) {
      throw new NetworkError(`${method} ${path} timed out`, {
        timedOut: true,
      });
    }
    throw new NetworkError(
      `${method} ${path} got no response: ${String(error)}`,
    );
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
};

const toApiError = async (response: Response): Promise<ApiError> => {
  const json: unknown = await response.json().catch(() => undefined);
  const envelope = errorEnvelopeSchema.safeParse(json);
  if (!envelope.success) {
    return new ApiError(
      response.status,
      "unknown",
      `HTTP ${response.status} without an error envelope`,
    );
  }
  const { code, message, fields } = envelope.data.error;
  return new ApiError(response.status, code, message, fields);
};
