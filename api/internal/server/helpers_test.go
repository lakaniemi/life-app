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

func decode[T any](t *testing.T, rec *httptest.ResponseRecorder) T {
	t.Helper()
	var v T
	if err := json.NewDecoder(rec.Body).Decode(&v); err != nil {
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

func checkStatus(t *testing.T, rec *httptest.ResponseRecorder, want int) {
	t.Helper()
	if rec.Code != want {
		t.Fatalf("status = %d, want %d; body: %s", rec.Code, want, rec.Body.String())
	}
}
