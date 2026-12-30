package shopping_test

import (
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
