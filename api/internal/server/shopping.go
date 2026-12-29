package server

import (
	"net/http"
	"time"

	"github.com/google/uuid"

	"github.com/lakaniemi/life-app/api/internal/db"
	"github.com/lakaniemi/life-app/api/internal/shopping"
)

type shoppingListResponse struct {
	ID        uuid.UUID `json:"id"`
	Kind      string    `json:"kind"`
	Name      *string   `json:"name"`
	CreatedAt time.Time `json:"createdAt"`
}

func newShoppingListResponse(list db.ShoppingList) shoppingListResponse {
	return shoppingListResponse{ID: list.ID, Kind: list.Kind, Name: list.Name, CreatedAt: list.CreatedAt}
}

// shoppingListEnvelope is the body of responses that return a single list.
type shoppingListEnvelope struct {
	ShoppingList shoppingListResponse `json:"shoppingList"`
}

type createShoppingListRequest struct {
	// ID lets the app retry safely: repeating a request creates the list once.
	ID   uuid.UUID `json:"id" validate:"required"`
	Kind string    `json:"kind" validate:"required,oneof=groceries plain"`
	Name *string   `json:"name" mod:"trim" validate:"omitempty,min=1,max=100"`
}

func handleCreateShoppingList(shoppingService *shopping.Service) apiHandler {
	return func(w http.ResponseWriter, r *http.Request) error {
		ctx := r.Context()
		actor := familyMembershipFrom(ctx)
		var req createShoppingListRequest
		if err := decodeAndValidateRequest(w, r, &req); err != nil {
			return err
		}

		list, err := shoppingService.CreateList(ctx, actor, req.ID, req.Kind, req.Name)
		if err != nil {
			return err
		}
		return writeJSON(w, http.StatusCreated, shoppingListEnvelope{ShoppingList: newShoppingListResponse(list)})
	}
}

type listShoppingListsResponse struct {
	ShoppingLists []shoppingListResponse `json:"shoppingLists"`
	// NextPageToken is null on the last page.
	NextPageToken *string `json:"nextPageToken"`
}

func handleListShoppingLists(shoppingService *shopping.Service) apiHandler {
	return func(w http.ResponseWriter, r *http.Request) error {
		ctx := r.Context()
		actor := familyMembershipFrom(ctx)
		// Rejected rather than ignored, so that completed lists and an
		// unfiltered request can be supported later without changing what
		// installed apps get.
		if r.URL.Query().Get("completed") != "false" {
			return newAPIError(http.StatusBadRequest, "invalid_query", "only completed=false is supported")
		}

		lists, err := shoppingService.ListOpen(ctx, actor)
		if err != nil {
			return err
		}
		return writeJSON(w, http.StatusOK, listShoppingListsResponse{
			ShoppingLists: mapSlice(lists, newShoppingListResponse),
			// TODO: return a real token when Past lists adds paging.
			NextPageToken: nil,
		})
	}
}
