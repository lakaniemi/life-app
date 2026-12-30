# App testing

The goal is tests that state a behavior, fail when it breaks, and are cheap to change with the code.

## Principles

- **Every test names a behavior from the spec, and you can name the bug it would catch.** If you can't, don't write it.
- **Each behavior is tested at one level**, the one that fails when it breaks.
- **No prop-echo tests for `ui/` components.** "Renders the title it was given" is covered by every screen that uses the component. Test a `ui/` component for logic of its own, such as a queue.

## Levels

**Screen tests are the default**, because most of the app's behavior is a screen reacting to the API.

- **Screen.** One screen with a real query client and a faked API. Its states (loading, empty, error, offline), copy, forms, and optimistic changes with rollback and Retry.
- **Unit**, for logic that has no screen or has many input cases: pure functions, zod schemas and stores. No rendering.
- **Hook**, for logic that screens share and that has no screen of its own.
- **Navigation**, only for where the user ends up and what Back does. The real root layout and router, rendered with `renderApp`.

**Where the user ends up is tested only at navigation level.** A screen test doesn't assert `dismissTo`, `Redirect` or a `push` that follows one: the mock call proves the code was written, not that the user arrives. A plain "pressing X opens Y" assertion on the router mock is fine in a screen test.

Don't go lower than the behavior lives either: a unit test of something that only breaks when a screen, the cache and a request meet passes while the app is broken.

## Network

- **Fake only `@/api/client`, through `mockApi`.** Never write a `mockImplementation` that dispatches on the path.
  - A request without a route fails the test, so routing a request is what asserts its method and path.
  - Answers are parsed with the request's real schema, so test data can't drift from the schemas.
- **A request the test answers itself is a `controlled` route**, answered inside `act`. That is how optimistic changes, rollback and Retry are tested without timers.
- **A `fetch` that doesn't go through the API client gets one shared helper**, which answers with a real `Response`. No test builds a response object by hand.

## Helpers

- **Shared helpers are in `src/testing/`, and each file documents itself.** Read the folder before writing a test, and use what's there.
- **Render through the shared helpers** (`renderScreen`, `renderHookWithProviders`, `renderApp`), which provide what every screen has in the app. Never rebuild the providers or call `new QueryClient` in a test file. A feature's own provider goes around the screen in the test.
- **API data comes from the typed fixture builders**, named `…Fixture`, with overrides. No untyped object literals and no casts for API data.
- **A helper that one feature's tests share stays beside them**, in a `test-utils.tsx`. It moves to `src/testing/` when a second feature or layer needs it. `src/testing/` may import from any layer. App code imports neither (enforced by lint).

## What may be mocked

- Native and Expo modules, the API client, the router and the session.
- **The router:** a navigation test gets the real one. A screen test that needs `useRouter` uses the shared router mock.
- **Mocking a sibling hook of the unit under test needs a comment** saying where that hook is tested.
- Mock calls are cleared between tests (`clearMocks`), so no file clears them by hand. Resetting an implementation is still the file's job.
- `jest.mock` is hoisted above the imports, so a shared mock factory is loaded inside it with `jest.requireActual`, given the module's type (`requireActual<typeof MockRouter>`). Without it, the result is `any`.

## Structure

- **A test file covers one unit.** When a file grows long, check whether it tests several (separate source files, or flows that share no setup) and split along that line. Don't split a file whose tests share one setup just to shorten it.
- Every test is in a `describe` named for the unit under test: one per unit when a file tests several. A screen test can group by scenario ("when the update is required"). At most one nested level.
- No `describe.each` crossed with `test.each`: nobody can tell which case failed, or why it exists.
- `test`, not `it`.
- No test depends on another having run first. Module state is reset with `jest.isolateModules`.
- A test that needs a fresh module registry together with React gets its own file. `jest.isolateModules` would load a second copy of React, which breaks hooks.

## Interaction and async

- **Always `await` `fireEvent`, `render` and `act`:** in RNTL 14 they are async.
- `findBy` for something that appears. `waitFor` for something that disappears, or for state outside the UI.
- **A "nothing happened" assertion first waits for something positive** that happens after the request settles. Otherwise it passes before the code has run.
- No `getByTestId` or `.props`, unless role and text can't find it. Lint rejects them, so the comment that disables the rule says why.

## Copy

Assert a full sentence in the one test that owns it, and a stable fragment (`/Couldn't connect/`) elsewhere, so that rewording changes one test.

## Known traps

- **An `act` that isn't awaited breaks the tests after it.** RNTL logs an error, which fails that test, and later tests in the file fail because their effects never flush.
- **Paper's `List.Item` rows can't be found by role.** Find them by their text.
- **An unexpected `console.error` or `console.warn` fails the test** (`jest.setup.ts`). A test that expects one mocks the method itself.
- **Paper's animations must take no time in a test**, or they run on after it. The shared render helpers see to that.

## Coverage

There's no threshold. Coverage is for finding untested files and branches, not a number to raise. Run it with `npm test -- --coverage`. Every source file is counted, so one that no test loads shows as 0%.

## Specs

A slice's app acceptance criteria name the tests that cover them.
