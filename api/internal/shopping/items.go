package shopping

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/lakaniemi/life-app/api/internal/db"
)

// CategoryOther is the category of items that haven't been given one.
const CategoryOther = "other"

// NewItem is an item to add to a list.
type NewItem struct {
	ID       uuid.UUID
	Name     string
	Category string
	Quantity int32
}

// AddItem adds an item to an open list of the actor's family. If the name is
// already on the list, ignoring case, it returns that item, with its own ID,
// and changes nothing. That also makes the call safe to retry.
//
// It returns ErrListNotFound if the family has no such open list, and
// ErrIDTaken if a different item has the ID.
func (s *Service) AddItem(ctx context.Context, actor db.FamilyMember, listID uuid.UUID, item NewItem) (db.ShoppingListItem, error) {
	var added db.ShoppingListItem
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		txQueries := s.queries.WithTx(tx)
		if err := lockOpenList(ctx, txQueries, actor.FamilyID, listID); err != nil {
			return err
		}

		existing, err := txQueries.GetShoppingListItemByName(ctx, db.GetShoppingListItemByNameParams{
			FamilyID: actor.FamilyID, ListID: listID, Name: item.Name,
		})
		if err == nil {
			added = existing
			return nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return fmt.Errorf("get shopping list item by name: %w", err)
		}

		added, err = txQueries.CreateShoppingListItem(ctx, db.CreateShoppingListItemParams{
			ID:       item.ID,
			FamilyID: actor.FamilyID,
			ListID:   listID,
			Name:     item.Name,
			Category: item.Category,
			Quantity: item.Quantity,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrIDTaken
		}
		if err != nil {
			return fmt.Errorf("create shopping list item: %w", err)
		}
		return nil
	})
	if err != nil {
		return db.ShoppingListItem{}, err
	}
	return added, nil
}

// lockOpenList locks the list until the transaction ends. See the package doc
// for why every change to a list starts with it.
func lockOpenList(ctx context.Context, txQueries *db.Queries, familyID, listID uuid.UUID) error {
	_, err := txQueries.LockOpenShoppingList(ctx, db.LockOpenShoppingListParams{FamilyID: familyID, ID: listID})
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrListNotFound
	}
	if err != nil {
		return fmt.Errorf("lock shopping list: %w", err)
	}
	return nil
}
