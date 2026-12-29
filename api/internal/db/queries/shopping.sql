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
