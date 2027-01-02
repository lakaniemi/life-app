package server

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/google/go-cmp/cmp"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/lakaniemi/life-app/api/internal/auth"
	"github.com/lakaniemi/life-app/api/internal/auth/google"
	"github.com/lakaniemi/life-app/api/internal/db"
	"github.com/lakaniemi/life-app/api/internal/dbtest"
	"github.com/lakaniemi/life-app/api/internal/family"
	"github.com/lakaniemi/life-app/api/internal/shopping"
)

// fakeVerifier accepts exactly the ID tokens in its map, standing in for
// Google. Real verification is tested in internal/auth/google.
type fakeVerifier map[string]google.Identity

func (f fakeVerifier) Verify(_ context.Context, rawIDToken string) (google.Identity, error) {
	identity, ok := f[rawIDToken]
	if !ok {
		return google.Identity{}, errors.New("fake verifier: unknown token")
	}
	return identity, nil
}

const testVersion = "test-version"

type testServer struct {
	handler      http.Handler
	queries      *db.Queries
	pool         *pgxpool.Pool
	googleTokens fakeVerifier
}

// newTestServer returns the full API handler on a fresh database, plus
// queries for seeding and the pool for the rare direct database check.
func newTestServer(t *testing.T) testServer {
	t.Helper()
	pool := dbtest.New(t)
	googleTokens := fakeVerifier{}
	return testServer{
		handler:      New(slog.New(slog.DiscardHandler), pool, googleTokens, testVersion),
		queries:      db.New(pool),
		pool:         pool,
		googleTokens: googleTokens,
	}
}

// do sends a request through the handler. body, if non-nil, is encoded as
// JSON; token, if non-empty, is sent as a Bearer token.
func (s testServer) do(t *testing.T, method, path, token string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var reqBody io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal request body: %v", err)
		}
		reqBody = bytes.NewReader(b)
	}
	req := httptest.NewRequestWithContext(t.Context(), method, path, reqBody)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	s.handler.ServeHTTP(rec, req)
	return rec
}

// seedUser creates a user and a session for them, returning both and the
// session's token.
func (s testServer) seedUser(t *testing.T, name string) (db.User, db.Session, string) {
	t.Helper()
	user, err := s.queries.CreateUser(t.Context(), db.CreateUserParams{GoogleSub: "sub-" + name, Name: name})
	if err != nil {
		t.Fatalf("create user: %v", err)
	}
	session, token := s.seedSession(t, user, time.Now().Add(auth.SessionTTL))
	return user, session, token
}

func (s testServer) seedSession(t *testing.T, user db.User, expiresAt time.Time) (db.Session, string) {
	t.Helper()
	token := rand.Text()
	session, err := s.queries.CreateSession(t.Context(), db.CreateSessionParams{
		UserID:    user.ID,
		TokenHash: auth.HashToken(token),
		ExpiresAt: expiresAt,
	})
	if err != nil {
		t.Fatalf("create session: %v", err)
	}
	return session, token
}

func (s testServer) seedFamily(t *testing.T, name string) db.Family {
	t.Helper()
	familyID := uuid.New()
	if _, err := s.queries.CreateFamily(t.Context(), db.CreateFamilyParams{ID: familyID, Name: name}); err != nil {
		t.Fatalf("create family: %v", err)
	}
	created, err := s.queries.GetFamily(t.Context(), familyID)
	if err != nil {
		t.Fatalf("get family: %v", err)
	}
	return created
}

func (s testServer) seedMember(t *testing.T, familyID uuid.UUID, user db.User, role string) {
	t.Helper()
	err := s.queries.AddFamilyMember(t.Context(), db.AddFamilyMemberParams{FamilyID: familyID, UserID: user.ID, Role: role})
	if err != nil {
		t.Fatalf("add family member: %v", err)
	}
}

// seedInvite creates an invite to the family and returns its token. It hashes
// the token the way internal/family does, so a mismatch fails the invite tests.
func (s testServer) seedInvite(t *testing.T, familyID uuid.UUID, expiresAt time.Time) string {
	t.Helper()
	token := rand.Text()
	hash := sha256.Sum256([]byte(token))
	_, err := s.queries.CreateInvite(t.Context(), db.CreateInviteParams{TokenHash: hash[:], FamilyID: familyID, ExpiresAt: expiresAt})
	if err != nil {
		t.Fatalf("create invite: %v", err)
	}
	return token
}

// seedShoppingList creates an open grocery list and returns its ID.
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

// seedShoppingListItem puts an unticked item on the list, with quantity 2 and
// the category dairy, and returns its ID.
func (s testServer) seedShoppingListItem(t *testing.T, familyID, listID uuid.UUID, name string) uuid.UUID {
	t.Helper()
	itemID := uuid.New()
	_, err := s.queries.CreateShoppingListItem(t.Context(), db.CreateShoppingListItemParams{
		ID: itemID, FamilyID: familyID, ListID: listID, Name: name, Category: "dairy", Quantity: 2,
	})
	if err != nil {
		t.Fatalf("create shopping list item: %v", err)
	}
	return itemID
}

func (s testServer) completeShoppingList(t *testing.T, familyID, listID uuid.UUID) {
	t.Helper()
	_, err := s.queries.UpdateShoppingList(t.Context(), db.UpdateShoppingListParams{FamilyID: familyID, ID: listID, Completed: new(true)})
	if err != nil {
		t.Fatalf("complete shopping list: %v", err)
	}
}

type seededUser struct {
	db.User
	token string
}

// familyFixture is a family with Alice as admin and Bob in bobRole, plus
// Mallory, who belongs to no family.
type familyFixture struct {
	server testServer
	family db.Family
	users  map[string]seededUser
}

// newFamilyFixture seeds a familyFixture on a fresh database. An empty bobRole
// leaves Bob out of the family, so Alice is its only member.
func newFamilyFixture(t *testing.T, bobRole string) familyFixture {
	t.Helper()
	server := newTestServer(t)
	users := map[string]seededUser{}
	for _, name := range []string{"Alice", "Bob", "Mallory"} {
		user, _, token := server.seedUser(t, name)
		users[name] = seededUser{User: user, token: token}
	}
	smiths := server.seedFamily(t, "Smiths")
	server.seedMember(t, smiths.ID, users["Alice"].User, family.RoleAdmin)
	if bobRole != "" {
		server.seedMember(t, smiths.ID, users["Bob"].User, bobRole)
	}
	return familyFixture{server: server, family: smiths, users: users}
}

// do sends a request as the named user.
func (fixture familyFixture) do(t *testing.T, method, path, as string, body any) *httptest.ResponseRecorder {
	t.Helper()
	return fixture.server.do(t, method, path, fixture.users[as].token, body)
}

func (fixture familyFixture) familyPath() string {
	return "/families/" + fixture.family.ID.String()
}

func (fixture familyFixture) memberPath(name string) string {
	return fixture.familyPath() + "/members/" + fixture.users[name].ID.String()
}

// memberRoles returns the family's members as name → role, read through
// GET /families/{familyID}/members as the named member.
func (fixture familyFixture) memberRoles(t *testing.T, as string) map[string]string {
	t.Helper()
	rec := fixture.do(t, http.MethodGet, fixture.familyPath()+"/members", as, nil)
	checkStatus(t, rec, http.StatusOK)
	roles := map[string]string{}
	for _, member := range decode[listMembersResponse](t, rec).Members {
		roles[member.Name] = member.Role
	}
	return roles
}

func (fixture familyFixture) shoppingListsPath() string {
	return fixture.familyPath() + "/shopping-lists"
}

func (fixture familyFixture) shoppingListItemsPath(listID uuid.UUID) string {
	return fixture.shoppingListsPath() + "/" + listID.String() + "/items"
}

// addShoppingListItem adds an item through the API as Alice, and returns the
// item in the response.
func (fixture familyFixture) addShoppingListItem(t *testing.T, listID uuid.UUID, body map[string]any) shoppingListItemResponse {
	t.Helper()
	rec := fixture.do(t, http.MethodPost, fixture.shoppingListItemsPath(listID), "Alice", body)
	checkStatus(t, rec, http.StatusCreated)
	return decode[shoppingListItemEnvelope](t, rec).ShoppingListItem
}

// openShoppingLists returns the family's open lists, read through the API as
// Alice.
func (fixture familyFixture) openShoppingLists(t *testing.T) []shoppingListResponse {
	t.Helper()
	rec := fixture.do(t, http.MethodGet, fixture.shoppingListsPath()+"?completed=false", "Alice", nil)
	checkStatus(t, rec, http.StatusOK)
	return decode[listShoppingListsResponse](t, rec).ShoppingLists
}

func shoppingListIDs(page listShoppingListsResponse) []uuid.UUID {
	return mapSlice(page.ShoppingLists, func(list shoppingListResponse) uuid.UUID { return list.ID })
}

// decode parses the response body as T. It reads the body without consuming
// it, so one response can be decoded more than once.
func decode[T any](t *testing.T, rec *httptest.ResponseRecorder) T {
	t.Helper()
	var v T
	if err := json.Unmarshal(rec.Body.Bytes(), &v); err != nil {
		t.Fatalf("decode response body %q: %v", rec.Body.String(), err)
	}
	return v
}

// checkDiff reports a mismatch between want and got as a diff. label says
// what is compared, e.g. "body".
func checkDiff[T any](t *testing.T, label string, want, got T) {
	t.Helper()
	if diff := cmp.Diff(want, got); diff != "" {
		t.Errorf("%s mismatch (-want +got):\n%s", label, diff)
	}
}

// A placeholder stands in a checkBody want for a value the server generates.
// It matches any JSON string of its kind, so the key and the format are still
// checked.
type placeholder string

const (
	anyString    placeholder = "<any non-empty string>"
	anyUUID      placeholder = "<any UUID>"
	anyTimestamp placeholder = "<any RFC 3339 timestamp>"
)

func (p placeholder) matches(value any) bool {
	text, ok := value.(string)
	if !ok {
		return false
	}
	switch p {
	case anyString:
		return text != ""
	case anyUUID:
		return uuid.Validate(text) == nil
	case anyTimestamp:
		_, err := time.Parse(time.RFC3339Nano, text)
		return err == nil
	default:
		return false
	}
}

// matchPlaceholders makes cmp.Diff compare a placeholder with
// placeholder.matches instead of ==. cmp requires the comparison to give the
// same answer with its arguments swapped, hence both orders.
var matchPlaceholders = cmp.FilterValues(
	func(x, y any) bool {
		_, xIsPlaceholder := x.(placeholder)
		_, yIsPlaceholder := y.(placeholder)
		return xIsPlaceholder || yIsPlaceholder
	},
	cmp.Comparer(func(x, y any) bool {
		if p, ok := x.(placeholder); ok {
			return p.matches(y)
		}
		return y.(placeholder).matches(x)
	}),
)

// checkBody compares the response's raw JSON with want. Unlike decoding into
// the server's response structs, it fails when a field is renamed, so every
// endpoint's happy path uses it. In want, write objects as map[string]any,
// arrays as []any, and generated values as a placeholder (e.g. anyTimestamp).
func checkBody(t *testing.T, rec *httptest.ResponseRecorder, want map[string]any) {
	t.Helper()
	got := decode[map[string]any](t, rec)
	if diff := cmp.Diff(want, got, matchPlaceholders); diff != "" {
		t.Errorf("body mismatch (-want +got):\n%s", diff)
	}
}

func checkStatus(t *testing.T, rec *httptest.ResponseRecorder, want int) {
	t.Helper()
	if rec.Code != want {
		t.Fatalf("status = %d, want %d; body: %s", rec.Code, want, rec.Body.String())
	}
}

func checkErrorCode(t *testing.T, rec *httptest.ResponseRecorder, want string) {
	t.Helper()
	if got := decode[errorResponse](t, rec).Error.Code; got != want {
		t.Errorf("error code = %q, want %q", got, want)
	}
}
