# Ideas

An inbox for unrefined ideas, a line or two each. An idea moves into its own spec when it's specified (see the [workflow](README.md#workflow)).

- **Meal planning**
- **Health tracking**
- **Calendar integration**: not a calendar replacement, but it may integrate with one.
- **Family switcher**: the API already supports several families per user; the app works in one active family for now. Switching would live in the account panel, like Google's account switcher (see [app-shell.md](app-shell.md)).
- **One snackbar for several failed changes** (small, low priority): when several changes to the same data fail in a row, each shows its own snackbar with its own Retry. They could share one, whose Retry repeats them all. Worth doing only if it turns out to be a nuisance (see `app/docs/ARCHITECTURE.md`, Data layer).
- **TalkBack's focus in the older dialogs** (small, probably a bug): the confirm, notice and name dialogs still use Paper's `Portal`, where the focus stays on what's behind the dialog and a double tap still presses it. Seen in the shopping category dialog, not yet checked in these. The fix is to move them to `DialogWindow` (see `app/docs/ARCHITECTURE.md`, App shell and navigation), and to test the name dialog with the keyboard open.
- **Https invite links**: many chat apps make only `https://` links tappable. An Android App Link on the API's domain would open the app directly, and otherwise show a page with "Open in Life App" and the download. The token lets anyone join, so it must stay out of server logs.
- **Account deletion**: must apply the family membership rules before the user's data cascades (see `docs/AUTH.md`, Known gaps).
- **Sign in with Apple**: required for a public App Store release (guideline 4.8). The schema change is small (see `docs/AUTH.md`, Known gaps).
