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

// AddItem adds an item to an open list of the actor's family. Names are
// compared ignoring case. If the name is already on the list, it returns that
// item, with its own ID: a ticked one is unticked and gets the quantity, and
// an unticked one stays as it is. That also makes the call safe to retry.
//
// On a grocery list, a new item takes its name and category from the family's
// catalogue, and joins the catalogue if it isn't there.
//
// It returns ErrListNotFound if the family has no such open list, and
// ErrIDTaken if a different item has the ID.
func (s *Service) AddItem(ctx context.Context, actor db.FamilyMember, listID, itemID uuid.UUID, name string, quantity int32) (db.ShoppingListItem, error) {
	var added db.ShoppingListItem
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		txQueries := s.queries.WithTx(tx)
		list, err := lockOpenList(ctx, txQueries, actor.FamilyID, listID)
		if err != nil {
			return err
		}

		existing, err := txQueries.GetShoppingListItemByName(ctx, db.GetShoppingListItemByNameParams{
			FamilyID: actor.FamilyID, ListID: listID, Name: name,
		})
		if err == nil {
			added, err = untickItem(ctx, txQueries, existing, quantity)
			return err
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return fmt.Errorf("get shopping list item by name: %w", err)
		}

		category := CategoryOther
		if list.Kind == KindGroceries {
			catalogueItem, err := findOrAddCatalogueItem(ctx, txQueries, actor.FamilyID, name)
			if err != nil {
				return err
			}
			name, category = catalogueItem.Name, catalogueItem.Category
		}
		added, err = txQueries.CreateShoppingListItem(ctx, db.CreateShoppingListItemParams{
			ID:       itemID,
			FamilyID: actor.FamilyID,
			ListID:   listID,
			Name:     name,
			Category: category,
			Quantity: quantity,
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
func lockOpenList(ctx context.Context, txQueries *db.Queries, familyID, listID uuid.UUID) (db.ShoppingList, error) {
	list, err := txQueries.LockOpenShoppingList(ctx, db.LockOpenShoppingListParams{FamilyID: familyID, ID: listID})
	if errors.Is(err, pgx.ErrNoRows) {
		return db.ShoppingList{}, ErrListNotFound
	}
	if err != nil {
		return db.ShoppingList{}, fmt.Errorf("lock shopping list: %w", err)
	}
	return list, nil
}

// untickItem unticks a ticked item and sets its quantity. An unticked item is
// returned as it is.
func untickItem(ctx context.Context, txQueries *db.Queries, item db.ShoppingListItem, quantity int32) (db.ShoppingListItem, error) {
	if !item.Ticked {
		return item, nil
	}
	unticked, err := txQueries.UntickShoppingListItem(ctx, db.UntickShoppingListItemParams{
		FamilyID: item.FamilyID, ID: item.ID, Quantity: quantity,
	})
	if err != nil {
		return db.ShoppingListItem{}, fmt.Errorf("untick shopping list item: %w", err)
	}
	return unticked, nil
}

func findOrAddCatalogueItem(ctx context.Context, txQueries *db.Queries, familyID uuid.UUID, name string) (db.CatalogueItem, error) {
	err := txQueries.AddCatalogueItemIfAbsent(ctx, db.AddCatalogueItemIfAbsentParams{
		FamilyID: familyID, Name: name, Category: CategoryOther,
	})
	if err != nil {
		return db.CatalogueItem{}, fmt.Errorf("add catalogue item: %w", err)
	}
	catalogueItem, err := txQueries.GetCatalogueItemByName(ctx, db.GetCatalogueItemByNameParams{FamilyID: familyID, Name: name})
	if err != nil {
		return db.CatalogueItem{}, fmt.Errorf("get catalogue item by name: %w", err)
	}
	return catalogueItem, nil
}
