// Package shopping implements a family's shopping lists.
//
// Methods take the caller's family membership (the actor), as returned by
// family.Service.Membership, and act on the actor's family only. All members
// have the same rights, so there are no role checks.
package shopping

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/lakaniemi/life-app/api/internal/db"
)

// The values of shopping_lists.kind.
const (
	KindGroceries = "groceries"
	KindPlain     = "plain"
)

// ErrIDTaken means that the ID the caller chose is used by something else.
var ErrIDTaken = errors.New("the id is already in use")

// Service creates and reads shopping lists.
type Service struct {
	queries *db.Queries
}

// NewService returns a Service that stores shopping lists through queries.
func NewService(queries *db.Queries) *Service {
	return &Service{queries: queries}
}

// CreateList creates an open list in the actor's family. A nil name leaves it
// unnamed. If the family already has a list with this ID, the call is taken
// as a retry: it returns that list as it is now and changes nothing. If
// another family has it, it returns ErrIDTaken.
func (s *Service) CreateList(ctx context.Context, actor db.FamilyMember, listID uuid.UUID, kind string, name *string) (db.ShoppingList, error) {
	_, err := s.queries.CreateShoppingList(ctx, db.CreateShoppingListParams{
		ID:       listID,
		FamilyID: actor.FamilyID,
		Kind:     kind,
		Name:     name,
	})
	if err != nil {
		return db.ShoppingList{}, fmt.Errorf("create shopping list: %w", err)
	}

	list, err := s.queries.GetShoppingList(ctx, db.GetShoppingListParams{FamilyID: actor.FamilyID, ID: listID})
	if errors.Is(err, pgx.ErrNoRows) {
		return db.ShoppingList{}, ErrIDTaken
	}
	if err != nil {
		return db.ShoppingList{}, fmt.Errorf("get created shopping list: %w", err)
	}
	return list, nil
}

// ListOpen returns the open lists of the actor's family, newest first.
func (s *Service) ListOpen(ctx context.Context, actor db.FamilyMember) ([]db.ShoppingList, error) {
	lists, err := s.queries.ListOpenShoppingLists(ctx, actor.FamilyID)
	if err != nil {
		return nil, fmt.Errorf("list open shopping lists: %w", err)
	}
	return lists, nil
}
