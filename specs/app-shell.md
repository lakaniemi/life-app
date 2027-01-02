# App shell

Status: in progress: baseline, app updates and the account panel built; settings not

## Why

Features share one frame: how the app is navigated, where personal settings live, and how loading, failures, being offline and app updates look. Specifying it once keeps every feature consistent, and lets each feature spec describe only what's specific to it.

## Behavior

- **Home's app bar:** the app's name, and the user's avatar at the trailing end. Tapping the avatar opens the account panel. The app bar stays in place when the page scrolls.
  - The avatar shows the initial of the user's name. Until the name has loaded, or if it can't be loaded, it shows a generic person icon instead of a loading or error state, so the panel, and with it Sign out, always opens.
- **Account panel:** a full-screen page that slides in from the side, as in Google's own apps. It shows the avatar and the user's name, which can be edited there, then the active family, which opens the family screen ([families.md](families.md#ui)), About, and Sign out. The X in its top corner or going back closes it.
  - The pencil next to the name opens a dialog to edit it. It's there once the name has loaded.
  - Without a family, the user is in family setup, which has its own Sign out instead of the panel.
  - Settings go there once their contents are decided (see Open questions), and so does switching family when multi-family support comes.
  - It's a full screen rather than a card over the current one, because it has to fit the family, settings and later the family switch. It isn't a side drawer either, which Material 3 no longer recommends on phones.
- **About**, opened from the account panel, shows technical details: the app's version and build number, the API's version (the short form of its commit), and whether the app is up to date.
  - The API's version says "Not available" when the API can't be reached. The rest of the screen still works.
  - **Check for updates** checks at once, ignoring the hourly limit of the automatic check. The screen says "You're up to date" or "Couldn't check for updates" where the automatic check stays silent, and offers **Install** for an available update even after **Later** hid the banner.
  - Development builds have no releases to compare with, so they say "Not available in development builds" instead of offering the check.
- **Active family.** The app works in one family at a time, and everything family-related on screen belongs to it. With a single family, that's simply the user's family.
- **Home** is the first screen after sign-in: a dashboard of sections. Each feature can contribute a section, either for the family (e.g. the current shopping list) or for the user personally.
  - Above the sections is a greeting with the user's first name ("Good morning, Ellen"), which scrolls away with the page. It follows the time of day: morning from 5, afternoon from 12 and evening from 18. From 23 it's a neutral "Hello", because "Good night" is a goodbye. Until the name has loaded, it's without the name.
- **No tab bar** until there are at least three main destinations. Until then, a feature opens from its section on Home.
- **Links from outside open only invites** ([families.md](families.md#ui)). Any other `lifeapp://` link starts the app as usual, or leaves a running app on the screen it's on.
- **The app needs a connection.** Without one, it still shows the last data it loaded, read-only, under an "Offline · showing cached data" banner. The account panel doesn't show the banner, because it's a menu on top of another screen.
- **Changes show immediately.** Edits appear as soon as they're made and are saved in the background. If saving fails after automatic retries, the change is undone and a snackbar says what failed, and if the connection was the cause, with **Retry**.
  - The exception is a change that decides which screens the user can reach, such as creating or deleting a family. It waits for the server, with progress in the button that was pressed, because undoing it would throw the user from one screen to another. Finishing a shopping list waits too ([shopping.md](shopping.md#finishing)).
- **Data stays fresh** by reloading when a screen opens or the app returns from the background. Home and lists can also be pulled down to refresh.
- **App updates.** Every app change is a new APK, released on GitHub. At launch, and when the app returns to the foreground (not more than about once an hour), the app checks for a newer release.
  - If there is one, Home shows a banner at the top: "A new version is available. Update now?", with **Later** and **Install**. A quieter second row gives the versions: "Current: X.Y.Z · New: X.Y.Z". It stays until acted on. **Later** hides it until the next launch. Family setup ([families.md](families.md#ui)) shows it too, so that an update can be installed without a family.
  - **Install** opens an **Install update** screen, which downloads the APK with a progress bar and then opens Android's own installer. The app never installs on its own. If the user comes back from the installer without installing, the screen offers **Install** again.
  - If the download fails, the screen says so and offers **Retry** and a link to the APK on GitHub.
  - It's a banner, not a snackbar: a snackbar is feedback that goes away, while an available update stays true until it's installed.
  - The first install from the app needs a one-time system setting, "Install unknown apps" for this app. Nothing asks for it at launch: Android's installer sends the user to it, on the first update only.
- **Update required.** If the app is too old for the API, a blocking screen asks the user to update. It offers the same **Install**, with progress, and downloads nothing before it's pressed. If the download fails, the screen falls back to a link to the latest APK on GitHub.

## Rules

- Heavy or irreversible actions (deleting a family, leaving one) always ask for confirmation in a dialog.
- Lighter destructive actions may instead happen at once with an **Undo** snackbar. Each feature's spec says which applies.
- No "Saved" messages: a change appearing is the confirmation.

## Acceptance criteria

Covered by the tests in `app/src/features/session/` (the account panel), `app/src/features/home/` (the greeting), `app/src/features/about/` (the versions), `app/src/features/app-update/` (updates and "Update required"), `app/src/ui/` (the offline banner and the snackbar) and `app/src/api/` (undoing a failed change, being turned away as too old, and reloading when a screen opens or the app returns), and by `api/internal/server/compat_test.go` on the API's side. Pulling down is tested on the screens that support it.

- Home greets the user by first name and by the time of day, which is checked again when the app returns from the background.
- The account panel opens from the avatar on Home, whether or not the user's name has loaded. It offers editing the name, the active family and sign-out.
- A new name shows at once in the panel, and in Home's greeting and avatar when the panel closes. An empty name can't be saved.
- With no connection, previously loaded screens still show their data, and the offline banner is visible. It disappears when the connection returns.
- A failing change is reverted and shows a snackbar with Retry, and Retry repeats the change.
- Opening a screen, returning to the app, or pulling down Home or a list shows fresh data.
- When a newer release exists, Home shows the update banner. **Install** opens a screen that downloads it, with progress, and opens Android's installer, and **Later** hides the banner until the next launch.
- When the download fails, the Install update screen says so, and **Retry** or the GitHub link are offered.
- With no newer release, or when the release check fails, Home shows nothing.
- About shows the app's version even when the API can't be reached.
- **Check for updates** finds a release published since the last check, also within the hour. It says so when the app is up to date, and when the check failed or the phone is offline.
- When the API turns the app away as too old, nothing but the "Update required" screen is reachable. Its **Install**, or the download link when the download fails, leads to a version the API accepts.
- A link from outside opens no screen but an invite's preview (covered by `app/src/features/families/native-intent.test.ts`).

## UI

Every screen uses the same states:

- **Loading:** a progress indicator, only when nothing has been loaded before. Reloads in the background show nothing.
- **Empty:** an illustration or icon, a title and, where they help, a short explanation and the action that fills it ("Create your first list"). Each feature's spec words its own.
- **Error, with nothing to show:** a message and **Retry**.
- **Offline, with nothing to show:** a message saying so, without Retry. The data loads by itself once the connection is back.
- **Error while showing earlier data:** the data stays, with a snackbar "Couldn't refresh. Showing cached data."
- **Form errors:** shown next to the field they concern.

## Non-goals

- Editing while offline.
- Seeing other people's changes live, without a reload.
- Switching between several families (later, see [ideas.md](ideas.md)).
- Languages other than English, for now.

## Open questions

- **Settings contents.** What the settings hold.

## Implementation

- Technical design: [`app/docs/ARCHITECTURE.md`](../app/docs/ARCHITECTURE.md).
- API: the minimum compatibility level is enforced by `api/internal/server/compat.go`.
- App: built, except settings.
  - `app/src/api`: the API client, error copy, query setup and cache, and the compatibility level.
  - `app/src/ui`: the shared screen states, the snackbar host and the offline banner.
  - `app/src/features/session`: the account panel and the avatar that opens it. Home's route file (`app/src/app/index.tsx`) puts the avatar in the app bar, and the `account` route file puts the family's row from `app/src/features/families` into the panel.
  - `app/src/features/about`: the About screen. Its update row comes from `app-update`.
  - `app/src/features/app-update`: the check for a newer release, the banner, the update row, the Install update screen and the "Update required" gate, which is mounted in `app/src/app/_layout.tsx`.
  - Releases are published by `.github/workflows/app-release.yml`, and `.github/scripts/check-app-version.sh` checks the version bump on pull requests. How to release is in [`app/README.md`](../app/README.md#releasing).
