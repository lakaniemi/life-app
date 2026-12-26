# Families, members and invites

Status: in progress (API, family setup, the family screen with members, rename, roles, removing, leaving and deleting, noticing lost access, and joining by scanning an invite, or opening or pasting its link, built; inviting in the app not)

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
- Family setup offers creating a family and joining one as equal choices, once it's known that the user has no family.
- The family name field starts as "‹first name›'s family", or empty if the user's name isn't available. What the user has typed is never replaced.
- While a family is being created, the button shows progress, and it can't be pressed again. A failure keeps the typed name and shows a message, and trying again never creates a second family. Opening the page again first checks that an earlier attempt didn't create one after all.
- The account panel shows the family's name, and tapping it opens the family screen. Going back from there returns to the panel.
- A member sees no way to rename the family, change roles, remove anyone or delete the family.
- A rename, role change or removal shows at once. If saving fails, it's undone and a snackbar offers Retry.
- Removing a member asks for confirmation. Changing someone's role doesn't.
- An admin isn't offered a way to change their own role. The sole admin's leaving tells them to make someone else an admin first.
- Leaving or deleting shows progress in the dialog until the server confirms, then family setup. A failure stays in the dialog with a message.
- A user removed by someone else sees "You're no longer in X", then family setup.

App, joining and inviting (App invites slice):

- An invite link opened while signed out leads to its preview after signing in, whether the app was closed or running. It opens once: signing out and in again doesn't bring it back while the app stays running. Two rare cases are accepted: Android can bring back the link that started the app when it's reopened from Recents after being killed, and a link opened with an expired session has to be opened again after signing in.
- The preview names the family, and nothing is joined before the user presses "Join".
- While joining, the button shows progress and can't be pressed again. A failure stays on the screen with a message, and trying again is safe. Joining opens Home.
- An invite that expires while its preview is open shows the expired state when the user tries to join.
- "Join" isn't offered to someone already in the family or in another one, or for an unknown or expired invite. Each of these states has a way out, also when the link started the app.
- A pasted link works with other text around it. Text without an invite link says so.
- "Paste from clipboard" puts the copied text in the field, and says so if it has no invite link. The app never reads the clipboard without being asked.
- Opening the scanner asks for the camera, and nothing asks for it before that. If it's refused, the screen says why it's needed and offers to ask again, or to open the system settings once Android no longer asks. Returning from the settings with the camera allowed starts it.
- A scanned QR code that isn't an invite says so, and scanning goes on. An invite opens its preview once, and going back from there doesn't return to the camera.
- A member sees no way to invite anyone.
- Someone who joined while the invite was on screen shows among the members when the admin goes back to the family screen.

## UI

- **Single family for now.** The app works in one active family (see [app-shell.md](app-shell.md)), which is the user's family. A user can't create or join a second family from the app yet. A family switcher can come later without API changes.
- **Family setup:** a signed-in user with no family sees a full-screen page of its own, without the top app bar: an illustration, "Let's set up your family", a short explanation, and two equal cards, "Create a family" and "Join a family". They're equal so that someone who was invited doesn't create a family by mistake, which they'd have to delete before joining. At the bottom, "Signed in as ‹name›" and Sign out, for a user who signed in with the wrong account. The wording isn't a welcome, because a user who has left or deleted their family comes here too. Joining is offered only here, because someone with a family can't join a second one yet.
- **Create a family:** a page that looks like family setup, with the form in place of the cards: "Name your family", a "Family name" field with a suggestion already in it, and "Create family". A back arrow at the top returns to the choice. Creating it opens Home.
- **Family screen:** opened from the family's row in the account panel. It shows the name, and the members with their roles, with you marked. It can be pulled down to refresh.
  - Admins can rename the family in a dialog.
  - Admins get a ⋮ menu on every member but themselves: "Make admin" or "Remove admin role", and "Remove from family".
  - Removing a member asks for confirmation, because they lose access and need a new invite to return. Changing a role happens at once.
- **Leave:** shown while the family has other members. It asks for confirmation. The sole admin is told to make someone else an admin first instead.
- **Delete family:** shown to admins. The confirmation names the family and says that all of its data is deleted, for every member.
- **Waiting for the server:** creating, joining, leaving and deleting decide which screens the user can reach, so they wait for the server instead of showing at once. The progress is in the button that was pressed, and a dialog stays open and can't be dismissed meanwhile.
- **Invite:** a single "Invite a member" button for admins, on the family screen. It opens a screen with a new invite as a QR code, how long it works, and a button to share the link. Closing the screen leaves the invite to expire. The QR code is dark on white also in dark mode, because some scanners can't read an inverted one.
- **Join:** open the link from another app, or "Join a family" on family setup, which opens the scanner. The scanner looks like family setup, with the camera in a square in place of the illustration. It offers "Paste a link instead" in every state, also when the camera is refused or can't start. Pasting is there because some chat apps don't make `lifeapp://` links tappable, so the shared message also says how to do it. It also works without the camera. Its page looks like family setup too. A "Paste from clipboard" button fills in the copied text. The app doesn't look for a link on the clipboard by itself: it can't tell without reading the text, which may be something private, and Android shows a message about it.
- **Join preview:** "You've been invited to join" and the family's name, always the same, and below it what the user can do about it, with one button. An X closes it, to the screen below or, when the link started the app, to Home or family setup.
  - Can join: that what they plan and track is shared with the family, and "Join".
  - Already a member: "You're already in this family.", with "Continue" to Home.
  - Already in another family: "You can only be in one family at a time. To join, leave or delete Y first, then open the invite again." "Open current family" closes the invite and opens the family screen, on top of Home. The likely case is someone who created a family before getting the invite. The app doesn't offer to switch in one step, because deleting a family's data doesn't belong on a screen about joining.
  - Unknown or expired invite: only "This invite has expired or isn't valid. Ask for a new one.", because the API doesn't say which family it was for.

## Non-goals

- Listing, revoking or re-displaying invites.
- Typing an invite by hand. A QR code and a link cover every case.
- Several families in the UI, for now.
- Ownership separate from the admin role.
- Giving up your own admin role in the app. Another admin can take it away, and leaving doesn't need it. The API allows it.

## Implementation

- API: `api/internal/family` (rules, authorization and locking in the package doc), with handlers in `api/internal/server/families.go` and `invites.go`.
- Invite links are `lifeapp://join?token=…`. The API deals only in tokens; the link format is the app's concern.
- App: `app/src/features/families`. Built so far: family setup (`family-setup-screen.tsx`), creating a family (`create-family-screen.tsx`, the `create-family` route), the active family (`active-family.tsx`), which the route guard in `app/src/app/_layout.tsx` decides by, and the family screen (`family-screen.tsx`, the `family` route) with its row in the account panel (`family-row.tsx`), the admins' member menu (`member-menu.tsx`), leaving and deleting the family (`family-actions.tsx`), and joining from an invite link (`join-screen.tsx`, the `join` route), also when it was opened while signed out (`use-open-invite-after-sign-in.ts`), from a scanned QR code (`scan-invite-screen.tsx`, the `scan-invite` route), or from a pasted link (`join-with-invite-screen.tsx`, the `join-with-invite` route). Losing access is noticed in `lost-access.ts`, from the 403s and 404s that `apiFetch` reports (`app/src/api/client.ts`). The design is in [`app/docs/ARCHITECTURE.md`](../app/docs/ARCHITECTURE.md), and the rest of the invites are on the [roadmap](README.md#roadmap).
