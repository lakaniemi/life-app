package server

import (
	"net/http"
	"time"

	"github.com/google/uuid"

	"github.com/lakaniemi/life-app/api/internal/db"
	"github.com/lakaniemi/life-app/api/internal/shopping"
)

type shoppingListItemResponse struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	Category string    `json:"category"`
	Quantity int32     `json:"quantity"`
	Ticked   bool      `json:"ticked"`
}

func newShoppingListItemResponse(item db.ShoppingListItem) shoppingListItemResponse {
	return shoppingListItemResponse{
		ID:       item.ID,
		Name:     item.Name,
		Category: item.Category,
		Quantity: item.Quantity,
		Ticked:   item.Ticked,
	}
}

type shoppingListResponse struct {
	ID          uuid.UUID                  `json:"id"`
	Kind        string                     `json:"kind"`
	Name        *string                    `json:"name"`
	CreatedAt   time.Time                  `json:"createdAt"`
	Completed   bool                       `json:"completed"`
	CompletedAt *time.Time                 `json:"completedAt"`
	Items       []shoppingListItemResponse `json:"items"`
}

func newShoppingListResponse(list shopping.ListWithItems) shoppingListResponse {
	return shoppingListResponse{
		ID:          list.ID,
		Kind:        list.Kind,
		Name:        list.Name,
		CreatedAt:   list.CreatedAt,
		Completed:   list.CompletedAt != nil,
		CompletedAt: list.CompletedAt,
		Items:       mapSlice(list.Items, newShoppingListItemResponse),
	}
}

// shoppingListEnvelope is the body of responses that return a single list.
type shoppingListEnvelope struct {
	ShoppingList shoppingListResponse `json:"shoppingList"`
}

type createShoppingListRequest struct {
	// ID lets the app retry safely: repeating a request creates the list once.
	ID    uuid.UUID                       `json:"id" validate:"required"`
	Kind  string                          `json:"kind" validate:"required,oneof=groceries plain"`
	Name  *string                         `json:"name" mod:"trim" validate:"omitempty,min=1,max=100"`
	Items []createShoppingListItemRequest `json:"items" mod:"dive" validate:"dive"`
}

func handleCreateShoppingList(shoppingService *shopping.Service) apiHandler {
	return func(w http.ResponseWriter, r *http.Request) error {
		ctx := r.Context()
		actor := familyMembershipFrom(ctx)
		var req createShoppingListRequest
		if err := decodeAndValidateRequest(w, r, &req); err != nil {
			return err
		}

		list, err := shoppingService.CreateList(ctx, actor, shopping.NewList{
			ID:    req.ID,
			Kind:  req.Kind,
			Name:  req.Name,
			Items: mapSlice(req.Items, createShoppingListItemRequest.toNewItem),
		})
		if err != nil {
			return err
		}
		return writeJSON(w, http.StatusCreated, shoppingListEnvelope{ShoppingList: newShoppingListResponse(list)})
	}
}

type patchShoppingListRequest struct {
	Name      *string `json:"name" mod:"trim" validate:"omitempty,min=1,max=100"`
	Completed *bool   `json:"completed"`
}

func handlePatchShoppingList(shoppingService *shopping.Service) apiHandler {
	return func(w http.ResponseWriter, r *http.Request) error {
		ctx := r.Context()
		actor := familyMembershipFrom(ctx)
		listID, err := shoppingListIDFromPath(r)
		if err != nil {
			return err
		}
		var req patchShoppingListRequest
		if err := decodeAndValidateRequest(w, r, &req); err != nil {
			return err
		}

		list, err := shoppingService.ChangeList(ctx, actor, listID, shopping.ListChanges{Name: req.Name, Completed: req.Completed})
		if err != nil {
			return err
		}
		return writeJSON(w, http.StatusOK, shoppingListEnvelope{ShoppingList: newShoppingListResponse(list)})
	}
}

func handleDeleteShoppingList(shoppingService *shopping.Service) apiHandler {
	return func(w http.ResponseWriter, r *http.Request) error {
		ctx := r.Context()
		actor := familyMembershipFrom(ctx)
		listID, err := shoppingListIDFromPath(r)
		if err != nil {
			return err
		}

		if err := shoppingService.DeleteList(ctx, actor, listID); err != nil {
			return err
		}
		w.WriteHeader(http.StatusNoContent)
		return nil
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
		// TODO: remove once the completed query param is actually handled.
		// Until then, other values are rejected rather than ignored, so that
		// supporting them doesn't change what installed apps get.
		if r.URL.Query().Get("completed") != "false" {
			return newAPIError(http.StatusBadRequest, "invalid_query", "only completed=false is supported")
		}

		lists, err := shoppingService.ListOpen(ctx, actor)
		if err != nil {
			return err
		}
		return writeJSON(w, http.StatusOK, listShoppingListsResponse{
			ShoppingLists: mapSlice(lists, newShoppingListResponse),
			// TODO: return a real token when paging is actually added.
			NextPageToken: nil,
		})
	}
}

// A malformed ID can't name a list, so it's reported as not found.
func shoppingListIDFromPath(r *http.Request) (uuid.UUID, error) {
	listID, err := uuid.Parse(r.PathValue("listID"))
	if err != nil {
		return uuid.UUID{}, shopping.ErrListNotFound
	}
	return listID, nil
}

type shoppingListItemEnvelope struct {
	ShoppingListItem shoppingListItemResponse `json:"shoppingListItem"`
}

type createShoppingListItemRequest struct {
	// ID lets the app show the item before the response arrives, and retry.
	ID       uuid.UUID `json:"id" validate:"required"`
	Name     string    `json:"name" mod:"trim" validate:"required,max=100"`
	Category *string   `json:"category" validate:"omitempty,shopping_category"`
	Quantity *int32    `json:"quantity" validate:"omitempty,min=1"`
}

func (req createShoppingListItemRequest) toNewItem() shopping.NewItem {
	newItem := shopping.NewItem{ID: req.ID, Name: req.Name, Category: shopping.CategoryOther, Quantity: 1}
	if req.Category != nil {
		newItem.Category = *req.Category
	}
	if req.Quantity != nil {
		newItem.Quantity = *req.Quantity
	}
	return newItem
}

func handleCreateShoppingListItem(shoppingService *shopping.Service) apiHandler {
	return func(w http.ResponseWriter, r *http.Request) error {
		ctx := r.Context()
		actor := familyMembershipFrom(ctx)
		listID, err := shoppingListIDFromPath(r)
		if err != nil {
			return err
		}
		var req createShoppingListItemRequest
		if err := decodeAndValidateRequest(w, r, &req); err != nil {
			return err
		}

		item, err := shoppingService.AddItem(ctx, actor, listID, req.toNewItem())
		if err != nil {
			return err
		}
		return writeJSON(w, http.StatusCreated, shoppingListItemEnvelope{ShoppingListItem: newShoppingListItemResponse(item)})
	}
}

func shoppingListItemIDFromPath(r *http.Request) (uuid.UUID, error) {
	itemID, err := uuid.Parse(r.PathValue("itemID"))
	if err != nil {
		return uuid.UUID{}, shopping.ErrItemNotFound
	}
	return itemID, nil
}

type patchShoppingListItemRequest struct {
	Name     *string `json:"name" mod:"trim" validate:"omitempty,min=1,max=100"`
	Category *string `json:"category" validate:"omitempty,shopping_category"`
	Quantity *int32  `json:"quantity" validate:"omitempty,min=1"`
	Ticked   *bool   `json:"ticked"`
}

func handlePatchShoppingListItem(shoppingService *shopping.Service) apiHandler {
	return func(w http.ResponseWriter, r *http.Request) error {
		ctx := r.Context()
		actor := familyMembershipFrom(ctx)
		listID, err := shoppingListIDFromPath(r)
		if err != nil {
			return err
		}
		itemID, err := shoppingListItemIDFromPath(r)
		if err != nil {
			return err
		}
		var req patchShoppingListItemRequest
		if err := decodeAndValidateRequest(w, r, &req); err != nil {
			return err
		}

		item, err := shoppingService.ChangeItem(ctx, actor, listID, itemID, shopping.ItemChanges{
			Name:     req.Name,
			Category: req.Category,
			Quantity: req.Quantity,
			Ticked:   req.Ticked,
		})
		if err != nil {
			return err
		}
		return writeJSON(w, http.StatusOK, shoppingListItemEnvelope{ShoppingListItem: newShoppingListItemResponse(item)})
	}
}

func handleDeleteShoppingListItem(shoppingService *shopping.Service) apiHandler {
	return func(w http.ResponseWriter, r *http.Request) error {
		ctx := r.Context()
		actor := familyMembershipFrom(ctx)
		listID, err := shoppingListIDFromPath(r)
		if err != nil {
			return err
		}
		itemID, err := shoppingListItemIDFromPath(r)
		if err != nil {
			return err
		}

		if err := shoppingService.RemoveItem(ctx, actor, listID, itemID); err != nil {
			return err
		}
		w.WriteHeader(http.StatusNoContent)
		return nil
	}
}

type shoppingItemSuggestionResponse struct {
	Name     string `json:"name"`
	Category string `json:"category"`
}

func newShoppingItemSuggestionResponse(suggestion db.ListShoppingItemSuggestionsRow) shoppingItemSuggestionResponse {
	return shoppingItemSuggestionResponse{Name: suggestion.Name, Category: suggestion.Category}
}

type listShoppingItemSuggestionsResponse struct {
	ShoppingItemSuggestions []shoppingItemSuggestionResponse `json:"shoppingItemSuggestions"`
}

func handleListShoppingItemSuggestions(shoppingService *shopping.Service) apiHandler {
	return func(w http.ResponseWriter, r *http.Request) error {
		ctx := r.Context()
		actor := familyMembershipFrom(ctx)

		suggestions, err := shoppingService.ListSuggestions(ctx, actor)
		if err != nil {
			return err
		}
		return writeJSON(w, http.StatusOK, listShoppingItemSuggestionsResponse{
			ShoppingItemSuggestions: mapSlice(suggestions, newShoppingItemSuggestionResponse),
		})
	}
}
