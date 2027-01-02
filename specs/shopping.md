# Shopping

Status: in progress: the first iteration, and naming and deleting lists built

## Why

Families often share grocery needs as chat messages. Something that ran out on Tuesday is forgotten by the weekend, it's hard to remember what else might be missing, and the items are in random order, so the shopper goes around the store several times.

Making a list has to be at least as easy as sending a message, or nobody will use it. So adding an item takes one tap or one typed line, the app remembers what the family buys, and the list follows the order of the store.

It's built in iterations. The first covered grocery lists without names, which is enough to replace the messages. Names and deleting lists were added after it. What comes after is under [Later iterations](#later-iterations).

## Behavior

### Lists

- Home always offers "New list", which asks for a name, creates the list and goes straight to its edit screen. **Skip** creates it without a name, so that the weekly list takes only one more tap. Closing the question creates nothing. Each list on Home can be opened for shopping or for editing.
- A list needs no name. A list without one shows its creation date instead ("List · 12 Oct"), so two made on the same day look the same until one is named. A list can be named or renamed later on its edit screen. A name can't be removed, only changed.
- The whole family adds to a list and ticks its items until someone finishes it. Members see each other's changes when the screen reloads, as described in [app-shell.md](app-shell.md).
- Any number of lists can be open. If two phones create one at the same moment, both show on Home. That's rare and accepted.
- An item has a name, a category, a quantity (a whole number, shown as "2× Milk" when it's more than one) and a ticked state.

### Suggestions

- The app remembers what the family buys: the names on its grocery lists, open and finished, are suggested when adding items. Each name is suggested once, ignoring case, with the spelling and category it has on the newest list it's on. The names on the most lists come first, and names on equally many are in alphabetical order.
- Nothing is stored for this. Adding, changing or removing an item affects only that item, and the suggestions follow from what's on the lists. So deleting a list also removes the suggestions that are on no other list.

### Editing a list

A list is edited on one screen, "Edit list": adding and removing items, their quantities and their categories, and renaming or deleting the list. It's mainly for adding, and two things have to be easy: adding one item quickly, and going through the suggestions for a week's shopping. The list screen is the overview. The edit screen has a text field above one list of everything that's suggested or already on the list, grouped by category in store order:

```
[ Add an item…                    ]
 12 on the list
 Dairy & eggs
   ✓ Milk                      −  2  +
   + Yoghurt
 Sauces, spices & oils
   + Ketchup
```

- **Renaming** is in the dots menu in the app bar, because it's rare next to adding items. It opens a dialog with the current name. The new name doesn't show on this screen, whose title says what it's for, like the other screens' titles.
- **Deleting** is in the same menu. It asks for confirmation, because the list and its items are gone for the whole family and can't be brought back. Then Home opens at once, without the list. If saving fails, the list comes back, and a snackbar offers Retry.
- **Tapping** a row adds the item to the list, and tapping it again removes it. Rows stay where they are when tapped. An item on the list has a quantity stepper, from 1 to 99.
- **Typing** filters the rows. Tapping a match adds it and clears the field. Enter does the same when the text is the name of a row, ignoring case, and uses that row's spelling and category. The field keeps the focus, so that several items can be typed in a row.
- **A number in front**, from 1 to 99, is the quantity, also when tapping a match: "2 milk" adds Milk with quantity 2. Otherwise "2 milk" would become a suggestion of its own. A larger number stays in the name, so that "500 g minced meat" isn't 500 items.
- **Typing an item that's already on the list** sets its quantity when there's a number: "3 milk" makes it three. Without one, nothing changes, and the screen says that it's already there.
- **A new name needs a category before it's added.** The first row is then a button, **Add "soy sauce"**, which does the same as Enter: the rows are replaced with "Choose a category to add "soy sauce"" and a button for each category. None is preselected. Choosing one adds the item and clears the field. Cancel, Back and editing the text return to the rows and keep the text. Leaving the screen adds nothing.
  - The keyboard closes while choosing, because the categories don't fit above it. It opens again after choosing, for the next item, and after Cancel and Back, for correcting the text.
- **Changing the category** of an item on the list takes a long press, which opens a dialog with the same buttons. It's hidden on purpose, because it's rare, but without it a wrong category would keep coming back with the suggestions. Screen readers offer it as an action with a name.
  - Only an item on the list has a category to change, because a suggestion isn't stored. Removing an item that's also suggested loses the change. That's accepted.
- **The line below the field** counts the items on the list. For three seconds, a message with a check, such as "✓ Added 2× Milk", replaces it when the rows can't show what happened: after Enter, after tapping a match while filtering, and after moving an item to another category.
- Every change but deleting the list is saved without confirming, also when leaving the screen.
- **A removed item's row stays until the screen is left**, in its category, also when no other list has the name. So a stray tap, or a long press let go too early, is undone by tapping the row again. After that, a name that's on no list is gone, which is what a typo needs.
- A ticked item is still on the list, so it shows as added here too.

### Shopping

- The list is grouped by category, in store order. Tapping an item ticks it, and tapping it again unticks it. Ticked items stay in place, struck through, so that the order doesn't shift.
- In the store it's only a list with checkboxes, and a count of what's ticked. An item that's no longer wanted is ticked off like one that was bought: this is a shopping list, not a record of what was bought.
- Changing the list, such as adding an item during the trip, happens on its edit screen, which opens from the pencil in the app bar.

### Finishing

- **Finish shopping** closes the list. If every item is ticked, it closes at once.
- Otherwise a sheet, "Still need these?", lists the unticked items, all selected at first. An item left selected by mistake is only an extra one on the next list, while one left out by mistake doesn't get bought.
  - **Move 2 items to a new list** copies the selected items there and closes this one. Its count follows the selection, and with nothing selected it's disabled.
  - **No thanks, just finish** closes the list and moves nothing, whatever is selected.
  - Closing the sheet goes back to the list without finishing it.
- Finishing waits for the server, unlike other changes to a list. The sheet closes as soon as it's answered, and the Finish shopping button shows the progress. Then Home opens. If it fails, the list stays open with a message by the button, which can be pressed again.
- The finished list stays as it was, so it also shows what wasn't bought. Finished lists are kept as history, although no screen shows them yet.

### Editing while someone shops

A list is either open or finished. There's no state in between for a list that's being shopped, so it can be edited at any time. An edit during a trip can look odd to the shopper: items appear or disappear when the screen reloads, and an item added again after it was ticked stays ticked. That's accepted, because someone who needs something mid-trip calls or sends a message.

### Categories

A fixed set, in the order of a typical walk through the store:

| Key | Label |
| --- | ----- |
| `produce` | Fruit & vegetables |
| `bread` | Bread |
| `meat_fish` | Meat & fish |
| `ready_meals` | Ready meals |
| `dairy` | Dairy & eggs |
| `dry_goods` | Dry goods |
| `canned` | Canned & preserved |
| `condiments` | Sauces, spices & oils |
| `drinks` | Drinks |
| `baby` | Baby |
| `household` | Household & hygiene |
| `snacks` | Snacks & sweets |
| `frozen` | Frozen |
| `other` | Other |

- What the labels don't say: cold cuts belong to `meat_fish`, cheese and vegan alternatives to `dairy`, pasta, rice, flour and cereal to `dry_goods`, and toilet paper, cleaning and personal care to `household`.
- Each category should hold several items. A shelf with only one or two is merged with its neighbor on the route.
- The set starts coarse, because adding a category later is a compatible API change and removing one isn't. The API stores keys. The labels and the order are the app's.

## Rules

1. Shopping data belongs to the family. Every route answers 404 to non-members, as in [families.md](families.md). All members have the same rights, and nothing is admin-only.
2. A category must be one of the fixed keys. Any other value gets 400.
3. Names are trimmed and required, and at most 100 characters. A list's name is optional. A quantity is at least 1, and 1 when not given. The API sets no maximum; the app can.
4. Item names are unique within a list, ignoring case. Adding a name that's already on the list isn't an error and changes nothing, whether the item is ticked or not. The answer is the existing item, with its own id. Renaming an item to a name that another item on the list has gets 409 `name_taken` and changes nothing.
5. An item's category is `other` when not given. The app sends the category of the suggestion it adds.
6. Suggestions come only from the family's own grocery lists, not from plain ones.
7. A new list can be created with items, which are added as in rule 4: a name given twice is on the list once. After that, each change adds, updates or removes a single item. A list is never replaced as a whole, so members editing it at once don't overwrite each other's changes.
8. Finishing marks the list completed and does nothing else. If the user chose items to move, the app creates the next list itself, with those items, before it completes the old one.
9. A completed list's items are closed: adding, changing or removing one gets 409 `list_completed`. The list itself can be renamed, reopened or deleted, although the app doesn't offer reopening.
10. Creating a list, adding an item and completing a list can be repeated safely. An id that's already used for something else gets 409 `id_taken`. Removing an item or deleting a list that's already gone gets 404.

## Acceptance criteria

API:

- Any member can create a list, and list the open ones with their items. Several can be open, and changing one leaves the others as they are. Creating a list again with the same id creates it once.
- Any member can add, tick, untick, change and remove items. A change leaves what it doesn't mention as it is.
- An item can be renamed, but not to the name of another item on the list, ignoring case.
- Adding a name that's already on the list, ignoring case, adds no second item and leaves the existing one as it is. Case is ignored for letters such as Ä and Ö too.
- An added item has the given category, and `other` without one. An unknown category gets 400.
- An added item is among the suggestions afterwards, once, with the category it has on the newest list it's on. Another family's items and those on plain lists aren't.
- A list can be created with items, which are all on it or, if one is invalid, no list is created. Creating it again with the same id changes nothing.
- Any member can rename a list, open or completed. A change leaves what it doesn't mention as it is.
- Any member can delete a list, open or completed, and its items go with it. Other lists stay as they are.
- Completing a list leaves its items as they are and creates no other list. Completing it again keeps the original completion time.
- A completed list isn't among the open ones, and any change to its items gets 409 and changes nothing.
- Any member can list the completed lists, or open and completed ones together, with their items, newest first. They come in pages, and each list is on one page only.
- A non-member gets 404 on every shopping route.

App. Covered by the tests in `app/src/features/shopping/`, except for the field's focus and the keyboard, which are native behavior:

- "New list" on Home asks for a name, creates a list and opens its edit screen, also when other lists are open. Skipping the name, also with Enter, creates a list without one, and closing the question creates nothing.
- A list can be named and renamed on its edit screen. The new name is used at once, and goes back if saving fails.
- A list can be deleted on its edit screen, after confirming. That leads Home, where the list is gone at once, and comes back if saving fails.
- Each list on Home can be opened, and edited from its pencil.
- Home shows the two newest open lists. With more, "Show all" opens a screen with every open list, which also offers "New list". With none open, both say so.
- Tapping a suggestion adds it with its category, and tapping it again removes it. The row stays in place, and the count follows. That also goes for an item that isn't among the suggestions.
- The stepper changes an item's quantity between 1 and 99. Leaving the screen right after a tap still saves it.
- Typing filters the rows. Enter adds a known name with its own spelling and category, clears the field and keeps the focus. "2 milk" adds Milk with quantity 2, and "500 g minced meat" is a name.
- "3 milk" with Milk already on the list sets its quantity to 3. "milk" changes nothing and says that it's there.
- A new name isn't added until a category is chosen, and is then under that category. Cancelling keeps the text and adds nothing. The keyboard is closed while choosing, and opens again after it.
- A long press on an item on the list, or the screen reader's action, opens the categories, and choosing one moves the item there.
- The list shows its items grouped in store order, without empty categories. Ticking keeps an item in place, and the count of ticked items follows.
- A list that isn't open shows that it doesn't exist or has already been completed, with a way to Home.
- Finishing with everything ticked asks nothing and creates no new list. Otherwise the app asks, and the items selected are on a new list, unticked, with the same quantities and categories. Choosing to move nothing creates no new list.
- A finished list leads Home. If finishing fails, the list says so, and trying again doesn't create a second new list.

## UI

- **Home section ("Shopping lists"):** the two newest open lists, and **New list** as the last row. Each list shows its name, or its creation date without one, and its item count ("12 items"). Opening a list and editing it are the main actions: tapping the row opens it, and the pencil goes straight to the edit screen. It looks the same while someone is shopping.
  - With more than two open, **Show all 3**, with their number, opens the lists screen.
  - With none open, a row above **New list** says so, and that the whole family can add to a list. It looks like a list's row, but gray, because it can't be tapped. It says "No open lists", because the section is also empty after every finished trip.
- **Lists screen ("Shopping lists"):** every open list, newest first, and **New list**, in the same rows as on Home, also when none are open.
- **List screen:** at the top, the list's name and how much of it is ticked ("3 of 14 ticked", with a progress bar), which scroll away with the list. Below, a card for each category, with an icon and its items, each a checkbox and a name. It has "Edit list" as a pencil in the app bar, and "Finish shopping" as a button below the last item, where a trip usually ends. Categories without items are hidden, and within a category the items are in the order they were added.
  - An empty list shows its name and "The list currently has no items", and offers **Add items**, which opens the edit screen.
  - A list that isn't among the open ones, because someone finished it or it never existed, says "This list doesn't exist or has already been completed" and offers **Go to Home**. The app can't tell the two apart.
  - Finish shopping is there even when nothing is ticked, because a button that appears only after the first tick is confusing. An empty list doesn't have it.
- **Edit screen:** as under [Editing a list](#editing-a-list). Items are full-width rows rather than chips, because the quantity stepper needs the space.
  - An item on the list has a colored background, a filled check and the stepper. Any other row has muted text and an outlined plus.
  - The keyboard stays closed when the screen opens, so that the suggestions are visible.
  - It loads until both the list and the suggestions are there, and shows an error if either fails. Without the suggestions, a typed "milk" would ask for a category and could become a second spelling.
  - With no rows at all, it says to start typing, and that the items added will be there as suggestions on the next lists.
  - A list that isn't open shows the same as on the list screen.
- Loading, errors and being offline look as in [app-shell.md](app-shell.md#ui).

## Later iterations

Their order is decided after the first has been in use.

- **Plain lists.** A new list is either *groceries* ("Cottage trip"), with categories and suggestions, or *plain* ("Hardware store"), with neither. A plain list can stay open for months, and what's added to it is never suggested. Both finish like any list.
  - Plain lists show only on the lists screen, not on Home. Home then offers "Show all" also when the only list it leaves out is a plain one.
- **A catalogue:** a list of groceries that the family maintains itself, if the suggestions turn out not to be enough. Until then, a typo that was bought stays among the suggestions, although far down.
- **Past lists:** a read-only screen of the finished lists. The list screen can then show a finished list read-only too, instead of saying that it isn't open. The API part is built.

## Non-goals

- Units, prices and notes. "Lactose-free milk" is a name.
- Editable or family-specific categories, and an order per store.
- Reopening a finished list.
- Showing who added or ticked what.
- Integrating with meal planning. Whether and how is decided later.
- Editing offline, and seeing other members' changes live (see [app-shell.md](app-shell.md)).

## Open questions

None.

## Implementation

The first iteration, and naming and deleting lists are built, in `api/internal/shopping` and `app/src/features/shopping`. The API contract:

| Endpoint, under `/families/{familyID}` | Purpose |
| --- | --- |
| `GET /shopping-lists?completed&pageToken` | The family's lists with their items, newest first: the open ones with `completed=false`, the finished ones with `completed=true`, and all without it. The app only uses `completed=false` so far |
| `POST /shopping-lists` `{id, name?, kind, items?}` | Create a list. `items` are as when adding one |
| `PATCH /shopping-lists/{listID}` `{name?, completed?}` | Rename, finish or reopen a list |
| `DELETE /shopping-lists/{listID}` | Delete a list and its items |
| `POST /shopping-lists/{listID}/items` `{id, name, category?, quantity?}` | Add an item |
| `PATCH /shopping-lists/{listID}/items/{itemID}` `{name?, ticked?, quantity?, category?}` | Change an item |
| `DELETE /shopping-lists/{listID}/items/{itemID}` | Remove an item |
| `GET /shopping-item-suggestions` | The suggestions |

The later iterations only add to it.

Installed apps rely on these parts, so they have to be right from the start:

- `GET /shopping-lists` returns finished lists, and all lists, in pages of 20. `nextPageToken` goes in the next request's `pageToken`, and is null on the last page. Open lists always come as one page, because installed apps don't ask for a second one.
- Lists are in the order they were created, whatever the filter, and not in the order they were finished. So the order matches the creation date that a list without a name shows, and a list never moves between pages. The price is that a list that was open for months is far down when it's finished.
- A list's `kind` is `groceries` or `plain`. Its `name` can be null, `completed` says whether it's finished, and `completedAt` when, or null for an open list.
- An item's `category` is never null. The app doesn't send one for items on plain lists, so they get `other`.
- `GET /shopping-item-suggestions` returns all suggestions, without paging, because the app filters them while the user types. If there are ever too many, the API can leave out the rarest.
- The app accepts a `kind` or `category` it doesn't know, and shows such a category as Other. The first version shows every open list, whatever its kind.

A list always includes its items, whether it's open or finished:

- The lists queries are the app's only source for items. A screen picks its list by id from the cached query. The edit screen uses the suggestions only for what isn't on the list.
- There's no `GET /shopping-lists/{listID}/items`, because creating and finishing concern a list and its items together. With one cached query, creating is one optimistic update and finishing one refetch, and the shared mutation `scope` keeps an add from overtaking the creation of its list.
- `GET /shopping-lists/{listID}`, with the same shape, can be added if a list ever has to open without its collection being loaded.

Finishing is two general requests rather than an endpoint of its own. The app creates the next list with the items the user chose to move, if any, and then completes the old one:

- What happens to the unticked items is then the app's decision, and can change without changing the API.
- In this order, a failure loses nothing: at worst both lists are open, and trying again completes the old one. The new list then stays as it was first created, even if other items are selected the second time. That's rare enough to accept.
- An item that someone adds between the app reading the list and completing it stays on the finished list. That's rare enough to accept.

How the data is stored and changed:

- The tables are `shopping_lists` and `shopping_list_items`. The suggestions are a query on them. A stored catalogue was left out, because its names and categories would have to be kept in sync with the lists. It can still be added later, starting from the items on the lists.
- Every change to a list's items first reads the list with `FOR UPDATE` and checks that it's open, so that changes to one list run one at a time and none lands in a list that has just been completed. Changing or deleting the list itself is a single `UPDATE` or `DELETE`, which takes the same lock. The family's row isn't locked as in `internal/family`, because the only rule to protect, that the list is still open, is about a single row.
- Item names are unique on plain `lower(name)`. It handles Ä and Ö in the `en_US.utf8` locale, which the local and production databases use.
