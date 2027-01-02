package server

import (
	"log/slog"
	"net/http"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/lakaniemi/life-app/api/internal/auth"
	"github.com/lakaniemi/life-app/api/internal/db"
	"github.com/lakaniemi/life-app/api/internal/family"
	"github.com/lakaniemi/life-app/api/internal/shopping"
	"github.com/lakaniemi/life-app/api/internal/user"
)

func addRoutes(mux *http.ServeMux, logger *slog.Logger, pool *pgxpool.Pool, verifier auth.TokenVerifier, version string) {
	queries := db.New(pool)
	authService := auth.NewService(logger, queries, verifier)
	familyService := family.NewService(logger, pool)
	shoppingService := shopping.NewService(pool)
	userService := user.NewService(queries)

	requireAuth := newRequireAuth(logger, authService)
	requireFamilyMembership := newRequireFamilyMembership(logger, familyService)

	mux.Handle("GET /health", handleHealth(logger, pool, version))

	mux.Handle("POST /auth/nonce", handleCreateNonce(authService))
	mux.Handle("POST /auth/google", handleGoogleLogin(logger, authService))
	mux.Handle("POST /auth/logout",
		withMiddlewares(requireAuth)(handleLogout(authService)))

	mux.Handle("GET /me",
		withMiddlewares(requireAuth)(handleGetMe(userService)))
	mux.Handle("PATCH /me",
		withMiddlewares(requireAuth)(handlePatchMe(userService)))

	mux.Handle("POST /families",
		withMiddlewares(requireAuth)(handleCreateFamily(familyService)))
	mux.Handle("GET /families",
		withMiddlewares(requireAuth)(handleListFamilies(familyService)))
	mux.Handle("GET /families/{familyID}",
		withMiddlewares(requireAuth, requireFamilyMembership)(handleGetFamily(familyService)))
	mux.Handle("PATCH /families/{familyID}",
		withMiddlewares(requireAuth, requireFamilyMembership)(handlePatchFamily(familyService)))
	mux.Handle("DELETE /families/{familyID}",
		withMiddlewares(requireAuth, requireFamilyMembership)(handleDeleteFamily(familyService)))
	mux.Handle("GET /families/{familyID}/members",
		withMiddlewares(requireAuth, requireFamilyMembership)(handleListFamilyMembers(familyService)))
	mux.Handle("PATCH /families/{familyID}/members/{userID}",
		withMiddlewares(requireAuth, requireFamilyMembership)(handlePatchFamilyMember(familyService)))
	mux.Handle("DELETE /families/{familyID}/members/{userID}",
		withMiddlewares(requireAuth, requireFamilyMembership)(handleDeleteFamilyMember(familyService)))
	mux.Handle("POST /families/{familyID}/invites",
		withMiddlewares(requireAuth, requireFamilyMembership)(handleCreateInvite(familyService)))

	mux.Handle("POST /families/{familyID}/shopping-lists",
		withMiddlewares(requireAuth, requireFamilyMembership)(handleCreateShoppingList(shoppingService)))
	mux.Handle("GET /families/{familyID}/shopping-lists",
		withMiddlewares(requireAuth, requireFamilyMembership)(handleListShoppingLists(shoppingService)))
	mux.Handle("PATCH /families/{familyID}/shopping-lists/{listID}",
		withMiddlewares(requireAuth, requireFamilyMembership)(handlePatchShoppingList(shoppingService)))
	mux.Handle("DELETE /families/{familyID}/shopping-lists/{listID}",
		withMiddlewares(requireAuth, requireFamilyMembership)(handleDeleteShoppingList(shoppingService)))
	mux.Handle("POST /families/{familyID}/shopping-lists/{listID}/items",
		withMiddlewares(requireAuth, requireFamilyMembership)(handleCreateShoppingListItem(shoppingService)))
	mux.Handle("PATCH /families/{familyID}/shopping-lists/{listID}/items/{itemID}",
		withMiddlewares(requireAuth, requireFamilyMembership)(handlePatchShoppingListItem(shoppingService)))
	mux.Handle("DELETE /families/{familyID}/shopping-lists/{listID}/items/{itemID}",
		withMiddlewares(requireAuth, requireFamilyMembership)(handleDeleteShoppingListItem(shoppingService)))
	mux.Handle("GET /families/{familyID}/shopping-item-suggestions",
		withMiddlewares(requireAuth, requireFamilyMembership)(handleListShoppingItemSuggestions(shoppingService)))

	// Invitees aren't members yet, so these aren't under /families/{familyID}.
	mux.Handle("GET /invites/{token}",
		withMiddlewares(requireAuth)(handlePreviewInvite(familyService)))
	mux.Handle("POST /invites/{token}/accept",
		withMiddlewares(requireAuth)(handleAcceptInvite(familyService)))
}
