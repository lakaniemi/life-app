package server

import (
	"net/http"
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/lakaniemi/life-app/api/internal/db"
	"github.com/lakaniemi/life-app/api/internal/family"
	"github.com/lakaniemi/life-app/api/internal/shopping"
)

func TestCreateShoppingList(t *testing.T) {
	t.Parallel()

	t.Run("any member creates a list, with or without a name", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		unnamedID, namedID := uuid.New(), uuid.New()

		rec := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Bob",
			map[string]any{"id": unnamedID, "kind": "groceries"})

		checkStatus(t, rec, http.StatusCreated)
		checkBody(t, rec, map[string]any{"shoppingList": map[string]any{
			"id": unnamedID.String(), "kind": "groceries", "name": nil, "createdAt": anyTimestamp, "completed": false, "completedAt": nil, "items": []any{},
		}})

		rec = fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Bob",
			map[string]any{"id": namedID, "kind": "plain", "name": " Hardware store "})

		checkStatus(t, rec, http.StatusCreated)
		checkBody(t, rec, map[string]any{"shoppingList": map[string]any{
			"id": namedID.String(), "kind": "plain", "name": "Hardware store", "createdAt": anyTimestamp, "completed": false, "completedAt": nil, "items": []any{},
		}})
		if lists := fixture.openShoppingLists(t); len(lists) != 2 {
			t.Errorf("open lists = %+v, want both", lists)
		}
	})

	t.Run("a list is created with items, in the given order and each name once", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		listID, milkID, breadID, eggsID := uuid.New(), uuid.New(), uuid.New(), uuid.New()

		rec := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Bob",
			map[string]any{"id": listID, "kind": "groceries", "items": []any{
				map[string]any{"id": milkID, "name": " Milk ", "category": "dairy", "quantity": 2},
				map[string]any{"id": breadID, "name": "Bread"},
				map[string]any{"id": uuid.New(), "name": "mILK", "quantity": 5},
				map[string]any{"id": eggsID, "name": "Eggs"},
			}})

		checkStatus(t, rec, http.StatusCreated)
		checkBody(t, rec, map[string]any{"shoppingList": map[string]any{
			"id": listID.String(), "kind": "groceries", "name": nil, "createdAt": anyTimestamp, "completed": false, "completedAt": nil, "items": []any{
				map[string]any{"id": milkID.String(), "name": "Milk", "category": "dairy", "quantity": 2.0, "ticked": false},
				map[string]any{"id": breadID.String(), "name": "Bread", "category": "other", "quantity": 1.0, "ticked": false},
				map[string]any{"id": eggsID.String(), "name": "Eggs", "category": "other", "quantity": 1.0, "ticked": false},
			},
		}})
		created := decode[shoppingListEnvelope](t, rec).ShoppingList
		checkDiff(t, "open lists", []shoppingListResponse{created}, fixture.openShoppingLists(t))
	})

	t.Run("no list is created if an item's id is taken", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		existingID := fixture.server.seedShoppingList(t, fixture.family.ID, "Existing")
		itemID := fixture.server.seedShoppingListItem(t, fixture.family.ID, existingID, "Milk")
		before := fixture.openShoppingLists(t)

		rec := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Alice",
			map[string]any{"id": uuid.New(), "kind": "groceries", "items": []any{
				map[string]any{"id": uuid.New(), "name": "Bread"},
				map[string]any{"id": itemID, "name": "Eggs"},
			}})

		checkStatus(t, rec, http.StatusConflict)
		checkErrorCode(t, rec, "id_taken")
		checkDiff(t, "open lists", before, fixture.openShoppingLists(t))
	})

	t.Run("repeating an id returns the existing list unchanged", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		listID := uuid.New()

		first := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Alice",
			map[string]any{"id": listID, "kind": "groceries", "name": "Original", "items": []any{
				map[string]any{"id": uuid.New(), "name": "Milk"},
			}})
		second := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Alice",
			map[string]any{"id": listID, "kind": "plain", "name": "Changed", "items": []any{
				map[string]any{"id": uuid.New(), "name": "Bread"},
			}})

		checkStatus(t, first, http.StatusCreated)
		checkStatus(t, second, http.StatusCreated)
		created := decode[shoppingListEnvelope](t, first).ShoppingList
		checkDiff(t, "second list", created, decode[shoppingListEnvelope](t, second).ShoppingList)
		checkDiff(t, "open lists", []shoppingListResponse{created}, fixture.openShoppingLists(t))
	})

	t.Run("another family's list id is taken", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		joneses := fixture.server.seedFamily(t, "Joneses")
		fixture.server.seedMember(t, joneses.ID, fixture.users["Mallory"].User, family.RoleAdmin)
		listID := fixture.server.seedShoppingList(t, joneses.ID, "Party")

		rec := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Alice",
			map[string]any{"id": listID, "kind": "plain", "name": "Mine"})

		checkStatus(t, rec, http.StatusConflict)
		checkErrorCode(t, rec, "id_taken")
		if lists := fixture.openShoppingLists(t); len(lists) != 0 {
			t.Errorf("open lists = %+v, want none", lists)
		}
		rec = fixture.do(t, http.MethodGet, "/families/"+joneses.ID.String()+"/shopping-lists?completed=false", "Mallory", nil)
		checkStatus(t, rec, http.StatusOK)
		checkBody(t, rec, map[string]any{
			"shoppingLists": []any{
				map[string]any{"id": listID.String(), "kind": "groceries", "name": "Party", "createdAt": anyTimestamp, "completed": false, "completedAt": nil, "items": []any{}},
			},
			"nextPageToken": nil,
		})
	})

	t.Run("rejects invalid bodies", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)

		tests := []struct {
			name string
			body map[string]any
			want fieldError
		}{
			{"missing id", map[string]any{"kind": "groceries"}, fieldError{Field: "id", Rule: "required"}},
			{"unknown kind", map[string]any{"id": uuid.New(), "kind": "wishes"}, fieldError{Field: "kind", Rule: "oneof"}},
			{"blank name", map[string]any{"id": uuid.New(), "kind": "plain", "name": "  "}, fieldError{Field: "name", Rule: "min"}},
			{"invalid item", map[string]any{"id": uuid.New(), "kind": "groceries", "items": []any{
				map[string]any{"id": uuid.New(), "name": "Milk"},
				map[string]any{"id": uuid.New(), "name": "  "},
			}}, fieldError{Field: "items[1].name", Rule: "required"}},
		}
		for _, tt := range tests {
			t.Run(tt.name, func(t *testing.T) {
				rec := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Alice", tt.body)

				checkStatus(t, rec, http.StatusBadRequest)
				checkErrorCode(t, rec, "invalid_body")
				checkDiff(t, "fields", []fieldError{tt.want}, decode[errorResponse](t, rec).Error.Fields)
			})
		}
	})
}

func TestPatchShoppingList(t *testing.T) {
	t.Parallel()

	t.Run("any member changes a list, and what isn't sent stays as it is", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		otherID := fixture.server.seedShoppingList(t, fixture.family.ID, "Other")
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
		milkID := fixture.server.seedShoppingListItem(t, fixture.family.ID, listID, "Milk")

		steps := []struct {
			name          string
			body          map[string]any
			wantName      string
			wantCompleted bool
		}{
			{"rename", map[string]any{"name": " Cottage "}, "Cottage", false},
			{"complete", map[string]any{"completed": true}, "Cottage", true},
			{"rename when completed", map[string]any{"name": "Cottage trip"}, "Cottage trip", true},
			{"change nothing", map[string]any{}, "Cottage trip", true},
			{"reopen", map[string]any{"completed": false}, "Cottage trip", false},
		}
		// Each step continues from the previous one, so they aren't subtests.
		for _, step := range steps {
			t.Log(step.name)
			rec := fixture.do(t, http.MethodPatch, fixture.shoppingListsPath()+"/"+listID.String(), "Bob", step.body)

			var wantCompletedAt any
			if step.wantCompleted {
				wantCompletedAt = anyTimestamp
			}
			checkStatus(t, rec, http.StatusOK)
			checkBody(t, rec, map[string]any{"shoppingList": map[string]any{
				"id": listID.String(), "kind": "groceries", "name": step.wantName, "createdAt": anyTimestamp,
				"completed": step.wantCompleted, "completedAt": wantCompletedAt, "items": []any{
					map[string]any{"id": milkID.String(), "name": "Milk", "category": "dairy", "quantity": 2.0, "ticked": false},
				},
			}})
			var openIDs []uuid.UUID
			for _, list := range fixture.openShoppingLists(t) {
				openIDs = append(openIDs, list.ID)
			}
			wantOpenIDs := []uuid.UUID{listID, otherID}
			if step.wantCompleted {
				wantOpenIDs = []uuid.UUID{otherID}
			}
			checkDiff(t, "open lists", wantOpenIDs, openIDs)
		}
	})

	t.Run("a completed list keeps its completion time", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
		patchedCompletedAt := func(body map[string]any) *time.Time {
			t.Helper()
			rec := fixture.do(t, http.MethodPatch, fixture.shoppingListsPath()+"/"+listID.String(), "Alice", body)
			checkStatus(t, rec, http.StatusOK)
			return decode[shoppingListEnvelope](t, rec).ShoppingList.CompletedAt
		}

		completedAt := patchedCompletedAt(map[string]any{"completed": true})

		checkDiff(t, "time after completing again", completedAt, patchedCompletedAt(map[string]any{"completed": true}))
		checkDiff(t, "time after renaming", completedAt, patchedCompletedAt(map[string]any{"name": "Renamed"}))
	})

	t.Run("only the family's lists are found", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		joneses := fixture.server.seedFamily(t, "Joneses")
		otherFamilysID := fixture.server.seedShoppingList(t, joneses.ID, "Party")

		for _, listID := range []string{uuid.NewString(), "not-a-uuid", otherFamilysID.String()} {
			rec := fixture.do(t, http.MethodPatch, fixture.shoppingListsPath()+"/"+listID, "Alice", map[string]any{"completed": true})

			checkStatus(t, rec, http.StatusNotFound)
			checkErrorCode(t, rec, "not_found")
		}

		openLists, err := fixture.server.queries.ListOpenShoppingLists(t.Context(), joneses.ID)
		if err != nil {
			t.Fatalf("list the other family's open lists: %v", err)
		}
		if len(openLists) != 1 {
			t.Errorf("the other family has %d open lists, want 1", len(openLists))
		}
	})

	t.Run("rejects a blank name", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")

		rec := fixture.do(t, http.MethodPatch, fixture.shoppingListsPath()+"/"+listID.String(), "Alice", map[string]any{"name": "  "})

		checkStatus(t, rec, http.StatusBadRequest)
		checkErrorCode(t, rec, "invalid_body")
		checkDiff(t, "fields", []fieldError{{Field: "name", Rule: "min"}}, decode[errorResponse](t, rec).Error.Fields)
	})
}

func TestDeleteShoppingList(t *testing.T) {
	t.Parallel()

	t.Run("any member deletes a list with its items, open or completed", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		otherID := fixture.server.seedShoppingList(t, fixture.family.ID, "Other")
		fixture.server.seedShoppingListItem(t, fixture.family.ID, otherID, "Eggs")
		want := fixture.openShoppingLists(t)
		openID := fixture.server.seedShoppingList(t, fixture.family.ID, "Open")
		fixture.server.seedShoppingListItem(t, fixture.family.ID, openID, "Milk")
		completedID := fixture.server.seedShoppingList(t, fixture.family.ID, "Completed")
		fixture.server.seedShoppingListItem(t, fixture.family.ID, completedID, "Bread")
		fixture.server.completeShoppingList(t, fixture.family.ID, completedID)

		for _, listID := range []uuid.UUID{openID, completedID} {
			path := fixture.shoppingListsPath() + "/" + listID.String()

			rec := fixture.do(t, http.MethodDelete, path, "Bob", nil)
			checkStatus(t, rec, http.StatusNoContent)

			rec = fixture.do(t, http.MethodDelete, path, "Bob", nil)
			checkStatus(t, rec, http.StatusNotFound)
			checkErrorCode(t, rec, "not_found")
		}
		checkDiff(t, "open lists", want, fixture.openShoppingLists(t))
	})

	t.Run("only the family's lists are found", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		joneses := fixture.server.seedFamily(t, "Joneses")
		otherFamilysID := fixture.server.seedShoppingList(t, joneses.ID, "Party")

		for _, listID := range []string{uuid.NewString(), "not-a-uuid", otherFamilysID.String()} {
			rec := fixture.do(t, http.MethodDelete, fixture.shoppingListsPath()+"/"+listID, "Alice", nil)

			checkStatus(t, rec, http.StatusNotFound)
			checkErrorCode(t, rec, "not_found")
		}

		openLists, err := fixture.server.queries.ListOpenShoppingLists(t.Context(), joneses.ID)
		if err != nil {
			t.Fatalf("list the other family's open lists: %v", err)
		}
		if len(openLists) != 1 {
			t.Errorf("the other family has %d open lists, want 1", len(openLists))
		}
	})
}

func TestCreateShoppingListItem(t *testing.T) {
	t.Parallel()

	t.Run("any member adds items to a list", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		otherListID := fixture.server.seedShoppingList(t, fixture.family.ID, "Other")
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
		milkID, breadID := uuid.New(), uuid.New()

		rec := fixture.do(t, http.MethodPost, fixture.shoppingListItemsPath(listID), "Bob",
			map[string]any{"id": milkID, "name": " Milk ", "category": "dairy", "quantity": 2})

		checkStatus(t, rec, http.StatusCreated)
		checkBody(t, rec, map[string]any{"shoppingListItem": map[string]any{
			"id": milkID.String(), "name": "Milk", "category": "dairy", "quantity": 2.0, "ticked": false,
		}})

		bread := fixture.addShoppingListItem(t, listID, map[string]any{"id": breadID, "name": "Bread"})

		checkDiff(t, "item without a category or quantity", shoppingListItemResponse{ID: breadID, Name: "Bread", Category: "other", Quantity: 1}, bread)
		milk := decode[shoppingListItemEnvelope](t, rec).ShoppingListItem
		lists := fixture.openShoppingLists(t)
		checkDiff(t, "list", []shoppingListItemResponse{milk, bread}, lists[0].Items)
		if lists[1].ID != otherListID || len(lists[1].Items) != 0 {
			t.Errorf("other list = %+v, want it empty", lists[1])
		}
	})

	t.Run("adding a name again returns the item already on the list", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
		request := map[string]any{"id": uuid.New(), "name": "Äyriäinen", "quantity": 2}

		added := fixture.addShoppingListItem(t, listID, request)
		retried := fixture.addShoppingListItem(t, listID, request)
		duplicate := fixture.addShoppingListItem(t, listID, map[string]any{"id": uuid.New(), "name": "äYRIÄINEN", "quantity": 5})

		checkDiff(t, "retried item", added, retried)
		checkDiff(t, "duplicate item", added, duplicate)
		checkDiff(t, "list", []shoppingListItemResponse{added}, fixture.openShoppingLists(t)[0].Items)
	})

	// The categories are listed in both the request's validation and the
	// table's CHECK. One missing from the CHECK would be a 500.
	t.Run("accepts every category", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")

		for _, category := range []string{
			"produce", "bread", "meat_fish", "ready_meals", "dairy", "dry_goods", "canned",
			"condiments", "drinks", "baby", "household", "snacks", "frozen", "other",
		} {
			item := fixture.addShoppingListItem(t, listID, map[string]any{"id": uuid.New(), "name": "Some " + category, "category": category})
			if item.Category != category {
				t.Errorf("category = %q, want %q", item.Category, category)
			}
		}
	})

	t.Run("a different item's id is taken", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
		itemID := fixture.server.seedShoppingListItem(t, fixture.family.ID, listID, "Milk")

		rec := fixture.do(t, http.MethodPost, fixture.shoppingListItemsPath(listID), "Alice",
			map[string]any{"id": itemID, "name": "Bread"})

		checkStatus(t, rec, http.StatusConflict)
		checkErrorCode(t, rec, "id_taken")
		want := []shoppingListItemResponse{{ID: itemID, Name: "Milk", Category: "dairy", Quantity: 2}}
		checkDiff(t, "list", want, fixture.openShoppingLists(t)[0].Items)
	})

	t.Run("only the family's lists are found", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		joneses := fixture.server.seedFamily(t, "Joneses")
		otherFamilysID := fixture.server.seedShoppingList(t, joneses.ID, "Party")

		tests := []struct {
			name   string
			listID string
		}{
			{"unknown", uuid.NewString()},
			{"malformed", "not-a-uuid"},
			{"another family's", otherFamilysID.String()},
		}
		for _, tt := range tests {
			t.Run(tt.name, func(t *testing.T) {
				rec := fixture.do(t, http.MethodPost, fixture.shoppingListsPath()+"/"+tt.listID+"/items", "Alice",
					map[string]any{"id": uuid.New(), "name": "Milk"})

				checkStatus(t, rec, http.StatusNotFound)
				checkErrorCode(t, rec, "not_found")
			})
		}

		// Alice can't read the other family's list, so this asks the database.
		var itemCount int
		if err := fixture.server.pool.QueryRow(t.Context(), "SELECT count(*) FROM shopping_list_items").Scan(&itemCount); err != nil {
			t.Fatalf("count items: %v", err)
		}
		if itemCount != 0 {
			t.Errorf("%d items were added, want none", itemCount)
		}
	})

	t.Run("rejects invalid bodies", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")

		tests := []struct {
			name string
			body map[string]any
			want fieldError
		}{
			{"missing id", map[string]any{"name": "Milk"}, fieldError{Field: "id", Rule: "required"}},
			{"blank name", map[string]any{"id": uuid.New(), "name": "  "}, fieldError{Field: "name", Rule: "required"}},
			{"unknown category", map[string]any{"id": uuid.New(), "name": "Milk", "category": "toys"}, fieldError{Field: "category", Rule: "oneof"}},
			{"zero quantity", map[string]any{"id": uuid.New(), "name": "Milk", "quantity": 0}, fieldError{Field: "quantity", Rule: "min"}},
		}
		for _, tt := range tests {
			t.Run(tt.name, func(t *testing.T) {
				rec := fixture.do(t, http.MethodPost, fixture.shoppingListItemsPath(listID), "Alice", tt.body)

				checkStatus(t, rec, http.StatusBadRequest)
				checkErrorCode(t, rec, "invalid_body")
				checkDiff(t, "fields", []fieldError{tt.want}, decode[errorResponse](t, rec).Error.Fields)
			})
		}
	})
}

func TestPatchShoppingListItem(t *testing.T) {
	t.Parallel()

	t.Run("any member changes an item, and what isn't sent stays as it is", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
		milkID := fixture.server.seedShoppingListItem(t, fixture.family.ID, listID, "Milk")
		breadID := fixture.server.seedShoppingListItem(t, fixture.family.ID, listID, "Bread")
		milkPath := fixture.shoppingListItemsPath(listID) + "/" + milkID.String()

		steps := []struct {
			name string
			body map[string]any
			want map[string]any
		}{
			{
				"tick", map[string]any{"ticked": true},
				map[string]any{"id": milkID.String(), "name": "Milk", "category": "dairy", "quantity": 2.0, "ticked": true},
			},
			{
				"change the rest", map[string]any{"name": " Oat milk ", "category": "drinks", "quantity": 3},
				map[string]any{"id": milkID.String(), "name": "Oat milk", "category": "drinks", "quantity": 3.0, "ticked": true},
			},
			{
				"change nothing", map[string]any{},
				map[string]any{"id": milkID.String(), "name": "Oat milk", "category": "drinks", "quantity": 3.0, "ticked": true},
			},
			{
				"untick", map[string]any{"ticked": false},
				map[string]any{"id": milkID.String(), "name": "Oat milk", "category": "drinks", "quantity": 3.0, "ticked": false},
			},
		}
		// Each step continues from the previous one, so they aren't subtests.
		for _, step := range steps {
			t.Log(step.name)
			rec := fixture.do(t, http.MethodPatch, milkPath, "Bob", step.body)

			checkStatus(t, rec, http.StatusOK)
			checkBody(t, rec, map[string]any{"shoppingListItem": step.want})
		}
		want := []shoppingListItemResponse{
			{ID: milkID, Name: "Oat milk", Category: "drinks", Quantity: 3},
			{ID: breadID, Name: "Bread", Category: "dairy", Quantity: 2},
		}
		checkDiff(t, "list", want, fixture.openShoppingLists(t)[0].Items)
	})

	t.Run("a name can't be taken from another item on the list", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		otherListID := fixture.server.seedShoppingList(t, fixture.family.ID, "Other")
		fixture.server.seedShoppingListItem(t, fixture.family.ID, otherListID, "Eggs")
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
		milkID := fixture.server.seedShoppingListItem(t, fixture.family.ID, listID, "Milk")
		breadID := fixture.server.seedShoppingListItem(t, fixture.family.ID, listID, "Bread")
		breadPath := fixture.shoppingListItemsPath(listID) + "/" + breadID.String()

		rec := fixture.do(t, http.MethodPatch, breadPath, "Alice", map[string]any{"name": "mILK", "quantity": 5})

		checkStatus(t, rec, http.StatusConflict)
		checkErrorCode(t, rec, "name_taken")
		want := []shoppingListItemResponse{
			{ID: milkID, Name: "Milk", Category: "dairy", Quantity: 2},
			{ID: breadID, Name: "Bread", Category: "dairy", Quantity: 2},
		}
		checkDiff(t, "list", want, fixture.openShoppingLists(t)[0].Items)

		for _, name := range []string{"BREAD", "Eggs"} {
			rec := fixture.do(t, http.MethodPatch, breadPath, "Alice", map[string]any{"name": name})

			checkStatus(t, rec, http.StatusOK)
			if got := decode[shoppingListItemEnvelope](t, rec).ShoppingListItem.Name; got != name {
				t.Errorf("name = %q, want %q", got, name)
			}
		}
	})

	t.Run("rejects invalid bodies", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
		itemID := fixture.server.seedShoppingListItem(t, fixture.family.ID, listID, "Milk")

		tests := []struct {
			name string
			body map[string]any
			want fieldError
		}{
			{"blank name", map[string]any{"name": "  "}, fieldError{Field: "name", Rule: "min"}},
			{"unknown category", map[string]any{"category": "toys"}, fieldError{Field: "category", Rule: "oneof"}},
			{"zero quantity", map[string]any{"quantity": 0}, fieldError{Field: "quantity", Rule: "min"}},
		}
		for _, tt := range tests {
			t.Run(tt.name, func(t *testing.T) {
				rec := fixture.do(t, http.MethodPatch, fixture.shoppingListItemsPath(listID)+"/"+itemID.String(), "Alice", tt.body)

				checkStatus(t, rec, http.StatusBadRequest)
				checkErrorCode(t, rec, "invalid_body")
				checkDiff(t, "fields", []fieldError{tt.want}, decode[errorResponse](t, rec).Error.Fields)
			})
		}
	})
}

func TestDeleteShoppingListItem(t *testing.T) {
	t.Parallel()
	fixture := newFamilyFixture(t, family.RoleMember)
	listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
	milkID := fixture.server.seedShoppingListItem(t, fixture.family.ID, listID, "Milk")
	breadID := fixture.server.seedShoppingListItem(t, fixture.family.ID, listID, "Bread")
	milkPath := fixture.shoppingListItemsPath(listID) + "/" + milkID.String()

	rec := fixture.do(t, http.MethodDelete, milkPath, "Bob", nil)

	checkStatus(t, rec, http.StatusNoContent)
	bread := shoppingListItemResponse{ID: breadID, Name: "Bread", Category: "dairy", Quantity: 2}
	checkDiff(t, "list", []shoppingListItemResponse{bread}, fixture.openShoppingLists(t)[0].Items)

	rec = fixture.do(t, http.MethodDelete, milkPath, "Bob", nil)

	checkStatus(t, rec, http.StatusNotFound)
	checkErrorCode(t, rec, "not_found")

	// The app's Undo adds the item back with the ID it had.
	restored := fixture.addShoppingListItem(t, listID, map[string]any{"id": milkID, "name": "Milk", "category": "dairy", "quantity": 2})

	checkDiff(t, "list after Undo", []shoppingListItemResponse{bread, restored}, fixture.openShoppingLists(t)[0].Items)
}

func TestShoppingListItemNotFound(t *testing.T) {
	t.Parallel()
	fixture := newFamilyFixture(t, family.RoleMember)
	listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
	itemID := fixture.server.seedShoppingListItem(t, fixture.family.ID, listID, "Milk")
	otherListID := fixture.server.seedShoppingList(t, fixture.family.ID, "Other")
	joneses := fixture.server.seedFamily(t, "Joneses")
	otherFamilysListID := fixture.server.seedShoppingList(t, joneses.ID, "Party")
	otherFamilysItemID := fixture.server.seedShoppingListItem(t, joneses.ID, otherFamilysListID, "Cake")

	// Not all of the items can be read as Alice, so this asks the database.
	allItems := func() []db.ShoppingListItem {
		t.Helper()
		rows, err := fixture.server.pool.Query(t.Context(), "SELECT * FROM shopping_list_items ORDER BY id")
		if err != nil {
			t.Fatalf("query items: %v", err)
		}
		items, err := pgx.CollectRows(rows, pgx.RowToStructByPos[db.ShoppingListItem])
		if err != nil {
			t.Fatalf("read items: %v", err)
		}
		return items
	}
	before := allItems()

	tests := []struct {
		name   string
		listID string
		itemID string
	}{
		{"unknown item", listID.String(), uuid.NewString()},
		{"malformed item", listID.String(), "not-a-uuid"},
		{"malformed list", "not-a-uuid", itemID.String()},
		{"item on another list", otherListID.String(), itemID.String()},
		{"another family's list", otherFamilysListID.String(), otherFamilysItemID.String()},
		{"another family's item", listID.String(), otherFamilysItemID.String()},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			path := fixture.shoppingListsPath() + "/" + tt.listID + "/items/" + tt.itemID

			rec := fixture.do(t, http.MethodPatch, path, "Alice", map[string]any{"ticked": true})
			checkStatus(t, rec, http.StatusNotFound)
			checkErrorCode(t, rec, "not_found")

			rec = fixture.do(t, http.MethodDelete, path, "Alice", nil)
			checkStatus(t, rec, http.StatusNotFound)
			checkErrorCode(t, rec, "not_found")
		})
	}

	checkDiff(t, "items", before, allItems())
}

func TestCompletedShoppingListItems(t *testing.T) {
	t.Parallel()
	fixture := newFamilyFixture(t, family.RoleMember)
	listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
	itemID := fixture.server.seedShoppingListItem(t, fixture.family.ID, listID, "Milk")
	fixture.server.completeShoppingList(t, fixture.family.ID, listID)
	itemsPath := fixture.shoppingListItemsPath(listID)

	tests := []struct {
		name   string
		method string
		path   string
		body   any
	}{
		{"add", http.MethodPost, itemsPath, map[string]any{"id": uuid.New(), "name": "Bread"}},
		{"change", http.MethodPatch, itemsPath + "/" + itemID.String(), map[string]any{"ticked": true}},
		{"remove", http.MethodDelete, itemsPath + "/" + itemID.String(), nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := fixture.do(t, tt.method, tt.path, "Alice", tt.body)

			checkStatus(t, rec, http.StatusConflict)
			checkErrorCode(t, rec, "list_completed")
		})
	}

	// Reopening is the only way to read the list through the API.
	rec := fixture.do(t, http.MethodPatch, fixture.shoppingListsPath()+"/"+listID.String(), "Alice", map[string]any{"completed": false})
	checkStatus(t, rec, http.StatusOK)
	want := []shoppingListItemResponse{{ID: itemID, Name: "Milk", Category: "dairy", Quantity: 2}}
	checkDiff(t, "items", want, decode[shoppingListEnvelope](t, rec).ShoppingList.Items)
}

func TestListShoppingItemSuggestions(t *testing.T) {
	t.Parallel()

	t.Run("suggests each name on the family's grocery lists once, the most used first", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		olderID := fixture.server.seedShoppingList(t, fixture.family.ID, "Older")
		newerID := fixture.server.seedShoppingList(t, fixture.family.ID, "Newer")
		// The older list gets its items last: the newest list decides, not the
		// newest item.
		fixture.addShoppingListItem(t, newerID, map[string]any{"id": uuid.New(), "name": "Milk", "category": "dairy"})
		fixture.addShoppingListItem(t, newerID, map[string]any{"id": uuid.New(), "name": "Bread", "category": "bread"})
		fixture.addShoppingListItem(t, olderID, map[string]any{"id": uuid.New(), "name": "milk"})
		fixture.addShoppingListItem(t, olderID, map[string]any{"id": uuid.New(), "name": "Apples", "category": "produce"})
		fixture.server.completeShoppingList(t, fixture.family.ID, olderID)
		// Neither of these may add names, or make Bread as common as Milk.
		rec := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Alice", map[string]any{
			"id": uuid.New(), "kind": "plain", "items": []any{
				map[string]any{"id": uuid.New(), "name": "Bread"},
				map[string]any{"id": uuid.New(), "name": "Screws"},
			},
		})
		checkStatus(t, rec, http.StatusCreated)
		joneses := fixture.server.seedFamily(t, "Joneses")
		otherFamilysListID := fixture.server.seedShoppingList(t, joneses.ID, "Party")
		fixture.server.seedShoppingListItem(t, joneses.ID, otherFamilysListID, "Bread")
		fixture.server.seedShoppingListItem(t, joneses.ID, otherFamilysListID, "Cake")

		rec = fixture.do(t, http.MethodGet, fixture.familyPath()+"/shopping-item-suggestions", "Bob", nil)

		checkStatus(t, rec, http.StatusOK)
		checkBody(t, rec, map[string]any{"shoppingItemSuggestions": []any{
			map[string]any{"name": "Milk", "category": "dairy"},
			map[string]any{"name": "Apples", "category": "produce"},
			map[string]any{"name": "Bread", "category": "bread"},
		}})
	})

	t.Run("is an empty list without items", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)

		rec := fixture.do(t, http.MethodGet, fixture.familyPath()+"/shopping-item-suggestions", "Alice", nil)

		checkStatus(t, rec, http.StatusOK)
		checkBody(t, rec, map[string]any{"shoppingItemSuggestions": []any{}})
	})
}

func shoppingListIDs(page listShoppingListsResponse) []uuid.UUID {
	return mapSlice(page.ShoppingLists, func(list shoppingListResponse) uuid.UUID { return list.ID })
}

func TestListShoppingLists(t *testing.T) {
	t.Parallel()

	t.Run("lists the family's open lists, newest first, with their items", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		olderID := fixture.server.seedShoppingList(t, fixture.family.ID, "Older")
		completedID := fixture.server.seedShoppingList(t, fixture.family.ID, "Completed")
		newerID := fixture.server.seedShoppingList(t, fixture.family.ID, "Newer")
		milkID := fixture.server.seedShoppingListItem(t, fixture.family.ID, newerID, "Milk")
		eggsID := fixture.server.seedShoppingListItem(t, fixture.family.ID, olderID, "Eggs")
		breadID := fixture.server.seedShoppingListItem(t, fixture.family.ID, newerID, "Bread")
		// Someone else's list, which must not be listed.
		joneses := fixture.server.seedFamily(t, "Joneses")
		fixture.server.seedShoppingList(t, joneses.ID, "Party")
		fixture.server.completeShoppingList(t, fixture.family.ID, completedID)

		rec := fixture.do(t, http.MethodGet, fixture.shoppingListsPath()+"?completed=false", "Bob", nil)

		checkStatus(t, rec, http.StatusOK)
		checkBody(t, rec, map[string]any{
			"shoppingLists": []any{
				map[string]any{"id": newerID.String(), "kind": "groceries", "name": "Newer", "createdAt": anyTimestamp, "completed": false, "completedAt": nil, "items": []any{
					map[string]any{"id": milkID.String(), "name": "Milk", "category": "dairy", "quantity": 2.0, "ticked": false},
					map[string]any{"id": breadID.String(), "name": "Bread", "category": "dairy", "quantity": 2.0, "ticked": false},
				}},
				map[string]any{"id": olderID.String(), "kind": "groceries", "name": "Older", "createdAt": anyTimestamp, "completed": false, "completedAt": nil, "items": []any{
					map[string]any{"id": eggsID.String(), "name": "Eggs", "category": "dairy", "quantity": 2.0, "ticked": false},
				}},
			},
			"nextPageToken": nil,
		})
	})

	t.Run("is an empty list without open lists", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)

		rec := fixture.do(t, http.MethodGet, fixture.shoppingListsPath()+"?completed=false", "Alice", nil)

		checkStatus(t, rec, http.StatusOK)
		checkBody(t, rec, map[string]any{"shoppingLists": []any{}, "nextPageToken": nil})
	})

	t.Run("open lists all come as one page", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		for range 21 {
			fixture.server.seedShoppingList(t, fixture.family.ID, "Open")
		}

		rec := fixture.do(t, http.MethodGet, fixture.shoppingListsPath()+"?completed=false", "Alice", nil)

		checkStatus(t, rec, http.StatusOK)
		page := decode[listShoppingListsResponse](t, rec)
		if len(page.ShoppingLists) != 21 || page.NextPageToken != nil {
			t.Errorf("got %d lists and token %v, want 21 and none", len(page.ShoppingLists), page.NextPageToken)
		}
	})

	t.Run("lists the family's completed lists, newest first, with their items", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		olderID := fixture.server.seedShoppingList(t, fixture.family.ID, "Older")
		fixture.server.seedShoppingList(t, fixture.family.ID, "Open")
		newerID := fixture.server.seedShoppingList(t, fixture.family.ID, "Newer")
		milkID := fixture.server.seedShoppingListItem(t, fixture.family.ID, newerID, "Milk")
		// Completed in the opposite order, which must not matter.
		fixture.server.completeShoppingList(t, fixture.family.ID, newerID)
		fixture.server.completeShoppingList(t, fixture.family.ID, olderID)
		joneses := fixture.server.seedFamily(t, "Joneses")
		otherFamilysListID := fixture.server.seedShoppingList(t, joneses.ID, "Party")
		fixture.server.completeShoppingList(t, joneses.ID, otherFamilysListID)

		rec := fixture.do(t, http.MethodGet, fixture.shoppingListsPath()+"?completed=true", "Bob", nil)

		checkStatus(t, rec, http.StatusOK)
		checkBody(t, rec, map[string]any{
			"shoppingLists": []any{
				map[string]any{"id": newerID.String(), "kind": "groceries", "name": "Newer", "createdAt": anyTimestamp, "completed": true, "completedAt": anyTimestamp, "items": []any{
					map[string]any{"id": milkID.String(), "name": "Milk", "category": "dairy", "quantity": 2.0, "ticked": false},
				}},
				map[string]any{"id": olderID.String(), "kind": "groceries", "name": "Older", "createdAt": anyTimestamp, "completed": true, "completedAt": anyTimestamp, "items": []any{}},
			},
			"nextPageToken": nil,
		})
	})

	t.Run("lists open and completed lists together without a filter", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		oldestID := fixture.server.seedShoppingList(t, fixture.family.ID, "Oldest")
		completedID := fixture.server.seedShoppingList(t, fixture.family.ID, "Completed")
		newestID := fixture.server.seedShoppingList(t, fixture.family.ID, "Newest")
		fixture.server.completeShoppingList(t, fixture.family.ID, completedID)
		joneses := fixture.server.seedFamily(t, "Joneses")
		fixture.server.seedShoppingList(t, joneses.ID, "Party")

		rec := fixture.do(t, http.MethodGet, fixture.shoppingListsPath(), "Bob", nil)

		checkStatus(t, rec, http.StatusOK)
		page := decode[listShoppingListsResponse](t, rec)
		checkDiff(t, "list ids", []uuid.UUID{newestID, completedID, oldestID}, shoppingListIDs(page))
	})

	t.Run("completed lists are paged", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		var newestFirst []uuid.UUID
		for range 21 {
			listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Completed")
			fixture.server.completeShoppingList(t, fixture.family.ID, listID)
			newestFirst = slices.Insert(newestFirst, 0, listID)
			// An open list between each, which must not be on either page.
			fixture.server.seedShoppingList(t, fixture.family.ID, "Open")
		}

		rec := fixture.do(t, http.MethodGet, fixture.shoppingListsPath()+"?completed=true", "Alice", nil)

		checkStatus(t, rec, http.StatusOK)
		firstPage := decode[listShoppingListsResponse](t, rec)
		checkDiff(t, "first page", newestFirst[:20], shoppingListIDs(firstPage))
		if firstPage.NextPageToken == nil {
			t.Fatal("first page has no next page token")
		}

		rec = fixture.do(t, http.MethodGet, fixture.shoppingListsPath()+"?completed=true&pageToken="+*firstPage.NextPageToken, "Alice", nil)

		checkStatus(t, rec, http.StatusOK)
		lastPage := decode[listShoppingListsResponse](t, rec)
		checkDiff(t, "last page", newestFirst[20:], shoppingListIDs(lastPage))
		if lastPage.NextPageToken != nil {
			t.Errorf("last page has next page token %q, want none", *lastPage.NextPageToken)
		}
	})

	t.Run("a full page is the last one when nothing follows", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		for range 20 {
			listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Completed")
			fixture.server.completeShoppingList(t, fixture.family.ID, listID)
		}

		rec := fixture.do(t, http.MethodGet, fixture.shoppingListsPath()+"?completed=true", "Alice", nil)

		checkStatus(t, rec, http.StatusOK)
		page := decode[listShoppingListsResponse](t, rec)
		if len(page.ShoppingLists) != 20 || page.NextPageToken != nil {
			t.Errorf("got %d lists and token %v, want 20 and none", len(page.ShoppingLists), page.NextPageToken)
		}
	})

	t.Run("rejects invalid queries", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		validToken, err := encodeListPageToken(&shopping.ListCursor{CreatedAt: time.Now(), ID: uuid.New()})
		if err != nil {
			t.Fatalf("encode page token: %v", err)
		}

		tests := []struct {
			name  string
			query string
		}{
			{"unknown completed value", "?completed=yes"},
			{"empty completed value", "?completed="},
			{"page token that isn't base64", "?completed=true&pageToken=!"},
			{"page token that isn't a cursor", "?completed=true&pageToken=bm9wZQ"},
			{"page token for open lists", "?completed=false&pageToken=" + *validToken},
		}
		for _, tt := range tests {
			t.Run(tt.name, func(t *testing.T) {
				rec := fixture.do(t, http.MethodGet, fixture.shoppingListsPath()+tt.query, "Alice", nil)

				checkStatus(t, rec, http.StatusBadRequest)
				checkErrorCode(t, rec, "invalid_query")
			})
		}
	})
}
