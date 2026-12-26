# Specs

What the app does and why, feature by feature, and what gets built next. Specs describe behavior a user can observe. How it's built lives in code and technical docs (`docs/`, `api/docs/`, package docs), and the coding rules live in the `CLAUDE.md` files.

## Product

A family life-management app. Users sign in with Google and belong to one or more families. Most app data (meals, shopping lists, health) belongs to a family, and users reach it through their membership. See the root [README](../README.md).

## Features

| Feature | Spec | Status |
| ------- | ---- | ------ |
| Sign-in | [sign-in.md](sign-in.md) | built |
| Families, members and invites | [families.md](families.md) | in progress: API, family setup, the family screen with members, rename, roles, removing, leaving and deleting, noticing lost access, and joining by scanning an invite, or opening or pasting its link, built; inviting in the app not |
| App shell | [app-shell.md](app-shell.md) | in progress: baseline, app updates and the account panel built; settings not |
| Shopping | [shopping.md](shopping.md) | specified |

Unrefined ideas go in [ideas.md](ideas.md).

## Roadmap

The next slices, in order. Each slice is one or more PRs. Its plan sizes and splits it (see Workflow).

1. **App invites**: show an invite as a QR code and a link, and join by scanning or pasting one ([families.md](families.md#ui)). The design is in [`app/docs/ARCHITECTURE.md`](../app/docs/ARCHITECTURE.md). Joining comes before inviting, so that the app never offers an invite nobody can use.
   - [x] App: join a family from an invite link: the `join` route, behind the sign-in guard but outside the family guard, with the preview and its states. Nothing in the app opens it yet, only a link
   - [x] App: open an invite link after sign-in
   - [x] App: join by pasting a link, from "Join with an invite" on family setup. Adds `expo-clipboard`, so the dev build needs rebuilding
   - [x] App: creating and joining a family as equal choices on family setup, with creating and pasting a link on pages of the same layout
   - [x] App: join by scanning a QR code. "Join a family" on family setup opens the scanner, which offers "Paste a link instead". Adds `expo-camera` (with `recordAudioAndroid: false`, or it adds the microphone permission), so the dev build needs rebuilding
   - [ ] App: invite a member, with the QR code and sharing the link. Adds `uqr`, which encodes the QR code, and `react-native-svg`, which our own component draws it with, so the dev build needs rebuilding. The SDK decides `react-native-svg`'s version, so it also goes in Dependabot's ignore list

   **No app release until this slice is done:** don't bump `app/version.json`. Before that, a second user could only create a family of their own, and would have to delete it before joining another.
2. **Shopping API: catalogue**: catalogue items and the category keys ([shopping.md](shopping.md))
3. **Shopping API: lists**: lists and items, ticking, and finishing with carry-over ([shopping.md](shopping.md))
4. **App shopping**: the Home card, the Shopping screen, the list screen, "Add items", finishing, past lists and the catalogue editor ([shopping.md](shopping.md#ui)). The spec's UI is only a baseline, so this slice starts by refining the UX of "Add items" and of the catalogue editor. It may split into several PRs when planned.

## Workflow

1. **Capture:** an idea goes into `ideas.md` as a line or two.
2. **Specify:** in a session without code, the idea becomes a feature spec. Open questions are listed explicitly rather than guessed.
3. **Roadmap:** the spec's next PR-sized slices are added to the roadmap above, in order.
4. **Plan:** a slice starts in plan mode with a technical plan, re-checking library and vendor docs then. The plan estimates the logic lines and lists the PRs, each about 300 lines or less and able to stand on its own (see `CLAUDE.md`, Pull requests). The plan isn't committed. Its outcome lands in code, docs and the PR descriptions. A slice of several PRs starts with a docs PR, so that each later PR can be built in a new session from the repo alone: it updates the specs, records the design decisions, and lists the PRs as a checklist under the slice in the roadmap.
5. **Implement:** one PR at a time, in the planned order. Each PR ticks its line in the checklist. If behavior changes while building it, the spec changes in the same PR. When the slice's last PR lands, the slice leaves the roadmap, and the spec's status and Implementation section are updated.

Open questions are resolved, or explicitly deferred, before the slice that needs them.

## Spec template

An `idea` spec can be a few bullets. Detail grows as it nears the front of the roadmap.

```md
# <Feature>

Status: idea | specified | in progress | built

## Why

## Behavior
What the user can do, as flows or bullets.

## Rules
Business rules the API enforces.

## Acceptance criteria
Testable statements. They map to endpoint tests, and later to app tests.

## UI
Screens and their states: empty, loading, error, edge cases.

## Non-goals

## Open questions

## Implementation
Links to the code and technical docs, filled in as slices land.
```
