package server

import (
	"net/http"
	"testing"

	"github.com/google/uuid"

	"github.com/lakaniemi/life-app/api/internal/db"
	"github.com/lakaniemi/life-app/api/internal/family"
	"github.com/lakaniemi/life-app/api/internal/shopping"
)

func (s testServer) seedShoppingList(t *testing.T, familyID uuid.UUID, name string) uuid.UUID {
	t.Helper()
	listID := uuid.New()
	_, err := s.queries.CreateShoppingList(t.Context(), db.CreateShoppingListParams{
		ID: listID, FamilyID: familyID, Kind: shopping.KindGroceries, Name: &name,
	})
	if err != nil {
		t.Fatalf("create shopping list: %v", err)
	}
	return listID
}

func (fixture familyFixture) shoppingListsPath() string {
	return fixture.familyPath() + "/shopping-lists"
}

// openShoppingLists returns the family's open lists, read through the API as
// Alice.
func (fixture familyFixture) openShoppingLists(t *testing.T) []shoppingListResponse {
	t.Helper()
	rec := fixture.do(t, http.MethodGet, fixture.shoppingListsPath()+"?completed=false", "Alice", nil)
	checkStatus(t, rec, http.StatusOK)
	return decode[listShoppingListsResponse](t, rec).ShoppingLists
}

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
			"id": unnamedID.String(), "kind": "groceries", "name": nil, "createdAt": anyTimestamp,
		}})

		rec = fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Bob",
			map[string]any{"id": namedID, "kind": "plain", "name": " Hardware store "})

		checkStatus(t, rec, http.StatusCreated)
		checkBody(t, rec, map[string]any{"shoppingList": map[string]any{
			"id": namedID.String(), "kind": "plain", "name": "Hardware store", "createdAt": anyTimestamp,
		}})
		if lists := fixture.openShoppingLists(t); len(lists) != 2 {
			t.Errorf("open lists = %+v, want both", lists)
		}
	})

	t.Run("creates the list once when repeated with the same id", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		body := map[string]any{"id": uuid.New(), "kind": "groceries"}

		first := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Alice", body)
		second := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Alice", body)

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
				map[string]any{"id": listID.String(), "kind": "groceries", "name": "Party", "createdAt": anyTimestamp},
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
			rec := fixture.do(t, http.MethodPost, fixture.shoppingListsPath(), "Alice", tt.body)

			checkStatus(t, rec, http.StatusBadRequest)
			checkErrorCode(t, rec, "invalid_body")
			checkDiff(t, tt.name+" fields", []fieldError{tt.want}, decode[errorResponse](t, rec).Error.Fields)
		}
	})
}

func TestListShoppingLists(t *testing.T) {
	t.Parallel()

	t.Run("lists the family's open lists, newest first", func(t *testing.T) {
		t.Parallel()
		fixture := newFamilyFixture(t, family.RoleMember)
		olderID := fixture.server.seedShoppingList(t, fixture.family.ID, "Older")
		completedID := fixture.server.seedShoppingList(t, fixture.family.ID, "Completed")
		newerID := fixture.server.seedShoppingList(t, fixture.family.ID, "Newer")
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
				map[string]any{"id": newerID.String(), "kind": "groceries", "name": "Newer", "createdAt": anyTimestamp},
				map[string]any{"id": olderID.String(), "kind": "groceries", "name": "Older", "createdAt": anyTimestamp},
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

		for _, query := range []string{"", "?completed=true"} {
			rec := fixture.do(t, http.MethodGet, fixture.shoppingListsPath()+query, "Alice", nil)

			checkStatus(t, rec, http.StatusBadRequest)
			checkErrorCode(t, rec, "invalid_query")
		}
	})
}
