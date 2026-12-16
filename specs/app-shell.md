# App shell

Status: in progress: baseline, app updates and the account panel with editing the name built; the panel's family row and settings not

## Why

Features share one frame: how the app is navigated, where personal settings live, and how loading, failures, being offline and app updates look. Specifying it once keeps every feature consistent, and lets each feature spec describe only what's specific to it.

## Behavior

- **Top app bar** on the main screens, with the user's avatar at the trailing end. Tapping it opens the account panel.
  - The avatar shows the initial of the user's name. Until the name has loaded, or if it can't be loaded, it shows a generic person icon instead of a loading or error state, so the panel, and with it Sign out, always opens.
- **Account panel:** a full-screen page that slides in from the side, as in Google's own apps. It shows the avatar and the user's name, which can be edited there, then the active family, which opens the family screen ([families.md](families.md#ui)), and Sign out. The X in its top corner or going back closes it. (The family row comes later in the App families slice.)
  - The pencil next to the name opens a dialog to edit it. It's there once the name has loaded.
  - Without a family, the user is in family setup, which has its own Sign out instead of the panel.
  - Settings go there once their contents are decided (see Open questions), and so does switching family when multi-family support comes.
  - It's a full screen rather than a card over the current one, because it has to fit the family, settings and later the family switch. It isn't a side drawer either, which Material 3 no longer recommends on phones.
- **Active family.** The app works in one family at a time, and everything family-related on screen belongs to it. With a single family, that's simply the user's family.
- **Home** is the first screen after sign-in: a dashboard of cards. Each feature can contribute a card, either for the family (e.g. the current shopping list) or for the user personally.
- **No tab bar** until there are at least three main destinations. Until then, a feature opens from its Home card.
- **The app needs a connection.** Without one, it still shows the last data it loaded, read-only, under an "Offline · showing cached data" banner. The account panel doesn't show the banner, because it's a menu on top of another screen.
- **Changes show immediately.** Edits appear as soon as they're made and are saved in the background. If saving fails after automatic retries, the change is undone and a snackbar says what failed, and if the connection was the cause, with **Retry**.
  - The exception is a change that decides which screens the user can reach, such as creating or deleting a family. It waits for the server, with progress in the button that was pressed, because undoing it would throw the user from one screen to another.
- **Data stays fresh** by reloading when a screen opens or the app returns from the background. Lists can also be pulled down to refresh.
- **App updates.** Every app change is a new APK, released on GitHub. At launch, and when the app returns to the foreground (not more than about once an hour), the app checks for a newer release.
  - If there is one, Home shows a banner at the top: "A new version is available. Update now?", with **Later** and **Install**. A quieter second row gives the versions: "Current: X.Y.Z · New: X.Y.Z". It stays until acted on. **Later** hides it until the next launch. Family setup ([families.md](families.md#ui)) shows it too, so that an update can be installed without a family.
  - **Install** opens an **Install update** screen, which downloads the APK with a progress bar and then opens Android's own installer. The app never installs on its own. If the user comes back from the installer without installing, the screen offers **Install** again.
  - If the download fails, the screen says so and offers **Retry** and a link to the APK on GitHub.
  - It's a banner, not a snackbar: a snackbar is feedback that goes away, while an available update stays true until it's installed.
  - The first install from the app needs a one-time system setting, "Install unknown apps" for this app. Nothing asks for it at launch: Android's installer sends the user to it, on the first update only.
- **Update required.** If the app is too old for the API, a blocking screen asks the user to update. It offers the same **Install**, with progress. If the download fails, the screen falls back to a link to the latest APK on GitHub.

## Rules

- Heavy or irreversible actions (deleting a family, leaving one) always ask for confirmation in a dialog.
- Lighter destructive actions may instead happen at once with an **Undo** snackbar. Each feature's spec says which applies.
- No "Saved" messages: a change appearing is the confirmation.

## Acceptance criteria

- The account panel opens from the avatar in the top app bar, whether or not the user's name has loaded. It offers editing the name, the active family and sign-out. (Built without the active family.)
- A new name shows at once in the panel, and in the top app bar's avatar when the panel closes. An empty name can't be saved.
- With no connection, previously loaded screens still show their data, and the offline banner is visible. It disappears when the connection returns.
- A failing change is reverted and shows a snackbar with Retry, and Retry repeats the change.
- Opening a screen, returning to the app, or pulling down a list shows fresh data.
- When a newer release exists, Home shows the update banner. **Install** opens a screen that downloads it, with progress, and opens Android's installer, and **Later** hides the banner until the next launch.
- When the download fails, the Install update screen says so, and **Retry** or the GitHub link are offered.
- With no newer release, or when the release check fails, nothing is shown.
- When the API turns the app away as too old, nothing but the "Update required" screen is reachable. Its **Install**, or the download link when the download fails, leads to a version the API accepts.

## UI

Every screen uses the same states:

- **Loading:** a progress indicator, only when nothing has been loaded before. Reloads in the background show nothing.
- **Empty:** an illustration or icon, a title, a short explanation and, where it makes sense, the action that fills it ("Create your first list"). Each feature's spec words its own.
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

- **Settings contents.** What the settings hold. Probably a manual **Check for updates**: it checks at once, ignoring the hourly limit, shows an available update even after **Later** hid the banner, and says "You're up to date" or "Couldn't check" where the automatic check stays silent.
- **Home without features.** What Home shows before any feature contributes a card.

## Implementation

- Technical design: [`app/docs/ARCHITECTURE.md`](../app/docs/ARCHITECTURE.md).
- API: the minimum compatibility level is enforced by `api/internal/server/compat.go`.
- App: most of this is built (the App baseline, App updates and App sign-in slices). The active family comes from `app/src/features/families/active-family.tsx`. Not yet: the panel's family row (the App families slice), and settings.
  - The account panel is `app/src/features/session/account-panel.tsx`, shown by the `account` route. Its name is edited in `app/src/ui/name-dialog.tsx` and saved by `useRenameCurrentUser` in `session/api.ts`. The avatar that opens it is `account-button.tsx`, set as Home's `headerRight` in `app/src/app/index.tsx`.
  - Releases: `.github/workflows/app-release.yml` publishes the signed APK as `life-app.apk` on a GitHub release whenever `app/version.json` is bumped on `main`, together with `latest.json` (`version` and `versionCode`), which the app reads to find a newer release. `.github/scripts/check-app-version.sh` checks the bump on pull requests. The signing is `app/plugins/with-release-signing.ts`, and how to release is in [`app/README.md`](../app/README.md#releasing).
  - The shared screen states are in `app/src/ui/` (`loading-state.tsx`, `empty-state.tsx`, `error-state.tsx`), and the snackbar host is `app/src/ui/snackbar.tsx` (#23).
  - The compatibility level, the header and the "outdated" flag are in `app/src/api/compat.ts` and `client.ts`. The gate that shows "Update required" (`update-gate.tsx`) renders the same Install update screen as the banner, in its `required` mode: it waits for **Install** instead of downloading at once.
  - The check for a newer release and the Home banner are in `app/src/features/app-update/` (`latest-release.ts`, `update-banner.tsx`). **Install** opens the `update` route, whose screen (`install-update-screen.tsx`) downloads and installs the APK through `install-apk.ts`.
  - The API client, error copy and query setup are in `app/src/api/`: the persisted cache and "Couldn't refresh" in `query-client.ts` and `query-provider.tsx`, refetching on focus and reconnect in `managers.ts` and `use-api-query.ts`, and the offline first load in `query-state.ts`. The offline banner is `app/src/ui/offline-banner.tsx`, shown by `Screen` (#24).
