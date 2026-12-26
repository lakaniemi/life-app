# API testing strategy

The goal is high confidence from few tests. Most tests exercise endpoints end to end against a real Postgres. Everything else is the exception and needs a reason.

## Principles

- **Test the HTTP contract, not the implementation.** The app depends on routes, status codes and JSON shapes. Tests written against those survive refactoring. Tests of internals break when the code changes, even though nothing a client would notice changed.
- **Use real dependencies over test doubles.** A real database catches constraint, NULL and ordering behavior that a fake gets wrong.
- **Every test must be able to catch a plausible bug.** If you can't name the bug a test would catch, don't write it.

## Layers

In priority order:

1. **Endpoint tests (the default).** These live in `internal/server` and send requests through `server.New(...)` with `httptest`, so routing, middleware, handler, SQL and migrations all run together. Each test gets its own fresh database from `dbtest.New(t)`, so tests can run in parallel with `t.Parallel()`.
   - **Arrange:** seed data directly with sqlc queries. It's fast and makes the setup explicit.
   - **Act and assert:** through HTTP.
     - Check the status code.
     - Each endpoint's happy path asserts the raw JSON with `checkBody`, so a renamed field or enum value fails the test. Decoding into the server's own response structs can't catch that, because the struct tags change with the encoder. Write enum values as literals (`"admin"`), not the Go constants.
     - For a value the server generates (an ID, token or timestamp), put a placeholder in `want`: `anyUUID`, `anyString` or `anyTimestamp`. That still checks the key and the format. Don't copy the value from the response into `want`.
     - Other cases may decode into the response structs and compare with `checkDiff` (a `cmp.Diff` wrapper).
     - Error cases assert `error.code` with `checkErrorCode`, not only the status: the app acts on the code, and a request rejected for the wrong reason should fail.
   - **Side effects:** check a write through a follow-up request when the API exposes the result. Query the database only when it doesn't.
2. **Unit tests.** For pure functions with real branching, such as config loading, validation and domain calculations. No HTTP and no database.
3. **Domain tests against the database.** Only for behavior endpoints can't reach deterministically, such as a concurrent change landing between the middleware and a service call (e.g. `internal/family`'s stale-role test). A rule enforced by a lock gets one concurrent test here, checked once by hand to fail with the lock removed (`TestConcurrentSelfDemotionsKeepOneAdmin`).
4. **Direct query tests.** Only for non-trivial SQL that is awkward to reach through HTTP, such as aggregations or tricky NULL and ordering semantics. A plain CRUD query is covered by the endpoint that uses it.
5. **Migrations** need no tests of their own. Every database test applies all of them.

## Per-endpoint checklist

Write one case per behavior, not one per input combination:

- The happy path.
- One case per *kind* of validation failure (400), e.g. one missing field and one malformed field, not one case for every field.
- Not found (404), for routes with an ID.
- Conflicts (409), where uniqueness or state rules apply.
- **Authorization**, which is the most critical category. This applies to every endpoint that requires auth or acts on owned data, not just one feature:
  - An unauthenticated request is rejected (401).
  - A caller without access is rejected (403 or 404, whichever the API's convention is). This covers another user's or another family's data, and actions that need a role the caller doesn't have.
  - For a route with a child ID under `/families/{familyID}`, a member of family A who uses A's path with family B's resource ID gets 404, and B's data is unchanged. Only members have such routes so far; shopping lists will be the first family-owned resource.

  A missing authorization check is a bug class to test for in every new endpoint.

## Don't test

- **sqlc-generated code.** The endpoint tests cover it.
- **Stdlib behavior**, such as ServeMux's 404 and 405 responses. The happy-path case already proves a route is registered.
- **Log output**, and **exact error wording** unless clients depend on it.
- **Private helpers** that endpoint tests already exercise.
- **Wiring in `cmd/*`.**
- **Whole responses via snapshot or golden files.** Assert the fields that matter.

## Test doubles

Don't use test doubles for the database. Use them only for external services and non-determinism, such as Google token verification or the clock. Put each one behind a small interface defined where it's used, and pass it into `server.New` like any other dependency.

## Conventions

- **Structure:** use table-driven tests when cases share a shape. Otherwise, write separate test functions.
- **Naming:** subtest names describe behavior, e.g. `"other family's list is not found"`.
- **Context and failures:** use `t.Context()`. Use `t.Fatalf` only when the rest of the test can't meaningfully run. Otherwise use `t.Errorf`.
- **Assertions:** use the stdlib, plus `github.com/google/go-cmp` for comparing structs and decoded bodies. Don't add assertion frameworks.
- **Shared helpers:** keep them in `internal/server/helpers_test.go`, e.g. `newTestServer(t)`, its `do(...)` and `seedUser(...)` methods, `newFamilyFixture(t, bobRole)`, and `checkStatus`/`checkBody`/`checkErrorCode`/`checkDiff`/`decode`.

## Coverage

`make cover` shows coverage locally, and `make cover-html` opens the HTML report. On each push, CI comments on the PR with the coverage change of the packages it impacts, compared to `main`. Coverage is measured across all of `internal/` (`-coverpkg`), so endpoint tests count toward the queries they run, not just the handlers.

There's no threshold. Use the report to find untested branches in handlers, not as a number to raise.

## Running

`make db-up`, then `make test`. Tests fail without `TEST_DATABASE_URL`, which `make test` sets to local Postgres. CI runs the same suite against its own Postgres service.
