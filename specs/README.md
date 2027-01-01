# Specs

What the app does and why, feature by feature, and what gets built next. Specs describe behavior a user can observe. How it's built lives in code and technical docs (`docs/`, `api/docs/`, package docs), and the coding rules live in the `CLAUDE.md` files.

## Product

A family life-management app. Users sign in with Google and belong to one or more families. Most app data (meals, shopping lists, health) belongs to a family, and users reach it through their membership. See the root [README](../README.md).

## Features

| Feature | Spec | Status |
| ------- | ---- | ------ |
| Sign-in | [sign-in.md](sign-in.md) | built |
| Families, members and invites | [families.md](families.md) | built |
| App shell | [app-shell.md](app-shell.md) | in progress: baseline, app updates and the account panel built; settings not |
| Shopping | [shopping.md](shopping.md) | in progress: the API of the first iteration, and showing, ticking and finishing a list in the app, built; the edit screen only adds and removes by tapping, and changes quantities and categories; the rest of the app not |

Unrefined ideas go in [ideas.md](ideas.md).

## Roadmap

The next slices, in order. Each slice is one or more PRs. Its plan sizes and splits it (see Workflow).

1. **Shopping, first iteration**: grocery lists without names, and suggestions from what the family has bought before ([shopping.md](shopping.md))
   - [x] API: create and read lists (`shopping_lists` and `internal/shopping`)
   - [x] API: add items, and return them with the lists (`shopping_list_items`)
   - [x] API: change and remove items
   - [x] API: create a list with items, and complete a list
   - [x] API: suggest items from the family's earlier lists
   - [x] App: the list screen, with ticking
   - [x] App: Finish shopping, with the sheet for unticked items
   - [x] App: links from outside open only `join`. The sheet for unticked items relies on it: it needs an id that only the list screen passes
   - [x] App: prepare for the edit screen: its design in the spec, and the code it shares with the list screen
   - [x] App: the edit screen, with adding and removing by tapping
   - [x] App: quantities on the edit screen
   - [x] App: changing a category on the edit screen
   - [ ] App: adding by typing, and what opens the edit screen from the list screen (the pencil, and "Add items" on an empty list)
   - [ ] App: the Home card, replacing the API health status. Makes the feature reachable
   - [ ] App release
2. **Shopping, next iteration**: chosen from [Later iterations](shopping.md#later-iterations) once the first has been used for a few trips

## Workflow

1. **Capture:** an idea goes into `ideas.md` as a line or two.
2. **Specify:** in a session without code, the idea becomes a feature spec. Open questions are listed explicitly rather than guessed.
3. **Roadmap:** the spec's next PR-sized slices are added to the roadmap above, in order.
4. **Plan:** a slice starts in plan mode with a technical plan, re-checking library and vendor docs then. The plan estimates the logic lines and lists the PRs, each about 300 lines or less and able to stand on its own (see `CLAUDE.md`, Pull requests). The plan isn't committed. Its outcome lands in code, docs and the PR descriptions. A slice of several PRs starts with a docs PR, so that each later PR can be built in a new session from the repo alone: it updates the specs, records the design decisions, and lists the PRs as a checklist under the slice in the roadmap.
5. **Implement:** one PR at a time, in the planned order. Each PR ticks its line in the checklist. If behavior changes while building it, the spec changes in the same PR. When the slice's last PR lands, the slice leaves the roadmap, and the spec's status and Implementation section are updated. That PR also re-reads what the docs say about the slice against the code (the spec, the architecture doc, the READMEs), so that nothing still describes it as planned, or as built when it isn't.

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
Once built, each group names the tests that cover it (a file or a folder), and says which criteria have none.

## UI
Screens and their states: empty, loading, error, edge cases.

## Non-goals

## Open questions

## Implementation
Pointers, filled in as slices land: the feature folders, the API package, the design docs, and what the folders don't make obvious. Not a list of files, which goes stale on the first rename.
```
