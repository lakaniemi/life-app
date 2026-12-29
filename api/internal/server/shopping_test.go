package server

import (
	"net/http"
	"testing"

	"github.com/google/uuid"

	"github.com/lakaniemi/life-app/api/internal/family"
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
			"id": unnamedID.String(), "kind": "groceries", "name": nil, "createdAt": anyTimestamp, "items": []any{},
		}})

		rec = fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Bob",
			map[string]any{"id": namedID, "kind": "plain", "name": " Hardware store "})

		checkStatus(t, rec, http.StatusCreated)
		checkBody(t, rec, map[string]any{"shoppingList": map[string]any{
			"id": namedID.String(), "kind": "plain", "name": "Hardware store", "createdAt": anyTimestamp, "items": []any{},
		}})
		if lists := fixture.openShoppingLists(t); len(lists) != 2 {
			t.Errorf("open lists = %+v, want both", lists)
		}
	})

	t.Run("repeating an id returns the existing list unchanged", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		listID := uuid.New()

		first := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Alice",
			map[string]any{"id": listID, "kind": "groceries", "name": "Original"})
		second := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Alice",
			map[string]any{"id": listID, "kind": "plain", "name": "Changed"})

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
				map[string]any{"id": listID.String(), "kind": "groceries", "name": "Party", "createdAt": anyTimestamp, "items": []any{}},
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

func TestCreateShoppingListItem(t *testing.T) {
	t.Parallel()

	t.Run("any member adds items to a list", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		otherListID := fixture.server.seedShoppingList(t, fixture.family.ID, "Other")
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
		milkID, breadID := uuid.New(), uuid.New()

		rec := fixture.do(t, http.MethodPost, fixture.shoppingListItemsPath(listID), "Bob",
			map[string]any{"id": milkID, "name": " Milk ", "quantity": 2})

		checkStatus(t, rec, http.StatusCreated)
		checkBody(t, rec, map[string]any{"shoppingListItem": map[string]any{
			"id": milkID.String(), "name": "Milk", "category": "other", "quantity": 2.0, "ticked": false,
		}})

		bread := fixture.addShoppingListItem(t, listID, map[string]any{"id": breadID, "name": "Bread"})

		checkDiff(t, "item without a quantity", shoppingListItemResponse{ID: breadID, Name: "Bread", Category: "other", Quantity: 1}, bread)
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

	t.Run("adding a ticked item unticks it and sets its quantity", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
		itemID := fixture.server.seedShoppingListItem(t, fixture.family.ID, listID, "Milk")
		_, err := fixture.server.pool.Exec(t.Context(), "UPDATE shopping_list_items SET ticked = true WHERE id = $1", itemID)
		if err != nil {
			t.Fatalf("tick item: %v", err)
		}

		item := fixture.addShoppingListItem(t, listID, map[string]any{"id": uuid.New(), "name": "milk", "quantity": 3})

		checkDiff(t, "item", shoppingListItemResponse{ID: itemID, Name: "Milk", Category: "dairy", Quantity: 3}, item)
		checkDiff(t, "list", []shoppingListItemResponse{item}, fixture.openShoppingLists(t)[0].Items)
	})

	t.Run("an item joins the catalogue, which names it on the next list", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		firstID := fixture.server.seedShoppingList(t, fixture.family.ID, "First")
		secondID := fixture.server.seedShoppingList(t, fixture.family.ID, "Second")

		fixture.addShoppingListItem(t, firstID, map[string]any{"id": uuid.New(), "name": "Milk"})
		item := fixture.addShoppingListItem(t, secondID, map[string]any{"id": uuid.New(), "name": "MILK"})

		if item.Name != "Milk" {
			t.Errorf("name = %q, want the catalogue's %q", item.Name, "Milk")
		}
	})

	t.Run("takes the category from the family's own catalogue", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		joneses := fixture.server.seedFamily(t, "Joneses")
		fixture.server.seedCatalogueItem(t, fixture.family.ID, "Milk", "dairy")
		fixture.server.seedCatalogueItem(t, joneses.ID, "BREAD", "bread")
		listID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")

		milk := fixture.addShoppingListItem(t, listID, map[string]any{"id": uuid.New(), "name": "milk"})
		bread := fixture.addShoppingListItem(t, listID, map[string]any{"id": uuid.New(), "name": "Bread"})

		checkDiff(t, "known item", shoppingListItemResponse{ID: milk.ID, Name: "Milk", Category: "dairy", Quantity: 1}, milk)
		checkDiff(t, "item only another family knows", shoppingListItemResponse{ID: bread.ID, Name: "Bread", Category: "other", Quantity: 1}, bread)
	})

	t.Run("a plain list doesn't use the catalogue", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		fixture.server.seedCatalogueItem(t, fixture.family.ID, "Milk", "dairy")
		groceriesID := fixture.server.seedShoppingList(t, fixture.family.ID, "Groceries")
		plainID := uuid.New()
		rec := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Alice", map[string]any{"id": plainID, "kind": "plain"})
		checkStatus(t, rec, http.StatusCreated)

		milk := fixture.addShoppingListItem(t, plainID, map[string]any{"id": uuid.New(), "name": "milk"})
		fixture.addShoppingListItem(t, plainID, map[string]any{"id": uuid.New(), "name": "NAILS"})
		nails := fixture.addShoppingListItem(t, groceriesID, map[string]any{"id": uuid.New(), "name": "Nails"})

		checkDiff(t, "item on the plain list", shoppingListItemResponse{ID: milk.ID, Name: "milk", Category: "other", Quantity: 1}, milk)
		if nails.Name != "Nails" {
			t.Errorf("name on the grocery list = %q, want %q: the plain list's item joined the catalogue", nails.Name, "Nails")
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

	t.Run("only the family's open lists are found", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		joneses := fixture.server.seedFamily(t, "Joneses")
		otherFamilysID := fixture.server.seedShoppingList(t, joneses.ID, "Party")
		completedID := fixture.server.seedShoppingList(t, fixture.family.ID, "Completed")
		_, err := fixture.server.pool.Exec(t.Context(), "UPDATE shopping_lists SET completed_at = now() WHERE id = $1", completedID)
		if err != nil {
			t.Fatalf("complete list: %v", err)
		}

		tests := []struct {
			name   string
			listID string
		}{
			{"unknown", uuid.NewString()},
			{"malformed", "not-a-uuid"},
			{"another family's", otherFamilysID.String()},
			{"completed", completedID.String()},
		}
		for _, tt := range tests {
			t.Run(tt.name, func(t *testing.T) {
				rec := fixture.do(t, http.MethodPost, fixture.shoppingListsPath()+"/"+tt.listID+"/items", "Alice",
					map[string]any{"id": uuid.New(), "name": "Milk"})

				checkStatus(t, rec, http.StatusNotFound)
				checkErrorCode(t, rec, "not_found")
			})
		}

		// Neither list can be read as Alice, so this asks the database.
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
		_, err := fixture.server.pool.Exec(t.Context(), "UPDATE shopping_lists SET completed_at = now() WHERE id = $1", completedID)
		if err != nil {
			t.Fatalf("complete list: %v", err)
		}

		rec := fixture.do(t, http.MethodGet, fixture.shoppingListsPath()+"?completed=false", "Bob", nil)

		checkStatus(t, rec, http.StatusOK)
		checkBody(t, rec, map[string]any{
			"shoppingLists": []any{
				map[string]any{"id": newerID.String(), "kind": "groceries", "name": "Newer", "createdAt": anyTimestamp, "items": []any{
					map[string]any{"id": milkID.String(), "name": "Milk", "category": "dairy", "quantity": 2.0, "ticked": false},
					map[string]any{"id": breadID.String(), "name": "Bread", "category": "dairy", "quantity": 2.0, "ticked": false},
				}},
				map[string]any{"id": olderID.String(), "kind": "groceries", "name": "Older", "createdAt": anyTimestamp, "items": []any{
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

	t.Run("rejects anything but completed=false", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)

		tests := []struct {
			name  string
			query string
		}{
			{"no filter", ""},
			{"completed lists", "?completed=true"},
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
