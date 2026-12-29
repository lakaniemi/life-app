-- +goose Up
CREATE TABLE shopping_lists (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    family_id     uuid NOT NULL REFERENCES families ON DELETE CASCADE,
    kind          text NOT NULL CHECK (kind IN ('groceries', 'plain')),
    name          text,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    -- NULL while the list is open.
    completed_at  timestamptz
);
CREATE INDEX shopping_lists_family_id_idx ON shopping_lists (family_id);

-- +goose Down
DROP TABLE shopping_lists;
