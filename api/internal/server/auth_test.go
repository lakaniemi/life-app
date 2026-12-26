package server

import (
	"crypto/rand"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/lakaniemi/life-app/api/internal/auth"
	"github.com/lakaniemi/life-app/api/internal/auth/google"
	"github.com/lakaniemi/life-app/api/internal/db"
)

func (s testServer) newNonce(t *testing.T) string {
	t.Helper()
	rec := s.do(t, http.MethodPost, "/auth/nonce", "", nil)
	checkStatus(t, rec, http.StatusOK)
	return decode[nonceResponse](t, rec).Nonce
}

// newGoogleToken registers an ID token that the fake Google verifier accepts.
func (s testServer) newGoogleToken(identity google.Identity) string {
	token := "id-token-" + rand.Text()
	s.googleTokens[token] = identity
	return token
}

func (s testServer) login(t *testing.T, idToken string) *httptest.ResponseRecorder {
	t.Helper()
	return s.do(t, http.MethodPost, "/auth/google", "", map[string]any{"idToken": idToken})
}

func TestCreateNonce(t *testing.T) {
	t.Parallel()
	server := newTestServer(t)

	rec := server.do(t, http.MethodPost, "/auth/nonce", "", nil)

	checkStatus(t, rec, http.StatusOK)
	checkBody(t, rec, map[string]any{"nonce": anyString})
	first, second := decode[nonceResponse](t, rec).Nonce, server.newNonce(t)
	if first == second {
		t.Errorf("two requests got the same nonce %q, want distinct values", first)
	}
}

func TestGoogleLogin(t *testing.T) {
	t.Parallel()

	t.Run("first login creates the user and a working session", func(t *testing.T) {
		t.Parallel()
		server := newTestServer(t)
		idToken := server.newGoogleToken(google.Identity{Subject: "sub-1", Name: "Alice", Nonce: server.newNonce(t)})

		rec := server.login(t, idToken)

		checkStatus(t, rec, http.StatusOK)
		checkBody(t, rec, map[string]any{
			"token": anyString,
			"user":  map[string]any{"id": anyUUID, "name": "Alice"},
		})
		got := decode[googleLoginResponse](t, rec)
		me := decode[userEnvelope](t, server.do(t, http.MethodGet, "/me", got.Token, nil))
		if me.User != got.User {
			t.Errorf("GET /me user = %+v, want %+v", me.User, got.User)
		}
	})

	t.Run("later login finds the user and keeps their name", func(t *testing.T) {
		t.Parallel()
		server := newTestServer(t)
		first := decode[googleLoginResponse](t, server.login(t,
			server.newGoogleToken(google.Identity{Subject: "sub-1", Name: "Alice", Nonce: server.newNonce(t)})))

		rec := server.login(t, server.newGoogleToken(google.Identity{Subject: "sub-1", Name: "Alice Renamed", Nonce: server.newNonce(t)}))

		checkStatus(t, rec, http.StatusOK)
		got := decode[googleLoginResponse](t, rec)
		if got.User != first.User {
			t.Errorf("user = %+v, want the existing %+v", got.User, first.User)
		}
		if got.Token == first.Token {
			t.Error("second login reused the first session token, want a new session")
		}
	})

	t.Run("missing id token", func(t *testing.T) {
		t.Parallel()
		server := newTestServer(t)

		rec := server.do(t, http.MethodPost, "/auth/google", "", map[string]any{})

		checkStatus(t, rec, http.StatusBadRequest)
		checkErrorCode(t, rec, "invalid_body")
	})
}

func TestGoogleLoginRejects(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name     string
		idToken  func(t *testing.T, server testServer) string
		wantCode string
	}{
		{
			name:     "token Google didn't issue",
			idToken:  func(*testing.T, testServer) string { return "forged" },
			wantCode: "invalid_id_token",
		},
		{
			name: "token without nonce",
			idToken: func(_ *testing.T, server testServer) string {
				return server.newGoogleToken(google.Identity{Subject: "sub-1", Name: "Alice"})
			},
			wantCode: "invalid_nonce",
		},
		{
			name: "nonce we never issued",
			idToken: func(_ *testing.T, server testServer) string {
				return server.newGoogleToken(google.Identity{Subject: "sub-1", Name: "Alice", Nonce: rand.Text()})
			},
			wantCode: "invalid_nonce",
		},
		{
			name: "replayed token",
			idToken: func(t *testing.T, server testServer) string {
				idToken := server.newGoogleToken(google.Identity{Subject: "sub-1", Name: "Alice", Nonce: server.newNonce(t)})
				checkStatus(t, server.login(t, idToken), http.StatusOK)
				return idToken
			},
			wantCode: "invalid_nonce",
		},
		{
			name: "expired nonce",
			idToken: func(t *testing.T, server testServer) string {
				nonce := rand.Text()
				err := server.queries.CreateNonce(t.Context(), db.CreateNonceParams{Nonce: nonce, ExpiresAt: time.Now().Add(-time.Minute)})
				if err != nil {
					t.Fatalf("create nonce: %v", err)
				}
				return server.newGoogleToken(google.Identity{Subject: "sub-1", Name: "Alice", Nonce: nonce})
			},
			wantCode: "invalid_nonce",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			server := newTestServer(t)

			rec := server.login(t, tt.idToken(t, server))

			checkStatus(t, rec, http.StatusUnauthorized)
			checkErrorCode(t, rec, tt.wantCode)
		})
	}
}

func TestLogout(t *testing.T) {
	t.Parallel()
	server := newTestServer(t)
	user, _, token := server.seedUser(t, "Alice")
	_, otherDeviceToken := server.seedSession(t, user, time.Now().Add(auth.SessionTTL))

	checkStatus(t, server.do(t, http.MethodPost, "/auth/logout", token, nil), http.StatusNoContent)

	rec := server.do(t, http.MethodGet, "/me", token, nil)
	checkStatus(t, rec, http.StatusUnauthorized)
	checkErrorCode(t, rec, "unauthorized")
	checkStatus(t, server.do(t, http.MethodGet, "/me", otherDeviceToken, nil), http.StatusOK)
	rec = server.do(t, http.MethodPost, "/auth/logout", "", nil)
	checkStatus(t, rec, http.StatusUnauthorized)
	checkErrorCode(t, rec, "unauthorized")
}
