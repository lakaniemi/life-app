# Sign-in

Status: built

## Why

Every family's data is private to its members, so the app needs to know who the user is. Google sign-in avoids passwords, and users expect to stay signed in on their phone.

## Behavior

- A signed-out user sees only the sign-in screen, with "Sign in with Google".
- After signing in, the user lands in the app. Without a family, that's family setup (see [families.md](families.md#ui)).
- The user stays signed in across app restarts. A session lasts 90 days and each use extends it, so only a phone left unused that long signs out by itself.
- Signing out returns to the sign-in screen.
- The user's name comes from their Google account at first sign-in. After that it's theirs to edit, in the account panel ([app-shell.md](app-shell.md)), and later sign-ins never overwrite it.

## Rules

- Only the user's identity is requested from Google (`openid profile`). No email is requested or stored.
- If the API rejects the session (401), the app treats the user as signed out.

## Acceptance criteria

Covered by the tests in `app/src/features/session/` (the sign-in screen and hook, the session provider, the account panel), the navigation tests of the root layout, and the token and client tests in `app/src/api/`. The API's side is covered by `api/internal/server/auth_test.go` and `middleware_test.go`.

- A signed-out user can't reach any screen other than sign-in.
- A successful sign-in shows the app. Reopening the app later skips the sign-in screen.
- Cancelling sign-in returns to the sign-in screen silently. A failure stays there and shows a message.
- A 401 from any request clears the stored session and shows the sign-in screen.
- Signing out ends the session in the API, clears the stored session and the Google session, and shows the sign-in screen.

## UI

- **Sign-in screen:** the app's name and "Sign in with Google". It offers Google's account sheet as soon as it opens, which signs a returning user in without a tap. Dismissing the sheet, having no Google account on the device or having no connection leaves the screen silently, with the button. After signing out, the sheet is offered again but no longer signs the user in by itself. While signing in, the button can't be pressed again. It shows progress while the app is waiting on its own requests, but not while Google's sheet or account picker is open, which shows its own.
- **Sign out:** behind the avatar in the top app bar (see [app-shell.md](app-shell.md)). It doesn't ask for confirmation: nothing is lost, and signing back in is one tap.

## Non-goals

- Other sign-in providers. Sign in with Apple is in [ideas.md](ideas.md).
- Signing out everywhere, or listing sessions.
- Account deletion.
- Sign-in on iOS, for now. The app is Android-first ([`app/docs/ARCHITECTURE.md`](../app/docs/ARCHITECTURE.md)), and `docs/AUTH.md` covers Android (Credential Manager).

## Implementation

- API: `POST /auth/nonce`, `POST /auth/google`, `POST /auth/logout`, `GET /me`, `PATCH /me`. The flow, decisions and sources are in `docs/AUTH.md`.
- App: `app/src/features/session` (the sign-in screen, the session and the account panel with sign-out) and the native module in `app/modules/google-sign-in`. The token is kept in `app/src/api`, and the route guard is in `app/src/app/_layout.tsx`. The app side of the flow is in `docs/AUTH.md`, and the session lifecycle in [`app/docs/ARCHITECTURE.md`](../app/docs/ARCHITECTURE.md#5-session-lifecycle).
