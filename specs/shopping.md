# Shopping

Status: in progress

## Why

Families often share grocery needs as chat messages. Something that ran out on Tuesday is forgotten by the weekend, it's hard to remember what else might be missing, and the items are in random order, so the shopper goes around the store several times.

Making a list has to be at least as easy as sending a message, or nobody will use it. So adding an item takes one tap or one typed line, the app remembers what the family buys, and the list follows the order of the store.

It's built in iterations. The first covers grocery lists without names, which is enough to replace the messages. What comes after is under [Later iterations](#later-iterations).

## Behavior

### Lists

- Creating a list takes no extra step. With no list open, Home offers "Create a new list", which creates one and goes straight to the add screen. Each open list on Home has its own "Add items", which adds to that list.
- A list needs no name. A list without one shows its creation date instead ("List · 12 Oct").
- The whole family adds to a list and ticks its items until someone finishes it. Members see each other's changes when the screen reloads, as described in [app-shell.md](app-shell.md).
- Any number of lists can be open. If two phones create one at the same moment, both show on Home. That's rare and accepted.
- An item has a name, a category, a quantity (a whole number, shown as "2× Milk" when it's more than one) and a ticked state.

### The catalogue

- Each family has one catalogue of the groceries it buys. It starts empty and builds itself: every item added to a grocery list joins it, with its category.
- List items are copies. A later change to the catalogue never changes a list.

### Adding items

One screen, with a text field above the catalogue, which is grouped by category:

```
[ Add an item…                    ]
 Soy sauce:  (Sauces) (Dairy) (Frozen) …
 Dairy
   ✓ Milk                      −  2  +
     Yoghurt
 Sauces, spices & oils
     Ketchup
```

- **Tapping** an item adds it to the list, and tapping it again removes it. An item on the list has a quantity stepper.
- **Typing** filters the catalogue. Enter adds the text as an item, clears the field and keeps the focus, so that several items can be typed in a row.
- A number in front sets the quantity: "2 milk" adds Milk with quantity 2. Otherwise "2 milk" would become a catalogue item of its own.
- A name that's already in the catalogue, ignoring case, uses the catalogue's name and category.
- **A new item** goes under Other at once, and a row of category buttons for it appears below the field. Choosing one is optional, and typing can go on without it. The choice is remembered in the catalogue.
- Every change is saved immediately. There's nothing to confirm when leaving the screen.
- **A ticked item counts as not on the list here,** and adding it unticks it. Otherwise, when nobody finished the last trip, everything bought then would look already added.

### Shopping

- The list is grouped by category, in store order. Tapping an item ticks it, and tapping it again unticks it. Ticked items stay in place, struck through, so that the order doesn't shift.
- Each item's ⋮ opens its quantity, its category and **Remove**. Changing the category is remembered in the catalogue.

### Finishing

- **Finish shopping** closes the list. If every item is ticked, it closes at once.
- Otherwise a sheet asks "Still need these?" and lists the unticked items, all selected. The user deselects those that were bought but not ticked. The selected ones start the next list, and dismissing the sheet cancels finishing.
- An item that someone else adds while the sheet is open also moves to the next list.
- Finished lists are kept as history, although no screen shows them yet.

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
3. Names are trimmed and required, and at most 100 characters. A list's name is optional. A quantity is from 1 to 99, and 1 when not given.
4. Item names are unique within a list, and within the catalogue, ignoring case. Adding a name that's already on the list isn't an error: a ticked item is unticked and gets the new quantity, and an unticked one stays as it is. The answer is the existing item, with its own id.
5. An item added to a grocery list joins the catalogue unless it's there already, and takes its category from there. A new one gets `other`.
6. Changing the category of an item on a grocery list changes it in the catalogue too, in one transaction. Removing an item from a list doesn't remove it from the catalogue.
7. Each change adds, updates or removes a single item. A list is never replaced as a whole, so members editing it at once don't overwrite each other's changes.
8. Finishing takes the ids of the items that were bought but not ticked. It ticks them, completes the list and moves the items that are still unticked to a new list with the same name and kind, in one transaction. If nothing is ticked, it changes nothing.
9. A completed list is closed. Its items can't be changed, and adding to it gets 404.
10. Creating a list, adding an item and finishing can be repeated safely. An id that's already used for something else gets 409 `id_taken`.

## Acceptance criteria

API:

- Any member can create a list, and list the open ones with their items. Several can be open, and changing one leaves the others as they are. Creating a list again with the same id creates it once.
- Any member can add, tick, untick, change and remove items.
- Adding a name that's already on the list, ignoring case, adds no second item. It unticks the item if it was ticked. Case is ignored for letters such as Ä and Ö too.
- An added item is in the catalogue afterwards. A known name gets the catalogue's name and category, and a new one gets `other`.
- Changing an item's category on a grocery list changes the catalogue's. An unknown category gets 400.
- Finishing with every item ticked completes the list and creates no new one. Otherwise the unticked items move to a new list, except those reported as bought.
- Finishing with nothing ticked or reported as bought changes nothing. Finishing again changes nothing.
- An item added while someone finishes the list is on an open list or the add fails. It's never lost in the completed one.
- A completed list isn't among the open ones, and any change to it or its items gets 404.
- A non-member gets 404 on every shopping route.

App:

- With no list open, "Create a new list" on Home creates one and opens its add screen. Otherwise each open list on Home can be opened, and has an "Add items" that adds to that list.
- Tapping a catalogue item adds it, and tapping it again removes it.
- Enter adds the typed item, clears the field and keeps the focus. "2 milk" adds Milk with quantity 2.
- A new item shows under Other at once, and under the chosen category after choosing one.
- A ticked item doesn't show as added on the add screen, and adding it there unticks it on the list.
- The list shows its items grouped in store order, without empty categories. Ticking keeps an item in place.
- Removing an item on the list screen offers Undo, which brings it back with its quantity and category.
- Finishing with everything ticked shows no sheet. Otherwise the sheet lists the unticked items, all selected, and those left selected are on the next list.
- When several changes to a list fail in a row, one snackbar says so, and its Retry repeats all of them.

## UI

- **Home card ("Shopping"):** the open lists, newest first. Each shows its name, or its creation date without one, and its item count, with two actions: **Open** and **Add items**, which goes straight to the add screen.
  - With no list open, the card has only "Create a new list", which goes straight to the new list's add screen.
  - The first iteration shows every open list. There's no way to create a second one on purpose yet, so there's rarely more than one. The limit of two comes with the lists screen (see [Later iterations](#later-iterations)).
- **List screen:** the items grouped by category, "Add items" and "Finish shopping". Categories without items are hidden.
  - An empty list says so and offers "Add items".
  - Finish shopping isn't offered for an empty list. In the sheet, it's disabled while nothing is ticked and every item is still selected, because it would change nothing.
- **Add screen:** as under [Adding items](#adding-items). Items are full-width rows rather than chips, because the quantity stepper needs the space. This is worth another look once it has been used on a phone.
  - With an empty catalogue, it says that the items added will show up there the next time.
- Loading, errors and being offline look as in [app-shell.md](app-shell.md#ui).

## Later iterations

Their order is decided after the first has been in use. Until they're built, typos stay in the catalogue.

- **Named lists.** "Create a new list" creates another list while one is open. It's either *groceries* ("Cottage trip"), with categories and the catalogue, or *plain* ("Hardware store"), with neither. A plain list can stay open for months, and what's added to it never joins the catalogue. Both finish like any list. Lists can be renamed and deleted, and deleting asks for confirmation.
  - **Lists screen:** all open lists, groceries and plain, and "Create a new list".
  - **Home card:** at most two lists, the newest grocery lists. Plain lists show only on the lists screen. The bottom of the card has one button: "Show all lists" when some open list isn't on the card, whether a third grocery list or a plain one, and "Create a new list" otherwise.
- **Editing the catalogue:** adding, renaming, recategorising and deleting its items.
- **Past lists:** a read-only screen of the finished lists.
- **Frequent items:** what the family buys most often comes first when adding, based on the finished lists.

## Non-goals

- Units, prices and notes. "Lactose-free milk" is a name.
- Editable or family-specific categories, and an order per store.
- Reopening a finished list.
- Showing who added or ticked what.
- Integrating with meal planning. Whether and how is decided later.
- Editing offline, and seeing other members' changes live (see [app-shell.md](app-shell.md)).

## Open questions

None for the first iteration.

## Implementation

In the API, `internal/shopping` creates lists, reads the open ones and adds items to them. The rest isn't built. The API contract the slices build:

| Endpoint, under `/families/{familyID}` | Purpose |
| --- | --- |
| `GET /shopping-lists?completed=false` | The open lists with their items |
| `POST /shopping-lists` `{id, name?, kind}` | Create a list |
| `POST /shopping-lists/{listID}/items` `{id, name, quantity?}` | Add an item |
| `PATCH /shopping-lists/{listID}/items/{itemID}` `{ticked?, quantity?, category?}` | Change an item |
| `DELETE /shopping-lists/{listID}/items/{itemID}` | Remove an item |
| `POST /shopping-lists/{listID}/finish` `{boughtItemIds, nextListId}` | Finish a list |
| `GET /catalogue-items` | The catalogue |

The later iterations only add to it:

- Named lists add `PATCH` and `DELETE /shopping-lists/{listID}`.
- Editing the catalogue adds `POST /catalogue-items`, and `PATCH` and `DELETE /catalogue-items/{itemID}`.
- Past lists add `completed=true` (the finished lists), leaving `completed` out (all lists), and paging with a `pageToken` parameter. Until then, anything but `completed=false` gets 400 `invalid_query`.
- Frequent items add a field to catalogue items.

Installed apps rely on these parts, so they have to be right from the start:

- `GET /shopping-lists` is paged whatever the filter. Its `nextPageToken` is null on the last page, and always null until Past lists: all open lists come as one page.
- A list's `kind` is `groceries` or `plain`. Its `name` can be null.
- An item's `category` is never null. Items on plain lists get `other`.
- The app accepts a `kind` or `category` it doesn't know, and shows such a category as Other. The first version shows every open list, whatever its kind.

A list always includes its items, whether it's open or finished:

- The lists queries are the app's only source for items. A screen picks its list by id from the cached query. The add screen uses the catalogue only for what isn't on the list.
- There's no `GET /shopping-lists/{listID}/items`, because creating and finishing change a list and its items together. With one cached query, each is one optimistic update, and the shared mutation `scope` keeps an add from overtaking the creation of its list.
- `GET /shopping-lists/{listID}`, with the same shape, can be added if a list ever has to open without its collection being loaded.

How the data is stored and changed:

- The tables are `shopping_lists`, `shopping_list_items` and `catalogue_items`.
- Every change to an existing list or its items first reads the open list with `FOR UPDATE`, so that an item added during a finish can't land in the completed list. A change that also touches the catalogue locks the list first. The family's row isn't locked as in `internal/family`, because the only rule to protect, that the list is still open, is about a single row.
- Item names are unique on plain `lower(name)`. It handles Ä and Ö in the `en_US.utf8` locale, which the local and production databases use.
