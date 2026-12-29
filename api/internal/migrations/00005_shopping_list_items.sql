-- +goose Up
CREATE TABLE shopping_list_items (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    family_id   uuid NOT NULL REFERENCES families ON DELETE CASCADE,
    list_id     uuid NOT NULL REFERENCES shopping_lists ON DELETE CASCADE,
    name        text NOT NULL,
    category    text NOT NULL CHECK (category IN (
        'produce', 'bread', 'meat_fish', 'ready_meals', 'dairy', 'dry_goods', 'canned',
        'condiments', 'drinks', 'baby', 'household', 'snacks', 'frozen', 'other'
    )),
    quantity    integer NOT NULL,
    ticked      boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX shopping_list_items_list_id_name_idx ON shopping_list_items (list_id, lower(name));

-- +goose Down
DROP TABLE shopping_list_items;
