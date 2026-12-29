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

-- name: LockOpenShoppingList :one
-- Locks the list's row until the transaction ends, and finds nothing if the
-- list is completed. See the internal/shopping package doc for why.
SELECT * FROM shopping_lists
WHERE family_id = $1 AND id = $2 AND completed_at IS NULL
FOR UPDATE;

-- name: ListShoppingListItems :many
SELECT * FROM shopping_list_items
WHERE family_id = $1 AND list_id = ANY(sqlc.arg(list_ids)::uuid[])
ORDER BY created_at, id;

-- name: GetShoppingListItemByName :one
SELECT * FROM shopping_list_items
WHERE family_id = $1 AND list_id = $2 AND lower(name) = lower(sqlc.arg(name));

-- name: CreateShoppingListItem :one
-- Inserts and returns nothing if the id is taken.
INSERT INTO shopping_list_items (id, family_id, list_id, name, category, quantity)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (id) DO NOTHING
RETURNING *;

-- name: UntickShoppingListItem :one
UPDATE shopping_list_items
SET ticked = false, quantity = $3, updated_at = now()
WHERE family_id = $1 AND id = $2
RETURNING *;

-- name: AddCatalogueItemIfAbsent :exec
-- Leaves an existing item, and its category, as it is.
INSERT INTO catalogue_items (family_id, name, category)
VALUES ($1, $2, $3)
ON CONFLICT (family_id, lower(name)) DO NOTHING;

-- name: GetCatalogueItemByName :one
SELECT * FROM catalogue_items
WHERE family_id = $1 AND lower(name) = lower(sqlc.arg(name));
