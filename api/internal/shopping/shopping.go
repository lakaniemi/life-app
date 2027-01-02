// Package shopping implements a family's shopping lists.
//
// Methods take the caller's family membership (the actor), as returned by
// family.Service.Membership, and act on the actor's family only. All members
// have the same rights, so there are no role checks.
//
// # Concurrency
//
// Every change to a list's items runs in withOpenList, which locks the list
// first, so that none lands in a list that has just been completed. After
// waiting for the lock, Postgres returns the row as it is by then, or no row if
// the list was deleted. ChangeList and DeleteList need no transaction, because
// a single UPDATE or DELETE takes the same lock.
package shopping

import (
	"context"
	"errors"
	"fmt"
	"time"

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
	// ErrListNotFound also covers another family's lists.
	ErrListNotFound = errors.New("shopping list not found")
	// ErrListCompleted is only for changing items. The list itself can still
	// be changed.
	ErrListCompleted = errors.New("the shopping list is completed")
	// ErrItemNotFound also covers items that are on another list.
	ErrItemNotFound = errors.New("shopping list item not found")
	// ErrIDTaken means that the ID the caller chose is used by something else.
	ErrIDTaken = errors.New("the id is already in use")
	// ErrNameTaken is only for renaming. Adding a taken name isn't an error.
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

// NewList is a list to create.
type NewList struct {
	ID    uuid.UUID
	Kind  string
	Name  *string
	Items []NewItem
}

// CreateList creates an open list with its items in the actor's family. Items
// are added as by AddItem, so a repeated name is on the list once. If the
// family already has a list with this ID, the call is taken as a retry: it
// returns that list as it is now and changes nothing.
//
// It returns ErrIDTaken, and creates nothing, if another family has a list with
// the ID or if an item's ID is in use.
func (s *Service) CreateList(ctx context.Context, actor db.FamilyMember, newList NewList) (ListWithItems, error) {
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		txQueries := s.queries.WithTx(tx)
		createdCount, err := txQueries.CreateShoppingList(ctx, db.CreateShoppingListParams{
			ID:       newList.ID,
			FamilyID: actor.FamilyID,
			Kind:     newList.Kind,
			Name:     newList.Name,
		})
		if err != nil {
			return fmt.Errorf("create shopping list: %w", err)
		}
		if createdCount == 0 {
			return nil
		}
		for _, item := range newList.Items {
			if _, err := addItem(ctx, txQueries, actor.FamilyID, newList.ID, item); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return ListWithItems{}, err
	}

	list, err := s.queries.GetShoppingList(ctx, db.GetShoppingListParams{FamilyID: actor.FamilyID, ID: newList.ID})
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

// ListChanges are the changes to make to a list. A nil field stays as it is.
type ListChanges struct {
	Name      *string
	Completed *bool
}

// ChangeList changes a list of the actor's family, open or completed, and
// returns the updated list. It returns ErrListNotFound if the family has no
// such list.
func (s *Service) ChangeList(ctx context.Context, actor db.FamilyMember, listID uuid.UUID, changes ListChanges) (ListWithItems, error) {
	list, err := s.queries.UpdateShoppingList(ctx, db.UpdateShoppingListParams{
		FamilyID:  actor.FamilyID,
		ID:        listID,
		Name:      changes.Name,
		Completed: changes.Completed,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return ListWithItems{}, ErrListNotFound
	}
	if err != nil {
		return ListWithItems{}, fmt.Errorf("update shopping list: %w", err)
	}
	lists, err := s.withItems(ctx, actor.FamilyID, []db.ShoppingList{list})
	if err != nil {
		return ListWithItems{}, err
	}
	return lists[0], nil
}

// DeleteList deletes a list of the actor's family, open or completed. Its items
// go with it through ON DELETE CASCADE. It returns ErrListNotFound if the family
// has no such list.
func (s *Service) DeleteList(ctx context.Context, actor db.FamilyMember, listID uuid.UUID) error {
	deletedCount, err := s.queries.DeleteShoppingList(ctx, db.DeleteShoppingListParams{FamilyID: actor.FamilyID, ID: listID})
	if err != nil {
		return fmt.Errorf("delete shopping list: %w", err)
	}
	if deletedCount == 0 {
		return ErrListNotFound
	}
	return nil
}

// ListOpen returns the open lists of the actor's family, newest first.
func (s *Service) ListOpen(ctx context.Context, actor db.FamilyMember) ([]ListWithItems, error) {
	lists, err := s.queries.ListOpenShoppingLists(ctx, actor.FamilyID)
	if err != nil {
		return nil, fmt.Errorf("list open shopping lists: %w", err)
	}
	return s.withItems(ctx, actor.FamilyID, lists)
}

const pageSize = 20

// ListCursor is the position of a list among the family's lists, newest first.
type ListCursor struct {
	CreatedAt time.Time
	ID        uuid.UUID
}

// ListAll returns a page of the lists of the actor's family, open and
// completed, newest first. The page starts after the given cursor, or from the
// newest list if it's nil. The returned cursor is for the next page, and nil on
// the last one.
func (s *Service) ListAll(ctx context.Context, actor db.FamilyMember, after *ListCursor) ([]ListWithItems, *ListCursor, error) {
	return s.listPage(ctx, actor.FamilyID, false, after)
}

// ListCompleted is like ListAll, but returns only the completed lists.
func (s *Service) ListCompleted(ctx context.Context, actor db.FamilyMember, after *ListCursor) ([]ListWithItems, *ListCursor, error) {
	return s.listPage(ctx, actor.FamilyID, true, after)
}

func (s *Service) listPage(ctx context.Context, familyID uuid.UUID, onlyCompleted bool, after *ListCursor) ([]ListWithItems, *ListCursor, error) {
	params := db.ListShoppingListsPageParams{
		FamilyID:      familyID,
		OnlyCompleted: onlyCompleted,
		// The extra list only tells whether there's another page.
		MaxCount: pageSize + 1,
	}
	if after != nil {
		params.AfterCreatedAt = &after.CreatedAt
		params.AfterID = &after.ID
	}
	lists, err := s.queries.ListShoppingListsPage(ctx, params)
	if err != nil {
		return nil, nil, fmt.Errorf("list page of shopping lists: %w", err)
	}

	var next *ListCursor
	if len(lists) > pageSize {
		lists = lists[:pageSize]
		last := lists[pageSize-1]
		next = &ListCursor{CreatedAt: last.CreatedAt, ID: last.ID}
	}
	listsWithItems, err := s.withItems(ctx, familyID, lists)
	if err != nil {
		return nil, nil, err
	}
	return listsWithItems, next, nil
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
// if fn returns nil. It returns ErrListNotFound if the family has no such list,
// and ErrListCompleted if the list is completed. Inside fn, use txQueries:
// s.queries would run outside the transaction.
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
	list, err := txQueries.LockShoppingList(ctx, db.LockShoppingListParams{FamilyID: familyID, ID: listID})
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrListNotFound
	}
	if err != nil {
		return fmt.Errorf("lock shopping list: %w", err)
	}
	if list.CompletedAt != nil {
		return ErrListCompleted
	}
	return nil
}
