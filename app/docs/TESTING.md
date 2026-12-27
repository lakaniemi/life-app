# App testing

The goal is tests that state a behavior, fail when it breaks, and are cheap to change with the code. Shared helpers are in `src/testing/`. `src/features/families/join-screen.test.tsx` and `family-screen.test.tsx` are the models to copy.

## Principles

- **Every test names a behavior from the spec, and you can name the bug it would catch.** If you can't, don't write it.
- **No prop-echo tests for `ui/` components.** "Renders the title it was given" is covered by every screen that uses the component. Test a `ui/` component for logic of its own, such as the snackbar's queue.
- **Test at the lowest level that can see the behavior**, and only there.

## Levels

1. **Unit.** Pure functions, zod schemas (such as an enum's unknown-value fallback) and stores. No rendering.
2. **Hook** (`renderHook`). Logic that has no screen of its own, such as `useOptimisticMutation`.
3. **Screen.** One screen with a real query client and a faked API. Its states (loading, empty, error, offline), copy, forms, and optimistic changes with rollback and Retry.
4. **Navigation.** The real root layout and router, rendered with `renderApp` (`src/testing/render-app.tsx`, on `renderRouter` from `expo-router/testing-library`). Anything about where the user ends up, or what Back does. The test file repeats the `jest.mock` lines listed in `src/testing/mock-app-shell.tsx`, switches the session with `setSession`, and fakes the API with `mockApi` like a screen test. The models are `features/session/sign-in-guard.test.tsx` and, in `features/families/`, `family-guard.test.tsx`, `invite-navigation.test.tsx` and `invite-after-sign-in.test.tsx`.

**Where the user ends up is tested only at navigation level.** A screen test doesn't also assert `dismissTo`, `Redirect` or a `push` that follows one: the mock call proves the code was written, not that the user arrives. A plain "pressing X opens Y" `mockRouter.push` assertion in a screen test is fine.

## Network

- **Mock only `@/api/client`, through `mockApi`** (`src/testing/mock-api.ts`). The file keeps `jest.mock("@/api/client")`, and `mockApi({ "GET /families": () => ({ families: [family()] }) })` in `beforeEach` installs the routes. Never write a `mockImplementation` that dispatches on the path.
  - **A request without a route fails the test**, so a method or path is asserted just by routing it. Routes have literal paths, since fixtures have fixed ids.
  - **Answers are parsed with the request's real schema**, and one that doesn't match fails the test. Fixtures can't drift from the schemas.
  - `api.on(route, handler)` replaces a handler, `api.once` answers only the next request (fail, then Retry), and `api.requests(route)` lists the bodies sent.
  - **A request the test answers itself is a controlled route:** `controlled(answer)`, then `api.pending(route)[0].succeed()` or `.fail(error)` inside `act`. That is how optimistic changes, rollback and Retry are tested without timers.
  - A handler throws an `ApiError` or `NetworkError` to fail a request, and returns `never()` to keep it loading.
- **Other fetches go through `fetch`, stubbed in one way each.**
  - The release check's `latest.json` is answered with `mockRelease(versionCode)`, `mockNoRelease()`, `mockReleaseCheck(body, status)` or `mockReleaseCheckFailure()` (`mock-release.ts`). Each returns the `fetch` mock. The running build that the check compares with comes from `mockExpoApplication()` in the same file.
  - The tests of `src/api/client.ts` itself spy on `fetch` and answer with a real `Response`. Nothing else does: a feature's `api.ts` is tested through `mockApi`.

## Shared helpers

- **Render with `renderScreen`** (`render-screen.tsx`), which provides the query client, Paper and the snackbar, and returns the query client. A feature's own provider, such as `ActiveFamilyProvider`, goes around the screen in the test. Never rebuild the providers or call `new QueryClient` in a test file; pass `createTestQueryClient()` to start with cached data.
  - A hook without a screen is rendered with `renderHookWithProviders`, in the same providers.
  - A test that renders a route tree with `renderRouter` wraps its layout in `TestProviders`.
  - `press(name)` presses the button with that name.
- **Fixtures come from the typed builders** (`fixtures.ts`): `user()`, `family()`, `member()`, `health()`, with overrides. No untyped object literals for API data, and no `as never`.
- **`deferred()` and `never()`** (`promises.ts`) replace hand-built promises for what isn't an API request.
- **A helper needed in a second file moves to `src/testing/`**, which may import from any layer. App code never imports it (enforced by lint).

## What may be mocked

- Native and Expo modules, the API client, the router and the session.
- **The router:** tests that render a route tree get the real one. A screen test that calls `useRouter` adds the one-line mock described in `src/testing/mock-router.ts` and asserts on `mockRouter`.
- **Mocking a sibling hook of the unit under test needs a comment** saying where that hook is tested.
- Mock calls are cleared between tests (`clearMocks`), so no file resets them by hand.

## Structure

- Every test is in a `describe` named for the unit under test: one per unit when a file tests several. A screen test can group by scenario ("when the update is required"). At most one nested level.
- No `describe.each` crossed with `test.each`: nobody can tell which case failed, or why it exists.
- Split a file past about 300 lines, by flow or by component. Setup that the split files share goes in a `test-utils.tsx` beside them, as in `features/families/`.
- `test`, not `it`.
- No test depends on another having run first. Module state is reset with `jest.isolateModules`.

## Interaction and async

- **Always `await` `fireEvent`, `render` and `act`:** in RNTL 14 they are async.
- `findBy` for something that appears. `waitFor` for something that disappears, or for state outside the UI.
- **A "nothing happened" assertion first waits for something positive** that happens after the request settles. Otherwise it passes before the code has run.
- No `getByTestId` or `.props` without a comment saying why role and text can't find it.

## Copy

Assert a full sentence in the one test that owns it, and a stable fragment (`/Couldn't connect/`) elsewhere, so that rewording changes one test.

## Known traps

- **An `act` that isn't awaited breaks the tests after it.** RNTL logs an error, which fails that test, and later tests in the file fail because their effects never flush.
- **Paper's `List.Item` rows can't be found by role.** Find them by their text.
- **An unexpected `console.error` or `console.warn` fails the test** (`jest.setup.ts`). A test that expects one mocks the method itself.
- **Paper components need `TestPaperProvider`**, where animations take no time. `renderScreen` includes it.

## Coverage

There's no threshold. Coverage is for finding untested files and branches, not a number to raise. Run it with `npm test -- --coverage`. `collectCoverageFrom` in `package.json` counts every source file, so one that no test loads shows as 0% instead of being left out. Route files that only render a screen, and the composition root (`ui/app-providers.tsx`), are expected there.

## Specs

A slice's app acceptance criteria name the tests that cover them.
