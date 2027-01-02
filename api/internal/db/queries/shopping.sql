-- name: CreateShoppingList :execrows
-- Inserts nothing if the id is taken.
INSERT INTO shopping_lists (id, family_id, kind, name)
VALUES ($1, $2, $3, $4)
ON CONFLICT (id) DO NOTHING;

-- name: GetShoppingList :one
SELECT * FROM shopping_lists
WHERE family_id = $1 AND id = $2;

-- name: ListOpenShoppingLists :many
SELECT * FROM shopping_lists
WHERE family_id = $1 AND completed_at IS NULL
ORDER BY created_at DESC, id DESC;

-- name: ListShoppingListsPage :many
-- Starts after the given list, or from the newest without one.
SELECT * FROM shopping_lists
WHERE family_id = sqlc.arg(family_id)
  AND (completed_at IS NOT NULL OR NOT sqlc.arg(only_completed)::boolean)
  AND (sqlc.narg(after_created_at)::timestamptz IS NULL
       OR (created_at, id) < (sqlc.narg(after_created_at)::timestamptz, sqlc.narg(after_id)::uuid))
ORDER BY created_at DESC, id DESC
LIMIT sqlc.arg(max_count);

-- name: LockShoppingList :one
-- Locks the list's row until the transaction ends. See the internal/shopping
-- package doc for why.
SELECT * FROM shopping_lists
WHERE family_id = $1 AND id = $2
FOR UPDATE;

-- name: UpdateShoppingList :one
-- Completing a completed list keeps its original completion time.
UPDATE shopping_lists
SET name = coalesce(sqlc.narg(name), name),
    completed_at = CASE
        WHEN sqlc.narg(completed)::boolean THEN coalesce(completed_at, now())
        WHEN NOT sqlc.narg(completed)::boolean THEN NULL
        ELSE completed_at
    END,
    updated_at = now()
WHERE family_id = sqlc.arg(family_id) AND id = sqlc.arg(id)
RETURNING *;

-- name: DeleteShoppingList :execrows
DELETE FROM shopping_lists
WHERE family_id = $1 AND id = $2;

-- name: ListShoppingListItems :many
SELECT * FROM shopping_list_items
WHERE family_id = $1 AND list_id = ANY(sqlc.arg(list_ids)::uuid[])
ORDER BY created_at, id;

-- name: GetShoppingListItemByName :one
SELECT * FROM shopping_list_items
WHERE family_id = $1 AND list_id = $2 AND lower(name) = lower(sqlc.arg(name));

-- name: CreateShoppingListItem :one
-- Inserts and returns nothing if the id is taken. now() would give all items
-- added in one transaction the same created_at, which they are ordered by.
INSERT INTO shopping_list_items (id, family_id, list_id, name, category, quantity, created_at)
VALUES ($1, $2, $3, $4, $5, $6, clock_timestamp())
ON CONFLICT (id) DO NOTHING
RETURNING *;

-- name: UpdateShoppingListItem :one
UPDATE shopping_list_items
SET name = coalesce(sqlc.narg(name), name),
    category = coalesce(sqlc.narg(category), category),
    quantity = coalesce(sqlc.narg(quantity), quantity),
    ticked = coalesce(sqlc.narg(ticked), ticked),
    updated_at = now()
WHERE family_id = sqlc.arg(family_id) AND list_id = sqlc.arg(list_id) AND id = sqlc.arg(id)
RETURNING *;

-- name: DeleteShoppingListItem :execrows
DELETE FROM shopping_list_items
WHERE family_id = $1 AND list_id = $2 AND id = $3;

-- name: ListShoppingItemSuggestions :many
-- Each name on the family's grocery lists once, as on the newest list it's on.
-- Names are unique within a list, so count(*) is the number of lists.
SELECT (array_agg(item.name ORDER BY list.created_at DESC, list.id DESC))[1]::text AS name,
       (array_agg(item.category ORDER BY list.created_at DESC, list.id DESC))[1]::text AS category
FROM shopping_list_items item
JOIN shopping_lists list ON list.id = item.list_id
WHERE item.family_id = $1 AND list.family_id = $1 AND list.kind = 'groceries'
GROUP BY lower(item.name)
ORDER BY count(*) DESC, lower(item.name);
