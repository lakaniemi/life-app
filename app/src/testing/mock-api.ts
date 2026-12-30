import type { z } from "zod";

import { apiFetch } from "@/api/client";
import { ApiError } from "@/api/errors";

type Route = `${"GET" | "POST" | "PUT" | "PATCH" | "DELETE"} /${string}`;

type ApiRequest = { body: unknown };

// Returns the response body, or a promise of it. Throws or rejects with an
// ApiError or a NetworkError to fail the request.
type Handler = (request: ApiRequest) => unknown;

type ControlledRoute = { answer: Handler };

type PendingRequest = ApiRequest & {
  succeed: () => void;
  fail: (error?: Error) => void;
};

type RequestOptions = NonNullable<Parameters<typeof apiFetch>[2]>;

// A route whose requests wait until the test answers them, through
// `api.nextPending(route)`. `succeed()` answers with what `answer` returns then.
export const controlled = (
  answer: Handler = () => undefined,
): ControlledRoute => ({ answer });

// Fakes the API for a test file that has `jest.mock("@/api/client")`. Routes
// are "METHOD /path" with literal paths. A request to any other route fails the
// test, and so does an answer that doesn't match the schema of its request.
export const mockApi = (
  routes: Partial<Record<Route, Handler | ControlledRoute>>,
) => {
  const handlers = new Map(Object.entries(routes));
  const nextHandlers = new Map<string, Handler>();
  const requests = new Map<string, ApiRequest[]>();
  const pending = new Map<string, PendingRequest[]>();

  const listIn = <T>(lists: Map<string, T[]>, route: string) => {
    if (!lists.has(route)) {
      lists.set(route, []);
    }
    return lists.get(route)!;
  };

  const waitForTest = (route: string, request: ApiRequest, answer: Handler) =>
    new Promise((resolve, reject) => {
      const stillPending = listIn(pending, route);
      const markAnswered = () =>
        stillPending.splice(stillPending.indexOf(pendingRequest), 1);
      const pendingRequest: PendingRequest = {
        ...request,
        succeed: () => {
          markAnswered();
          resolve(answer(request));
        },
        fail: (error = new ApiError(500, "internal", "Internal error")) => {
          markAnswered();
          reject(error);
        },
      };
      stillPending.push(pendingRequest);
    });

  const respond = async <T>(
    path: string,
    schema: z.ZodType<T>,
    { method = "GET", body }: RequestOptions = {},
  ): Promise<T> => {
    const route = `${method} ${path}`;
    const handler = nextHandlers.get(route) ?? handlers.get(route);
    nextHandlers.delete(route);
    if (handler === undefined) {
      // A rejection alone would only show the screen's error state. An
      // unexpected console.error fails the test (jest.setup.ts).
      console.error(`Unhandled request: ${route}`);
      throw new Error(`Unhandled request: ${route}`);
    }

    const request = { body };
    listIn(requests, route).push(request);
    const answer =
      typeof handler === "function"
        ? await handler(request)
        : await waitForTest(route, request, handler.answer);

    const parsed = schema.safeParse(answer);
    if (!parsed.success) {
      console.error(
        `The answer to ${route} doesn't match its schema: ${parsed.error.message}`,
      );
      throw parsed.error;
    }
    return parsed.data;
  };

  jest.mocked(apiFetch).mockImplementation(respond);

  return {
    // Replaces the route's handler, or adds the route.
    on: (route: Route, handler: Handler | ControlledRoute) => {
      handlers.set(route, handler);
    },
    // Answers only the next request to the route, before its own handler.
    once: (route: Route, handler: Handler) => {
      nextHandlers.set(route, handler);
    },
    // Every request made to the route so far, oldest first.
    requests: (route: Route) => listIn(requests, route),
    // The requests to a controlled route that the test hasn't answered yet.
    pending: (route: Route) => listIn(pending, route),
    // The oldest of them, to answer it.
    nextPending: (route: Route) => {
      const [oldest] = listIn(pending, route);
      if (oldest === undefined) {
        throw new Error(`No pending request: ${route}`);
      }
      return oldest;
    },
  };
};
