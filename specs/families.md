# Families, members and invites

Status: in progress (API, family setup and the family screen with members, rename, roles and removing built; leaving, deleting and invites in the app not)

## Why

Most app data belongs to a family, such as meal plans and shopping lists. A family is the group that shares it, and membership decides who can see and change it.

## Behavior

- A signed-in user can create a family and becomes its admin.
- A user can belong to several families, each with its own role: `admin` or `member`.
- Members see the family's name and its members with their roles.
- Admins can rename the family, delete it, change members' roles, remove members and invite new ones.
- Any member can leave.
- **Invites:** an admin taps "Invite a member", and the app shows an invite as a QR code and a shareable link. Anyone who opens it previews the family's name, then confirms to join as a `member`. An invite is never managed: it works for anyone, any number of times, for 24 hours, then expires. 24 hours rather than minutes, because a link sent over chat may be opened later in the day.

## Rules

1. Every family has at least one admin. The only admin can't be demoted, and can't leave while others remain. They promote someone first.
2. The only member can't leave. They delete the family instead.
3. Outsiders can't tell whether a family exists: every family route answers 404 to non-members.
4. Accepting an invite as an existing member changes nothing. An admin who scans their own QR code stays admin.
5. An unknown invite and an expired one look the same (404), so nobody can probe which invites ever existed.
6. Any admin can delete the family at any time, also while it has other members. That deletes all of its data, for every member.
7. Creating a family twice with the same app-generated id creates it once, so a retry after a lost answer is safe.

## Acceptance criteria

API (covered by `api/internal/server/families_test.go` and `invites_test.go`):

- Creating a family makes the caller its admin. The name is trimmed, required and at most 100 characters.
- Listing families returns the caller's families with the caller's role in each, or an empty list.
- A member can list the family's members, with each one's role, in the order they joined.
- A non-member gets 404 on every `/families/{familyID}/…` route.
- A member gets 403 for admin actions: renaming, deleting, changing roles, removing someone else and creating invites.
- An admin can demote themselves while another admin remains. The sole admin can't: 409 `sole_admin`.
- A member can leave, and so can an admin while another admin remains. The sole admin can't while others remain (409 `sole_admin`), and the sole member can't (409 `sole_member`).
- A role change applies at once: an admin demoted by a concurrent request can't complete an admin action.
- An invite token previews the family (`id`, `name`) and tells whether the caller is `alreadyMember`.
- Accepting joins as `member` (204), and the same token works for further users. Creating a new invite leaves earlier active ones valid.
- An unknown or expired token gives 404 on both preview and accept.
- A family can be created with an id the app generated. Without one, the API generates it.
- Repeating the request with the same id returns the existing family, with the caller's current role, and creates nothing.
- An id that belongs to a family the caller isn't in gives 409 `id_taken`. This is an accepted exception to rule 3: someone who already knows the id, such as a removed member, can learn that the family still exists, but nothing else about it. Ids are random UUIDs, so nobody can guess one.

App (App families slice):

- A user without a family is asked to set one up after signing in. A user with one never is, also when the app starts offline with cached data, or when they got the family on another phone.
- Family setup offers sign-out whatever state it's in: loading, offline, failed or ready.
- The family name field starts as "‹first name›'s family", or empty if the user's name isn't available. What the user has typed is never replaced.
- While a family is being created, the button shows progress and can't be pressed again. A failure keeps the typed name and shows a message, and trying again never creates a second family.
- The account panel shows the family's name, and tapping it opens the family screen. Going back from there returns to the panel.
- A member sees no way to rename the family, change roles, remove anyone or delete the family.
- A rename, role change or removal shows at once. If saving fails, it's undone and a snackbar offers Retry. Giving up your own admin role is the exception: it waits in its dialog, like leaving.
- Removing a member and giving up your own admin role ask for confirmation. Changing someone else's role doesn't.
- The sole admin isn't offered a way to give up the role, and leaving tells them to make someone else an admin first.
- Leaving or deleting shows progress in the dialog until the server confirms, then family setup. A failure stays in the dialog with a message.
- A user removed by someone else sees "You're no longer in X", then family setup.

App, joining and inviting: written when the App invites slice is planned.

## UI

- **Single family for now.** The app works in one active family (see [app-shell.md](app-shell.md)), which is the user's family. A user can't create or join a second family from the app yet. A family switcher can come later without API changes.
- **Family setup:** a signed-in user with no family sees a full-screen page of its own, without the top app bar: an illustration, "Let's set up your family", a short explanation, a "Family name" field with a suggestion already in it, and "Create family". Creating it opens Home. At the bottom, "Signed in as ‹name›" and Sign out, for a user who signed in with the wrong account. The wording isn't a welcome, because a user who has left or deleted their family comes here too. The App invites slice adds "Join with an invite" below.
- **Family screen:** opened from the family's row in the account panel. It shows the name, and the members with their roles, with you marked. It can be pulled down to refresh.
  - Admins can rename the family in a dialog.
  - Admins get a ⋮ menu on each member: "Make admin" or "Remove admin role", and "Remove from family". On their own row it has only "Remove admin role", and only while another admin remains.
  - Removing a member asks for confirmation, because they lose access and need a new invite to return. So does giving up your own admin role, because you can't undo it yourself. Changing someone else's role happens at once.
- **Leave:** shown while the family has other members. It asks for confirmation. The sole admin is told to make someone else an admin first instead.
- **Delete family:** shown to admins. The confirmation names the family and says that all of its data is deleted, for every member.
- **Waiting for the server:** creating, leaving and deleting decide which screens the user can reach, and giving up your own admin role decides what you may do, so they wait for the server instead of showing at once. The progress is in the button that was pressed, and a dialog stays open and can't be dismissed meanwhile.
- **Invite:** a single "Invite a member" button for admins. It shows the invite as a QR code with a button to share the link. Closing the screen leaves the invite to expire.
- **Join:** scan the QR code, or open the link from another app. Some chat apps don't make `lifeapp://` links tappable, so "Join with an invite" also accepts a pasted link. The preview shows the family's name before confirming.
- **Join preview states:**
  - Already a member: "You're already in X", with "Open family" instead of "Join".
  - Already in another family: "You're already in a family. Joining a second one isn't supported yet." No "Join" button.
  - Unknown or expired invite: "This invite has expired or isn't valid. Ask for a new one."

## Non-goals

- Listing, revoking or re-displaying invites.
- Typing an invite by hand. A QR code and a link cover every case.
- Several families in the UI, for now.
- Ownership separate from the admin role.

## Implementation

- API: `api/internal/family` (rules, authorization and locking in the package doc), with handlers in `api/internal/server/families.go` and `invites.go`.
- Invite links are `lifeapp://join?token=…`. The API deals only in tokens; the link format is the app's concern.
- App: `app/src/features/families`. Built so far: family setup (`family-setup-screen.tsx`), the active family (`active-family.tsx`), which the route guard in `app/src/app/_layout.tsx` decides by, and the family screen (`family-screen.tsx`, the `family` route) with its row in the account panel (`family-row.tsx`) and the admins' member menu (`member-menu.tsx`). The design is in [`app/docs/ARCHITECTURE.md`](../app/docs/ARCHITECTURE.md), and the remaining PRs are on the [roadmap](README.md#roadmap).
