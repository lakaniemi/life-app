# App architecture

The architectural vision for `app/`, agreed before the first feature was built. It is the baseline to build on, not a frozen contract: when a slice shows a decision is wrong, change it here in the same PR. Behavior a user can observe lives in the specs ([`specs/app-shell.md`](../../specs/app-shell.md) for what crosses features). This doc covers how the app is built.

It holds decisions someone needs before touching the code, with their reasons and the alternatives that were rejected. How a module works today (write ordering, edge cases, file and function names that aren't conventions) belongs in the code and its tests, not here.

Where it describes something that isn't built yet, it says so; what's built next is on the [roadmap](../../specs/README.md#roadmap). Library details (APIs, config keys) are re-checked against the Expo SDK 58 docs when each piece is built.

## 1. Design language

- **Material 3, one design for both platforms.** The app is Android-first; both current users are on Android. M3 is Android's native look, and on iOS a Material app is acceptable for now. One design means no per-platform components.
- **Native navigation chrome.** Expo Router's native stack (and native tabs, once there are tabs) renders the platform's real header, transitions and back gesture. Rebuilding these in JS is where apps start to feel off.
- **React Native Paper** for components and theming. It implements M3 in JS, so it looks the same on both platforms, and its theme is a set of M3 color tokens. Adopted at 5.15 in October 2026, when it had regular releases. 6.0 was in alpha then: an M3 overhaul that removes deprecated APIs, so moving to it is a planned upgrade of its own.
  - **Icons** are Material Design Icons from `@react-native-vector-icons/material-design-icons`, which Paper looks for first. Expo's icon guide marks `@expo/vector-icons` as headed for deprecation.
  - **The navigation theme is mapped from Paper's** in `ui/theme.ts`, because the native header is themed through Expo Router's `ThemeProvider`, not Paper's. Paper's `adaptNavigationTheme` isn't used: its types expect string colors, while React Navigation 7's are `ColorValue`.
  - Alternative: `@expo/ui`, whose universal components render Jetpack Compose on Android and SwiftUI on iOS. They are truly native, but the set is small (19 components), each tree needs a `<Host>`, and there's no documented theming API. Use it only where a native widget clearly beats Paper's, such as a date picker.
- **Layout** is plain `StyleSheet` and flexbox. Paper covers widgets, not layout.
- **Colors:** an M3 "tonal spot" scheme generated from a muted steel-blue seed (`#4A6A8F`) with `@material/material-color-utilities`, the library behind Material Theme Builder, with light and dark variants. The generated tokens are committed as static values in `ui/theme.ts`, and the system setting picks light or dark. No Android dynamic color: the app keeps its own scheme. There's no brand yet, so the seed is the identity for now.
  - **Extended colors.** M3 has no green, so a `success` color set is generated the way Material Theme Builder does for a custom color, from the green `#2E8B3E` harmonized toward the seed. It's for what is positive or on offer, such as an available update.
- **Accessibility:** M3's default contrast, and the system font scale is respected. Icon-only buttons have an `accessibilityLabel`, touch targets are at least 48dp, and status is never conveyed by color alone (a checked item gets a checkmark, not just grey text).

## 2. App shell and navigation

- **Two data scopes, mirroring the API:** family (`/families/{familyID}/…`) and me (`/me`).
- **Active family.** One family at a time is active. Every family-scoped screen reads it with `useActiveFamily()`, never from route params or from the families list. It's the only source of the family's own fields (its name, your role): TanStack Query caches responses, not entities, so a field in two queries could disagree. Family-scoped queries fetch what the list lacks, such as the members, and a change to the family's fields is made in the list. For now it's the first family in the list, and no choice is stored: with a single family, a stored id could never differ from it. A Google-style switcher can later add a stored choice behind the same hook, without changing any screen.
- **A route guard keeps family-scoped screens for users with a family**, like the session's guard. Having a family decides which screens exist, so it's decided once in the root layout, and losing the family closes its screens and clears them from history. `ActiveFamilyProvider` sits above the navigator, so the guard and `useActiveFamily()` can't disagree.
  - **The guard asks whether the app knows of a family**, which the cache can always answer. While it doesn't, the user is on the family setup screen, which has a state for each reason and, having no app bar, its own sign-out ([families.md](../../specs/families.md#ui)).
  - Screens that must open without a family, such as installing an update or joining with an invite, stay outside the guard. So would a personal screen that should work without one.
  - Rejected: a gate component around each screen's content. Every family screen would have to wrap itself and redirect when there's no family, and Home's app bar would flash before setup, because Home would already be open when the list loads.
- **The avatar in Home's app bar** opens the account panel: the name, the active family, About, sign-out, and later settings and the family switch. Profile is not a tab.
- **The account panel is a full-screen route** with a close button instead of a back arrow. It's a `transparentModal` although it's opaque, because that keeps the screen below in place while the panel slides over it. A smaller card was tried first, and replaced because it would get cramped as the panel grows. The route file puts the family row from `families` into the panel from `session`, so neither feature imports the other for it.
- **A dialog is Paper's `Dialog` in a window of its own** (`DialogWindow` in `ui/`, on React Native's `Modal`). Dialogs take plain props, and the component that shows them calls the hooks.
  - Rejected: Paper's `Portal`, which draws the dialog in the same window as the screen. TalkBack's focus then stays on what's behind the dialog, where a double tap still presses it. Moving the focus from JS when the dialog opened only worked after a delay, and until then the double tap still did.
  - **A dialog with a text field doesn't focus it.** The window can't take input yet when it opens, so Android wouldn't show the keyboard. Only a guessed delay worked, which isn't worth saving one tap.
  - **A `ScrollView` around a dialog with a text field needs `keyboardShouldPersistTaps="handled"`.** Touches in the dialog pass through its parents in the React tree, so the first tap on a button would only close the keyboard.
  - The confirm and notice dialogs still use `Portal`, and are to be moved. It renders its children at `PaperProvider`, outside the query provider and the navigator, so queries in them throw.
- **A bottom sheet is a route with `presentation: "formSheet"`**, which is Android's own sheet, with its slide and swipe. Chosen over Paper's `Modal` and `Dialog` after trying all three with a short and a long list.
  - **A sheet only asks.** It closes as soon as it's answered, and the screen below does the waiting and shows a failure. Android always lets the user swipe a sheet away or tap outside it: `react-native-screens` ignores `preventNativeDismiss` there. The screen below follows a mutation that the sheet started through its `mutationKey` (`useMutationState`), because the sheet's own state goes away with it.
- **Home is a dashboard of sections.** Each feature provides its own section (for shopping, `features/shopping/home-section.tsx`), which fetches its own data; Home only arranges them. Sections can be family-scoped or personal. A section is set apart by a background that spans the screen. Cards were tried first, but looked boxy with the lists inside them.
- **Tabs are deferred** until there are at least three real destinations, the minimum for an M3 navigation bar. Until then, features are pushed onto the stack from their section on Home. Because route files are thin (see [Code organization](#6-code-organization)), moving a feature into a tab, or under a broader domain tab, means moving route files, not refactoring the feature.
- **Deep links** use `lifeapp://` (e.g. `lifeapp://join?token=…`). Https App Links need a verified domain and are deferred; switching is cheap because invites expire after 24 hours, so no old link survives the change.
  - **A link opened while signed out is opened again after sign-in.** The sign-in guard redirects and drops it, and Expo Router has nothing built in to bring it back, so the app remembers it and navigates once the user has signed in. An invited user is typically new, so without this most invites would end in family setup, offering to create a family instead. It's kept in memory only: if Android kills the app during sign-in, the user opens the link again.
  - Rejected: the invite's route outside the sign-in guard, showing the sign-in screen itself. It needs nothing remembered, but only solves it for that one route, and the guards would no longer be the one place that decides what a signed-out user sees.
  - **A link from outside opens only `join`.** Expo Router makes every route a link target, but some screens act when they open (`update` downloads the APK, `invite` creates an invite), and some need params that only the app passes. Other links are dropped in `src/app/+native-intent.ts`, before routing: at launch the app starts as usual, and a running app stays where it is. Navigation inside the app doesn't go through it.
  - Rejected: each screen handling being opened by a link, which every new screen would have to remember, and a check of the path in the root layout, which can't tell a link from navigation inside the app.
  - **An invite is a modal: nothing opens on top of it, and leaving it removes it.** It has to be a route, because a link opens it, so its buttons close it before opening another screen. Otherwise Back could return to an invite that has already been dealt with. It isn't `presentation: "modal"`, which changes only how it looks, not what Back does, and needs a screen below: a link can start the app, and joining removes family setup from under it.
- **Scanning a QR code is a screen of our own**, with `expo-camera`'s `CameraView`. The camera permission is asked for when that screen opens. Alternatives: Google's code scanner, which the same library can launch, and `react-native-vision-camera`. Google's needs no permission and no screen, but can't be styled or offer pasting a link instead. VisionCamera decodes with ML Kit like `expo-camera`, but takes four packages that the SDK doesn't version.
- **An invite's QR code is drawn by a component of our own**, with `react-native-svg`, from the matrix that `uqr` encodes. `uqr` has no dependencies, and encoding is a fixed standard, so its rare releases don't matter. Alternative: `react-native-qrcode-svg`, a thin layer over `qrcode` (last released in 2024) that also depends on the deprecated `text-encoding`. The rest of it is logos and gradients.

## 3. Data layer

- **TanStack Query for server state.** Almost all data is server data owned by a family or the user. TanStack Query provides the caching, refetching, optimistic updates with rollback, mutation retries and cache persistence the app needs.
  - Alternatives: SWR (no built-in mutation retry or persistence), RTK Query (brings Redux, for very little client state), and plain `fetch` hooks (we'd rebuild all of the above).
- **Client state is small:** the session (token in `expo-secure-store`), provided through React context. The active family is derived from server state. No Redux or Zustand.
- **The app requires a connection.** The query cache is persisted to the device (AsyncStorage, kept for 7 days, with `gcTime` as long so restored queries survive), so the app starts instantly with the last-known data and shows it read-only when offline. It's cleared on sign-out. Invites are never persisted, because their token lets anyone who has it join. Offline writes are not supported.
- **Retries:** queries and mutations retry twice with backoff, but only failures that can change on a second try: a failed connection, or a 5xx. A 4xx or a schema mismatch fails at once, and so does a timeout, since each retry would wait the full timeout again. TanStack Query doesn't retry mutations by default, so this is set for them too.
- **Mutations are optimistic:** the cache updates at once and the request runs in the background. On final failure the change rolls back and a snackbar offers **Retry**. All of that is in one helper, `useOptimisticMutation`, so a feature's hook says only what to send, how the change looks in the cached query, and what to say when it fails.
  - **Except those that decide which screens the user can reach:** creating, joining, leaving and deleting a family. They wait for the server, with progress in the button that was pressed, because a rollback would throw the user from one screen to another. Finishing a shopping list waits too: it closes the list for the whole family and leads Home, so the user should know that it worked. Deleting a list leads Home too but is optimistic: if it fails, Home only gets the list back, and Retry is enough to finish it.
  - **A rollback restores only what its mutation changed**, not a snapshot of the whole query, which would also undo other changes made meanwhile. No hook describes how to undo. When a later change had already replaced the failed one, nothing on screen changes, and no snackbar is shown.
  - **Each failed change shows its own snackbar.** Merging those of the same query into one was deferred, because several failures in a row are rare.
  - **A refetch mustn't overwrite a change that's still being saved.** A mutation cancels running refetches of the data it changes before updating the cache, and refetches afterwards only if no other mutation in its `scope` is pending.
  - **Signing out, or a 401, clears the snackbars**, whose Retry would otherwise repeat one user's change as the next user. A retry already waiting isn't stopped: clearing TanStack Query's mutation cache only forgets it, and it would run with the token held then. That's accepted, because it takes another user signing in within the few seconds retries last. A wrapper that tied each mutation to its session was built and removed as not worth its complexity.
  - **Mutations are never persisted.** TanStack Query persists paused ones by default, and one restored at the next launch would block its `scope`.
  - **Mutations that could overtake each other share a `scope`**, so they reach the API in the order they were made. For optimistic ones, the scope is the cached query they change. Separate scopes per shopping item would let finishing a list overtake a tick.
  - **Taps on a quantity stepper are collected, and only the last value is saved.** Mutations in a `scope` run one at a time, so a request per tap would hold up every later change to the lists. The number on screen still changes at once. If Android kills the app before the value is sent, the change is lost, which is accepted.
  - **Mutations use `networkMode: "always"`.** TanStack Query's default pauses them while offline and sends them later. That would be an offline write, which the app doesn't support: the change would look saved, and a spinner would never end. With `always` they fail like any other lost connection.
  - **A repeated delete that gets 404 counts as done**, since the first attempt may have succeeded with its answer lost. Leaving a family is such a delete.
- **Freshness:** a 30-second `staleTime`, so moving between screens doesn't refetch every time. Stale queries refetch when the app returns to the foreground (`AppState`, wired into TanStack Query's `focusManager`) and when a screen regains focus. React Navigation keeps the screens below the top of the stack mounted, so feature hooks use `useApiQuery` (enforced by lint) instead of `useQuery`: a screen out of focus stops counting as active, and regaining focus refetches its stale queries. The exception is the families list, which uses plain `useQuery`: the root layout depends on it, and isn't a screen. Home and lists support pull-to-refresh (`RefreshControl`). Home's refetches every active query, so that Home doesn't need to know which ones its sections use. No polling, and no real-time push.
- **Rules for new write endpoints**, so that retries and optimistic updates are safe:
  - **Client-generated UUIDs** for things the app creates, so an item can be edited (or its creation undone) before the server has answered, and a retried creation doesn't create it twice. They come from `expo-crypto`, because Hermes has no `crypto.randomUUID`.
  - **Idempotent writes:** "set `checked` to true", never "toggle". A replayed request gives the same result.
  - **Last write wins** on conflicts.

## 4. API contract

- **`src/api/`** holds a typed `fetch` wrapper and the TanStack Query setup. Each feature declares its response shapes as **hand-written zod schemas**, and the TS types are inferred from them. Responses are parsed at the boundary, so a mismatch with the API fails loudly in one place instead of as `undefined` deep in a screen.
  - Alternatives: plain TS interfaces (drift stays invisible), and an OpenAPI spec with generated types (a third artifact and toolchain to keep in sync; worth revisiting if the API grows much larger or gets a second client).
- **Errors.** The API's envelope is `{"error": {"code", "message", "fields"?}}`. The client turns it into one `ApiError` (status, `code`, `fields`); an error status without the envelope (e.g. a proxy's error page) gets the code `unknown`. A request that doesn't reach the API is a separate `NetworkError` ("Couldn't connect"): no response, a timeout after 15 seconds (React Native's `fetch` has no timeout), or a success that isn't JSON, such as a captive portal's login page.
- **The app owns user-facing copy**, keyed off `code` through i18n. The API's `message` is for developers and is never shown. Unknown codes get a generic message.
- **Any 401 on an authenticated request means signed out.** Sessions are opaque and slide over 90 days, with no refresh tokens (`docs/AUTH.md`), so there's nothing to refresh. The client handles it once, centrally: see [Session lifecycle](#5-session-lifecycle).

## 5. Session lifecycle

- **Cold start:** the splash screen stays up (`SplashScreen.preventAutoHideAsync`) while the app reads the token and restores the persisted cache. Then it hides, and routing takes over. Routing waits for both, because its guards decide by both: without the cache, every launch would pass through family setup. The families list is normally in that cache. Without it, as after signing in, the family setup screen shows a loading state rather than holding the splash screen for a request that can take until the timeout.
- **Optimistic restore:** with a stored token, the app shows the app right away. It doesn't call `/me` first, which would make launch wait on the network and fail offline. If the session was revoked, the first request's 401 signs the user out.
- **Routing:** the root layout guards the signed-in routes with `Stack.Protected guard={isSignedIn} redirectTo="/sign-in"`, and `sign-in` with `guard={!isSignedIn} redirectTo="/"`. When a guard turns false, Expo Router removes its screens from history and redirects. Naming the target with `redirectTo` (SDK 58) keeps the routes flat: without it, the fallback is the navigator's anchor route, which would need the sign-in screen to be an `index` in a route group of its own.
- **The token lives in `api/`**, persisted with `expo-secure-store`, because the client sends it as `Authorization: Bearer` and `api` can't import `features`. The session feature registers its cleanup there instead. A new token becomes current only once it's stored: signing in shows the app at once, so a write that failed afterwards would take the app away again, and with it the sign-in screen that could say why.
- **Sign-in empties the query cache first.** A sign-out the app was killed in the middle of, or a stored token that couldn't be read, can leave an earlier session's data on the device.
- **Only the API's own 401 for the current token signs out:** one with the `unauthorized` code, on a request that sent the token held now. A proxy's 401, or one for a token a new sign-in has replaced, is ignored.
- **The active family comes from `GET /families`:** the first in the list, or family setup when it's empty. An empty list is never persisted: the user may have got a family since, on another phone, and setup would let them create a second one. So creating a family is only offered after an answer from this launch, and offline the setup screen says so instead.
- **Losing access to a family is noticed from the families list**, centrally like the 401. A 404 or 403 on a family-scoped request only triggers a refetch of the list, because it can also mean that something inside the family is gone, or that the user's role changed. When a refetched list no longer has a family it had before, a snackbar says so, and the route guard takes over. The app's own leave and delete update the cached list themselves, so they don't count.
- **Sign-out** starts `POST /auth/logout` without waiting for it: the request has already read the token, and a slow connection mustn't hold sign-out up until the timeout. A failure only leaves the session to expire in the API. Then it signs out of the Google module, so that the sign-in sheet doesn't pick the same account again at once (a 401 doesn't: `docs/AUTH.md`, App side). Then it runs the same local cleanup as a 401: delete the token, clear the snackbars ([Data layer](#3-data-layer)), and clear the query cache including the persisted copy, which takes the active family with it. One cleanup function, two triggers.
- **Sign-in and sign-out requests are plain functions** (`features/session/api.ts`), not TanStack mutations. There's no cached data to update, and retrying `POST /auth/google` fails anyway, because the first attempt already consumed the nonce.

## 6. Code organization

Feature-first, like the API's "packages by responsibility, not by layer". The rules for route files, each feature's `api.ts` and imports are in `app/CLAUDE.md` (Layout, Server data); this section has the reasons and the exceptions.

```
src/
  app/              # routes only (Expo Router). Thin files that render a screen from features/
  features/
    session/        # SessionProvider, sign-in screen, account panel, sign-out cleanup
    families/       # the active family, family setup, the family screen, invites, api.ts
    home/           # the greeting, and the dashboard of features' sections
    about/          # the About screen: the app's and the API's versions
    app-update/     # the check for a newer release, its banner and About's update row, the Install update screen
    shopping/       # Home's shopping section, the lists screen, the list screen, finishing a list and the edit screen
  api/              # fetch wrapper, ApiError, QueryClient setup and persistence
  ui/               # Paper theme, shared components (Screen, EmptyState, ErrorState, UserAvatar, snackbar host)
  i18n/             # i18next setup and the copy (en.json)
  lib/              # dependency-free utilities and the app's config; imports nothing from the app
modules/            # our own native modules, outside src/ (imported as @/modules/…)
  google-sign-in/   # Credential Manager, for Google sign-in with our nonce (docs/AUTH.md)
```

- **Native modules** are local Expo modules (Expo Modules API) in `modules/`, which autolinking finds without any config. One is written only when no maintained library does the job, as with sending our nonce to Google. Each module's `index.ts` is its typed JS entry point, which Expo's convention requires, and describes what each function does for its caller. The Kotlin covers how. Tests mock the module, because `requireNativeModule` throws in Jest.
- **Shopping's open lists are one query, and the suggestions are another.** One query for all lists, with their items, puts every change to a list in one `scope`, so finishing can't overtake a tick, and a family has only a handful open. The suggestions are separate because only the edit screen needs them. That screen shows them together with what's on the list, so a new item appears without the suggestions being refetched. They aren't refetched after a change on purpose: adding an item changes their order, and the rows would jump under the user's finger.
- **Query keys.** Family-scoped keys start with `["families", familyId]`, so switching family can never show another family's cached data. The families list has a key of its own, not `["families"]`: TanStack Query matches keys by prefix, so refetching the list would also refetch everything inside the family, and a 404 there, which refetches the list, would loop.
- **Dependencies point one way:** `features → api, ui`. `api` and `ui` don't import each other, with three exceptions. In `ui/`, `app-providers.tsx`, the composition root, mounts the query provider, and `offline-banner.tsx` asks `api` which queries count as cached data (`shouldPersistQuery`), because that is exactly what is persisted and shown offline. In `api/`, `use-optimistic-mutation.ts` uses the snackbar, because offering Retry is part of its job. Otherwise `api` takes callbacks (e.g. its refresh-error hook, which the root wires to the snackbar). Features don't import each other's internals, with six explicit exceptions: Home imports each feature's section, Home imports `app-update`'s banner, `about` imports `app-update`'s update row, Home uses the current user from `session`, Home and family-scoped features use the active family from `families`, and `families` uses the session and the current user from `session`, to load the families once signed in, offer sign-out during setup, mark the user among the members and suggest a family name.
- **No barrel `index.ts` files.** Barrels hide circular imports, and Metro doesn't tree-shake.
- **Folders stay flat** (`api/` included) until one holds around 20 source files. Then group by what changes together.

## 7. Cross-cutting UX patterns

Shared components in `ui/`, used the same way on every screen:

- **Loading:** a centered M3 progress indicator only on a first load with nothing cached, which the persisted cache makes rare. Background refetches are silent. No skeleton screens.
- **Empty:** `EmptyState` (icon, title, an optional line of text and primary action) renders the empty states the specs define. The exception is an empty list whose way to add something stays visible, as with the shopping lists: a row in the list's own style says that it's empty.
- **Errors:**

  | Situation | Behavior |
  | --- | --- |
  | A query fails, nothing cached | `ErrorState` with Retry |
  | Offline, nothing cached | `ErrorState` saying so, without Retry (`isWaitingForConnection`): TanStack Query pauses the first fetch and runs it when back online |
  | A query fails, cached data shown | Keep the data, snackbar "Couldn't refresh. Showing cached data." (centrally, from the query cache; at most one per 10 seconds) |
  | A 403 or 404 inside a family | No "Couldn't refresh": the families list is refetched instead, and says if the family is gone ([Session lifecycle](#5-session-lifecycle)) |
  | An optimistic mutation fails after retries | Roll back, snackbar with Retry |
  | A mutation that waits for the server fails | A message where it was started, in the form or dialog |
  | `400 invalid_body` from a form | Inline errors per field, from `fields`. Agreed but not built: `ApiError` carries `fields`, and no screen reads them yet, because every form so far has one field and shows the message for the `code`. To be built with the first form that has more than one field |
  | 401, or removed from the family | Handled centrally ([Session lifecycle](#5-session-lifecycle)) |

- **No success toasts:** with optimistic updates, the change itself is the feedback. The exception is on shopping's edit screen, where the changed row can be filtered out or off screen. A line that's always there says what happened, so nothing pops up over the rows.
- **One global snackbar host with a queue:** a small provider plus `useSnackbar()`, because Paper's `Snackbar` is only a component.
- **Each screen handles its states explicitly** with these components (`if (isPending) … if (isError) …`). No generic `QueryBoundary` wrapper; a few more lines, but visible and easy to vary. The About screen is an exception: its loading and error states are text in the row they concern, because the app's version has to be readable also when the API is down.
- **Destructive actions** confirm or offer Undo as [app-shell.md](../../specs/app-shell.md#rules) says. With client-generated ids, undoing a delete re-creates the item with the same id.
- **Offline banner:** "Offline · showing cached data", at the top of every `Screen` while the query cache holds data (with nothing cached, the screen's own offline message says so instead). The one screen without it is the account panel ([app-shell.md](../../specs/app-shell.md#behavior)). Connectivity comes from `expo-network`, and the banner follows TanStack Query's own online state, so it shows exactly while queries are paused. Online means `isConnected`, not `isInternetReachable`: on Android the latter needs Google's connectivity check to pass, which emulators and some networks fail, and being wrongly offline pauses every query while being wrongly online only fails them with "Couldn't connect". `expo-network` is Expo's own module, versioned with the SDK; `@react-native-community/netinfo` was the alternative, but it is barely maintained and isn't a New Architecture module.

## 8. Quality

- **Tests:** Jest with the `jest-expo` preset and React Native Testing Library, written within each slice like the API's endpoint tests. How to write them is in [`TESTING.md`](TESTING.md).
  - **Screens are tested with a real QueryClient and a faked API client**, so caching, optimistic updates and rollback run as in the app. The fake parses every answer with the request's real schema and fails the test on a request it has no route for, so tests can't drift from the contract unnoticed.
  - **Where the user ends up is tested through the real router and root layout**, not through router-mock calls in screen tests: the guards decide it, and only a route tree runs them.
- **End-to-end tests are an option, not a decision.** If adopted, Maestro (YAML flows on a real emulator) is the candidate, being simpler than Detox. Google sign-in can't be automated, so it would need a way to start with a dev session (`make dev-session` in `api/`), which is a security design question of its own.
- **Language:** English only, but i18n-ready from day one: all copy goes through i18next (`react-i18next`), so a second language is translation work, not a refactor.
  - The copy is bundled (`i18n/en.json`), so i18next initializes synchronously and the first render has its text. `t()` keys are typed against the English copy, so a mistyped key fails typecheck.
  - The language is the first of the device's preferred languages that has copy (`expo-localization`), falling back to English. The native module is in from the start, so a second language won't need a new APK.
  - Dates are formatted in the app's language, not the phone's region, which would put Finnish dates in English copy. Each language names its date locale, because plain `en` gives American dates.
  - i18next's plural keys need `Intl.PluralRules`, which Hermes lacked on an SDK 58 dev build, so `intl-pluralrules` polyfills it where it's missing.

## 9. Build and release

- **A development build, not Expo Go.** Expo Go is a prebuilt shell from Expo with a fixed set of native modules, Expo's package id and Expo's signing key. Native Google sign-in needs our own native module and our package id and signing key, so the app runs as a development build: our own shell with `expo-dev-client`, still loading JS from Metro with fast refresh.
- **Continuous Native Generation:** `android/` and `ios/` are generated by `expo prebuild` from `app.config.ts` and config plugins, and gitignored. Native changes are made in config or a config plugin, never by hand.
- **Variants:** `app.config.ts` selects the package id, name, URL scheme and API URL from one `APP_VARIANT` variable, so dev and prod install side by side and don't claim each other's links. It defaults to `development`, so a production build is always explicit. Google's Android OAuth client is keyed by package name plus signing-certificate SHA-1, so each variant and signing key needs its own (`docs/AUTH.md`). The values are in the [README](../README.md#variants).
- **Local API:** the dev variant's API URL can be overridden with `API_URL`, which is read with the config, so changing it needs only a Metro restart. Production ignores it. Reaching a local API from an emulator or a phone is in the [README](../README.md#local-api).
- **Distribution: GitHub Releases.** Each native release is a GitHub release with the signed APK attached under a fixed file name. The phones install it directly (sideloading). Because the asset name is fixed, its `releases/latest/download/` URL always points to the newest APK. That's what the app downloads to update itself, and what it links to when a download fails ([Version compatibility](#10-version-compatibility)). How to release, and how the signing key is set up, is in the [README](../README.md#releasing).
  - **No paid Expo services.** EAS Build is a paid product beyond a small free tier, so APKs are built on GitHub Actions. The APK targets `arm64-v8a` only: every phone the app runs on is 64-bit ARM, and compiling the native code for all four ABIs took most of a 20+ minute build.
  - **Signed with our own key**, which keeps the SHA-1 for Google sign-in stable. A local config plugin adds the release signing config to the generated `build.gradle`. When a later SDK changes that file's shape, the plugin fails the build instead of letting it quietly sign with the debug key. The keystore is a GitHub secret, with a backup outside GitHub: Android installs an update only over an app signed with the same key, so losing it means reinstalling on every phone and registering a new SHA-1.
  - **Without the key a release build is signed with the debug key**, so `npm run android:prod` works locally with no setup. CI guards against publishing such an APK: the release workflow fails when the APK's signing certificate isn't the one in the `ANDROID_RELEASE_CERT_SHA256` repository variable.
  - **The version lives in `version.json`:** the version name and `versionCode`, bumped by hand in a release PR. `versionCode` is the integer Android compares, so it must go up with every release; a hand-bumped file keeps it visible in review, and CI fails the PR when the bump is inconsistent. A release isn't triggered by a button: merging the bump into `main` is what releases, once.
  - The repo is public, so anyone can download the APK. That's acceptable: it holds no secrets (the Web client ID and API URL are public by nature), and everything is behind sign-in.
  - Alternative: the Google Play internal testing track, for installs and auto-updates through the Play Store (and Play's in-app update API). It needs a paid developer account, and Play App Signing re-signs the app, which adds another SHA-1 to register.
- **In-app updates, from the GitHub release.** Every change ships as a new APK, and the app updates itself from the releases above. There are no over-the-air updates, so a version number always identifies exactly what runs, and there's no update server to host.
  - **Finding a release:** each release carries `latest.json` (`{ "version", "versionCode" }`), published together with the APK, so the file never announces an APK that doesn't exist. Its `releases/latest/download/` URL is stable like the APK's, so the check is one plain `fetch` with no GitHub API and no rate limit. The app compares `versionCode` with its own at launch and when returning to the foreground, at most once an hour, because Android keeps the process alive for days.
  - **The check is a TanStack Query query**, because it's remote state with the same refetch needs as the rest, but it doesn't use `apiFetch`, which is for our API. A failure is an empty answer, not an error, so nothing retries. The banner then shows nothing, and only the About screen, where the user can ask for a check, says that it failed. Its answer isn't persisted: a restored one would show the banner at launch before anything is checked, perhaps offline, where Install can't work.
  - **Installing** happens on one Install update screen, opened from the banner and used by "Update required". The app downloads the APK and opens Android's installer, which always asks for confirmation, so the app never installs by itself. The download is component state, not a mutation: it's an action on this phone with progress, not server data.
  - **The permission:** `REQUEST_INSTALL_PACKAGES` isn't a runtime permission. It only makes the app eligible for "Install unknown apps", which Android's installer prompts the user to turn on the first time. Checking beforehand would need a native module of our own, which two users seeing a prompt once don't justify.
  - **Only the production variant checks.** The dev variant is installed from Metro and has no release to compare with. Trying the banner in a dev build is in the [README](../README.md#trying-the-update-banner).
  - **The check isn't in our API.** An endpoint would tie the API's deploys to the app's releases, or make the API call GitHub, which breaks the "coupled to nothing but `DATABASE_URL`" hedge. Keeping the two checks apart also keeps their meanings apart: `app_outdated` means the API refuses this app, and `latest.json` means a newer app exists. Revisit only if we want rollout control, such as offering a version to one user first.
  - **Rejected: over-the-air updates with `expo-updates`**, against a self-hosted server implementing the [Expo Updates protocol](https://docs.expo.dev/technical-specs/expo-updates-1/). They would need a server to choose, host and sign for, and a `fingerprint` runtime version to keep JS off native shells it doesn't match. They would also make the same version number mean different code on different phones, and add a second way out of "Update required". The saving is a smaller download, which doesn't matter for two users on Wi-Fi. Revisit if the app gets many users, or a native rebuild per change becomes painful.
- **CI:** `expo install --check` (versions match the SDK), lint, `tsc --noEmit` and Jest in GitHub Actions (`.github/workflows/app.yml`), like the API's checks.

## 10. Version compatibility

The API is deployed once and changes for everyone at the same moment, while each phone runs whatever APK it last installed. Three boundaries can disagree:

| Boundary | Covered by |
| --- | --- |
| App vs API | Contract rules, a tolerant reader, and a minimum compatibility level (below) |
| Device cache vs app | ISO-string timestamps and a cache buster (below) |
| Database vs the API version still running during a deploy | Expand-then-contract migrations (`api/CLAUDE.md`, Database) |

These are the established practices, scaled to one first-party app with two users and an in-app update prompt. Sources: Google's [AIP-180](https://google.aip.dev/180) for the contract rules, Fowler's [parallel change](https://martinfowler.com/bliki/ParallelChange.html) for breaking changes.

### Most changes are never breaking

The API follows AIP-180's rules: it adds, and never removes or changes what an installed app may rely on. The rules themselves are listed in `api/CLAUDE.md` ("Compatibility") and not repeated here.

The app's half is the **tolerant reader**:
- zod objects drop unknown keys by default, so new response fields are harmless.
- **Enums are the trap:** a new value (say, a role `viewer`) would reject the whole response. So enums from the API parse unknown values to a fallback such as `'unknown'`, and the UI renders something neutral.
- Unknown error codes get a generic message.
- Updates send only the changed fields (`PATCH`), so an old app can't wipe a field it doesn't know about.

### Breaking changes

When a change can't be additive, there are two options, in order of preference:

1. **A new endpoint** next to the old one, when the new shape is naturally a separate operation. The old endpoint is removed once no supported app uses it (expand, migrate, contract).
2. **Raise the minimum compatibility level** in the same API deploy that makes the breaking change. Old apps are turned away with "Update required" instead of being served with guessed defaults. With two users and an in-app update prompt, that costs a minute's inconvenience, and the API stays clean.

There is no URL or date-based versioning (`/v1`, Stripe-style version transforms). Those keep every old version served in parallel, which is worth it for many external clients that can't be made to upgrade, and isn't for us.

### Compatibility level

- **The app declares an integer API compatibility level**: one constant in `src/api/`, starting at 1. An integer, rather than the version name or `versionCode`, because the level should change only in the app update that starts depending on a breaking API change, not with every release.
- **The app sends it on every request** in an `App-Compat-Level` header. Custom headers have no `X-` prefix (RFC 6648).
- **The API keeps its minimum as a constant in code**, so raising it ships atomically with the breaking change it protects. A middleware (`api/internal/server/compat.go`) answers requests below the minimum with 400 and the error code `app_outdated`, and a header that isn't an integer with 400 `invalid_compat_level`. Requests without the header (curl, tests) aren't gated: only the app sends it, and every build does. The API logs the level, which shows which levels are still in use before an old endpoint is removed.
- **The app handles `app_outdated` from its first build**, because an old app can only react to the code if the handling was already in it. It shows the blocking "Update required" screen ([app-shell.md](../../specs/app-shell.md)). The fix is always a new APK, so the screen is the Install update screen in its `required` mode ([Build and release](#9-build-and-release)). Unlike when it's opened from the banner, it waits for **Install** before downloading, and if the download fails, it falls back to a link to the latest GitHub release.

### Device cache

- Timestamps stay **ISO strings** in schemas and are formatted in the UI. The persisted cache round-trips through JSON, so a parsed `Date` would come back as a string while its type still says `Date`.
- The persister's `buster` identifies the running app version, so a new version starts with a fresh cache rather than reading data cached under older types. That's the APK's version name and `versionCode` (`expo-application`), so each release build needs a new `versionCode`.

### Not adopted, for now

- **Feature flags or remote config**, to ship dormant code and switch it on server-side. There are no staged rollouts with two users.
- **Automated breaking-change detection**: diffing OpenAPI specs in CI, or consumer-driven contract tests (Pact). There's no spec to diff yet; revisit together with OpenAPI.
- **Google Play's in-app update API.** It delivers updates through Google Play, so it doesn't apply to a sideloaded APK. The app's own installer ([Build and release](#9-build-and-release)) does that job instead.

## Deferred

Decided against for now, or left for when a slice needs it:

- **Tabs**, until there are three destinations.
- **The family switcher**, until multi-family is built.
- **Offline writes** (a queue of mutations replayed later). The write rules in [Data layer](#3-data-layer) keep this possible.
- **Real-time updates** (server-sent events or WebSockets).
- **End-to-end tests** (Maestro).
- **Google Play** distribution.
- **Crash reporting**, until someone outside the household uses the app. Check free-tier limits of Sentry or similar then.
- **OpenAPI** and generated types.
- **Https App Links** and any web fallback for links.
