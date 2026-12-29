// Package shopping implements a family's shopping lists.
//
// Methods take the caller's family membership (the actor), as returned by
// family.Service.Membership, and act on the actor's family only. All members
// have the same rights, so there are no role checks.
//
// # Concurrency
//
// Every change to an existing list or its items runs in withOpenList, which
// locks the list first, so that none lands in a list that has just been
// completed. Postgres checks the query's WHERE clause again after waiting for
// the lock.
package shopping

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/lakaniemi/life-app/api/internal/db"
)

// The values of shopping_lists.kind.
const (
	KindGroceries = "groceries"
	KindPlain     = "plain"
)

var (
	// ErrListNotFound also covers completed lists, which can't be changed.
	ErrListNotFound = errors.New("shopping list not found")
	// ErrItemNotFound also covers items that are on another list.
	ErrItemNotFound = errors.New("shopping list item not found")
	// ErrIDTaken means that the ID the caller chose is used by something else.
	ErrIDTaken = errors.New("the id is already in use")
	// ErrNameTaken means that renaming an item would give two items on a list
	// the same name, ignoring case.
	ErrNameTaken = errors.New("another item on the list has this name")
)

// Service creates, reads and changes shopping lists.
type Service struct {
	pool    *pgxpool.Pool
	queries *db.Queries
}

// NewService returns a Service that stores shopping lists in pool's database.
func NewService(pool *pgxpool.Pool) *Service {
	return &Service{pool: pool, queries: db.New(pool)}
}

// ListWithItems is a shopping list and its items, in the order they were
// added.
type ListWithItems struct {
	db.ShoppingList
	Items []db.ShoppingListItem
}

// CreateList creates an open list in the actor's family. A nil name leaves it
// unnamed. If the family already has a list with this ID, the call is taken
// as a retry: it returns that list as it is now and changes nothing. If
// another family has it, it returns ErrIDTaken.
func (s *Service) CreateList(ctx context.Context, actor db.FamilyMember, listID uuid.UUID, kind string, name *string) (ListWithItems, error) {
	_, err := s.queries.CreateShoppingList(ctx, db.CreateShoppingListParams{
		ID:       listID,
		FamilyID: actor.FamilyID,
		Kind:     kind,
		Name:     name,
	})
	if err != nil {
		return ListWithItems{}, fmt.Errorf("create shopping list: %w", err)
	}

	list, err := s.queries.GetShoppingList(ctx, db.GetShoppingListParams{FamilyID: actor.FamilyID, ID: listID})
	if errors.Is(err, pgx.ErrNoRows) {
		return ListWithItems{}, ErrIDTaken
	}
	if err != nil {
		return ListWithItems{}, fmt.Errorf("get created shopping list: %w", err)
	}
	// A retry can find items that were added since the first attempt.
	lists, err := s.withItems(ctx, actor.FamilyID, []db.ShoppingList{list})
	if err != nil {
		return ListWithItems{}, err
	}
	return lists[0], nil
}

// ListOpen returns the open lists of the actor's family, newest first.
func (s *Service) ListOpen(ctx context.Context, actor db.FamilyMember) ([]ListWithItems, error) {
	lists, err := s.queries.ListOpenShoppingLists(ctx, actor.FamilyID)
	if err != nil {
		return nil, fmt.Errorf("list open shopping lists: %w", err)
	}
	return s.withItems(ctx, actor.FamilyID, lists)
}

func (s *Service) withItems(ctx context.Context, familyID uuid.UUID, lists []db.ShoppingList) ([]ListWithItems, error) {
	listIDs := make([]uuid.UUID, len(lists))
	for i, list := range lists {
		listIDs[i] = list.ID
	}
	items, err := s.queries.ListShoppingListItems(ctx, db.ListShoppingListItemsParams{FamilyID: familyID, ListIds: listIDs})
	if err != nil {
		return nil, fmt.Errorf("list shopping list items: %w", err)
	}

	itemsByList := make(map[uuid.UUID][]db.ShoppingListItem, len(lists))
	for _, item := range items {
		itemsByList[item.ListID] = append(itemsByList[item.ListID], item)
	}
	listsWithItems := make([]ListWithItems, len(lists))
	for i, list := range lists {
		listsWithItems[i] = ListWithItems{ShoppingList: list, Items: itemsByList[list.ID]}
	}
	return listsWithItems, nil
}

// withOpenList runs fn in a transaction that holds the list's lock, and commits
// if fn returns nil. It returns ErrListNotFound if the family has no such open
// list. Inside fn, use txQueries: s.queries would run outside the transaction.
func (s *Service) withOpenList(ctx context.Context, familyID, listID uuid.UUID, fn func(txQueries *db.Queries) error) error {
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		txQueries := s.queries.WithTx(tx)
		if err := lockOpenList(ctx, txQueries, familyID, listID); err != nil {
			return err
		}
		return fn(txQueries)
	})
}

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
