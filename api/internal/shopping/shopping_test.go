package shopping_test

import (
	"errors"
	"fmt"
	"sync"
	"testing"

	"github.com/google/uuid"

	"github.com/lakaniemi/life-app/api/internal/db"
	"github.com/lakaniemi/life-app/api/internal/dbtest"
	"github.com/lakaniemi/life-app/api/internal/shopping"
)

// Without the list lock, the second insert fails on the unique index. Timing
// decides whether the two calls overlap, so the test repeats.
func TestConcurrentAddsOfOneName(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	pool := dbtest.New(t)
	shoppingService := shopping.NewService(pool)
	familyID := uuid.New()
	if _, err := db.New(pool).CreateFamily(ctx, db.CreateFamilyParams{ID: familyID, Name: "Smiths"}); err != nil {
		t.Fatalf("create family: %v", err)
	}
	actor := db.FamilyMember{FamilyID: familyID}

	for round := range 20 {
		listID := uuid.New()
		if _, err := shoppingService.CreateList(ctx, actor, shopping.NewList{ID: listID, Kind: shopping.KindGroceries}); err != nil {
			t.Fatalf("create list: %v", err)
		}

		items := make([]db.ShoppingListItem, 2)
		errs := make([]error, 2)
		var adds sync.WaitGroup
		for i := range items {
			adds.Go(func() {
				items[i], errs[i] = shoppingService.AddItem(ctx, actor, listID, shopping.NewItem{
					ID: uuid.New(), Name: "Milk", Category: shopping.CategoryOther, Quantity: 1,
				})
			})
		}
		adds.Wait()

		for _, err := range errs {
			if err != nil {
				t.Fatalf("round %d: add item: %v", round, err)
			}
		}
		if items[0].ID != items[1].ID {
			t.Fatalf("round %d: the adds returned items %s and %s, want the same one", round, items[0].ID, items[1].ID)
		}
	}
}

// Without the list lock, an item can be added after the list was completed.
func TestConcurrentAddAndComplete(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	pool := dbtest.New(t)
	shoppingService := shopping.NewService(pool)
	familyID := uuid.New()
	if _, err := db.New(pool).CreateFamily(ctx, db.CreateFamilyParams{ID: familyID, Name: "Smiths"}); err != nil {
		t.Fatalf("create family: %v", err)
	}
	actor := db.FamilyMember{FamilyID: familyID}

	for round := range 50 {
		listID := uuid.New()
		if _, err := shoppingService.CreateList(ctx, actor, shopping.NewList{ID: listID, Kind: shopping.KindGroceries}); err != nil {
			t.Fatalf("create list: %v", err)
		}

		addErrs := make([]error, 10)
		var completeErr error
		var completed shopping.ListWithItems
		var calls sync.WaitGroup
		for i := range addErrs {
			calls.Go(func() {
				_, addErrs[i] = shoppingService.AddItem(ctx, actor, listID, shopping.NewItem{
					ID: uuid.New(), Name: fmt.Sprintf("Item %d", i), Category: shopping.CategoryOther, Quantity: 1,
				})
			})
		}
		calls.Go(func() {
			completed, completeErr = shoppingService.ChangeList(ctx, actor, listID, shopping.ListChanges{Completed: new(true)})
		})
		calls.Wait()

		if completeErr != nil {
			t.Fatalf("round %d: complete list: %v", round, completeErr)
		}
		addedCount := 0
		for _, err := range addErrs {
			if err == nil {
				addedCount++
			} else if !errors.Is(err, shopping.ErrListCompleted) {
				t.Fatalf("round %d: add item: %v", round, err)
			}
		}
		if addedCount != len(completed.Items) {
			t.Fatalf("round %d: %d items were added, but the completed list has %d", round, addedCount, len(completed.Items))
		}
	}
}
