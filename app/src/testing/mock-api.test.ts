import { z } from "zod";

import { apiFetch } from "@/api/client";
import { ApiError } from "@/api/errors";
import { controlled, mockApi } from "@/testing/mock-api";

jest.mock("@/api/client");

const itemSchema = z.object({ item: z.object({ name: z.string() }) });

const expectConsoleError = () =>
  jest.spyOn(console, "error").mockImplementation(() => {});

describe("mockApi", () => {
  test("answers a request with its route's handler, parsed with the schema", async () => {
    mockApi({ "GET /items/i1": () => ({ item: { name: "Milk", extra: 1 } }) });

    await expect(apiFetch("/items/i1", itemSchema)).resolves.toEqual({
      item: { name: "Milk" },
    });
  });

  test("fails the test for a request without a route", async () => {
    const consoleError = expectConsoleError();
    mockApi({ "GET /items/i1": () => ({ item: { name: "Milk" } }) });

    await expect(
      apiFetch("/items/i1", itemSchema, { method: "DELETE" }),
    ).rejects.toThrow("Unhandled request: DELETE /items/i1");
    expect(consoleError).toHaveBeenCalledWith(
      "Unhandled request: DELETE /items/i1",
    );
  });

  test("fails the test for an answer that doesn't match the schema", async () => {
    const consoleError = expectConsoleError();
    mockApi({ "GET /items/i1": () => ({ item: { title: "Milk" } }) });

    await expect(apiFetch("/items/i1", itemSchema)).rejects.toThrow(z.ZodError);
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining("GET /items/i1 doesn't match its schema"),
    );
  });

  test("rejects with what a handler throws", async () => {
    const notFound = new ApiError(404, "not_found", "Not found");
    mockApi({
      "GET /items/i1": () => {
        throw notFound;
      },
    });

    await expect(apiFetch("/items/i1", itemSchema)).rejects.toBe(notFound);
  });

  test("records the requests made to a route", async () => {
    const api = mockApi({ "POST /items": () => undefined });

    await apiFetch("/items", z.void(), { method: "POST", body: { name: "a" } });
    await apiFetch("/items", z.void(), { method: "POST", body: { name: "b" } });

    expect(api.requests("POST /items")).toEqual([
      { body: { name: "a" } },
      { body: { name: "b" } },
    ]);
    expect(api.requests("GET /items")).toEqual([]);
  });

  test("answers with a replaced handler, and once with a one-off", async () => {
    const api = mockApi({
      "GET /items/i1": () => ({ item: { name: "Milk" } }),
    });
    const nameOf = async () =>
      (await apiFetch("/items/i1", itemSchema)).item.name;

    api.on("GET /items/i1", () => ({ item: { name: "Eggs" } }));
    api.once("GET /items/i1", () => ({ item: { name: "Salt" } }));

    expect(await nameOf()).toBe("Salt");
    expect(await nameOf()).toBe("Eggs");
  });

  test("holds a controlled request until the test answers it", async () => {
    const api = mockApi({
      "PATCH /items/i1": controlled(({ body }) => ({ item: body })),
    });
    const first = apiFetch("/items/i1", itemSchema, {
      method: "PATCH",
      body: { name: "Milk" },
    });
    const second = apiFetch("/items/i1", itemSchema, {
      method: "PATCH",
      body: { name: "Eggs" },
    });
    expect(api.pending("PATCH /items/i1")).toHaveLength(2);

    api.nextPending("PATCH /items/i1").succeed();
    await expect(first).resolves.toEqual({ item: { name: "Milk" } });
    expect(api.pending("PATCH /items/i1")).toMatchObject([
      { body: { name: "Eggs" } },
    ]);

    api.nextPending("PATCH /items/i1").fail();
    await expect(second).rejects.toMatchObject({ status: 500 });
    expect(api.pending("PATCH /items/i1")).toEqual([]);
    expect(api.requests("PATCH /items/i1")).toHaveLength(2);
  });
});
