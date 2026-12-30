package shopping

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgerrcode"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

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
// It returns ErrListNotFound if the family has no such list, ErrListCompleted
// if the list is completed, and ErrIDTaken if a different item has the ID.
func (s *Service) AddItem(ctx context.Context, actor db.FamilyMember, listID uuid.UUID, item NewItem) (db.ShoppingListItem, error) {
	var added db.ShoppingListItem
	err := s.withOpenList(ctx, actor.FamilyID, listID, func(txQueries *db.Queries) error {
		var err error
		added, err = addItem(ctx, txQueries, actor.FamilyID, listID, item)
		return err
	})
	if err != nil {
		return db.ShoppingListItem{}, err
	}
	return added, nil
}

// addItem must run in a transaction that has locked or created the list.
func addItem(ctx context.Context, txQueries *db.Queries, familyID, listID uuid.UUID, item NewItem) (db.ShoppingListItem, error) {
	existing, err := txQueries.GetShoppingListItemByName(ctx, db.GetShoppingListItemByNameParams{
		FamilyID: familyID, ListID: listID, Name: item.Name,
	})
	if err == nil {
		return existing, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return db.ShoppingListItem{}, fmt.Errorf("get shopping list item by name: %w", err)
	}

	added, err := txQueries.CreateShoppingListItem(ctx, db.CreateShoppingListItemParams{
		ID:       item.ID,
		FamilyID: familyID,
		ListID:   listID,
		Name:     item.Name,
		Category: item.Category,
		Quantity: item.Quantity,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return db.ShoppingListItem{}, ErrIDTaken
	}
	if err != nil {
		return db.ShoppingListItem{}, fmt.Errorf("create shopping list item: %w", err)
	}
	return added, nil
}

// ItemChanges are the changes to make to an item. A nil field stays as it is.
type ItemChanges struct {
	Name     *string
	Category *string
	Quantity *int32
	Ticked   *bool
}

// ChangeItem changes an item on an open list of the actor's family and returns
// the updated item.
//
// It returns ErrListNotFound if the family has no such list, ErrListCompleted
// if the list is completed, ErrItemNotFound if the item isn't on it, and
// ErrNameTaken if another item on the list has the new name, ignoring case.
func (s *Service) ChangeItem(ctx context.Context, actor db.FamilyMember, listID, itemID uuid.UUID, changes ItemChanges) (db.ShoppingListItem, error) {
	var changed db.ShoppingListItem
	err := s.withOpenList(ctx, actor.FamilyID, listID, func(txQueries *db.Queries) error {
		var err error
		changed, err = txQueries.UpdateShoppingListItem(ctx, db.UpdateShoppingListItemParams{
			FamilyID: actor.FamilyID,
			ListID:   listID,
			ID:       itemID,
			Name:     changes.Name,
			Category: changes.Category,
			Quantity: changes.Quantity,
			Ticked:   changes.Ticked,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrItemNotFound
		}
		// The index on names is the only unique one that the update can violate.
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == pgerrcode.UniqueViolation {
			return ErrNameTaken
		}
		if err != nil {
			return fmt.Errorf("update shopping list item: %w", err)
		}
		return nil
	})
	if err != nil {
		return db.ShoppingListItem{}, err
	}
	return changed, nil
}

// RemoveItem removes an item from an open list of the actor's family. It
// returns ErrListNotFound if the family has no such list, ErrListCompleted if
// the list is completed, and ErrItemNotFound if the item isn't on it.
func (s *Service) RemoveItem(ctx context.Context, actor db.FamilyMember, listID, itemID uuid.UUID) error {
	return s.withOpenList(ctx, actor.FamilyID, listID, func(txQueries *db.Queries) error {
		removedCount, err := txQueries.DeleteShoppingListItem(ctx, db.DeleteShoppingListItemParams{
			FamilyID: actor.FamilyID, ListID: listID, ID: itemID,
		})
		if err != nil {
			return fmt.Errorf("delete shopping list item: %w", err)
		}
		if removedCount == 0 {
			return ErrItemNotFound
		}
		return nil
	})
}
