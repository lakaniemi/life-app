package shopping_test

import (
	"sync"
	"testing"

	"github.com/google/uuid"

	"github.com/lakaniemi/life-app/api/internal/db"
	"github.com/lakaniemi/life-app/api/internal/dbtest"
	"github.com/lakaniemi/life-app/api/internal/shopping"
)

// TestConcurrentAddsOfOneName catches a missing list lock. Without it, two
// members who add the same name at the same time both find it missing from the
// list, and the second insert fails on the unique index. Timing decides
// whether the two calls overlap, so the test repeats on a new list each round.
//
// The list is plain because on a grocery list the calls would also wait for
// each other in the catalogue, which hides a missing lock.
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
		if _, err := shoppingService.CreateList(ctx, actor, listID, shopping.KindPlain, nil); err != nil {
			t.Fatalf("create list: %v", err)
		}

		// Each goroutine writes only its own elements, so these need no mutex.
		items := make([]db.ShoppingListItem, 2)
		errs := make([]error, 2)
		var adds sync.WaitGroup
		for i := range items {
			adds.Go(func() {
				items[i], errs[i] = shoppingService.AddItem(ctx, actor, listID, uuid.New(), "Nails", 1)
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
