package server

import (
	"bytes"
	"crypto/rand"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/lakaniemi/life-app/api/internal/auth"
	"github.com/lakaniemi/life-app/api/internal/db"
	"github.com/lakaniemi/life-app/api/internal/dbtest"
)

// Log output is normally not tested (docs/TESTING_STRATEGY.md). This is the
// exception, because keeping invite tokens out of the logs is a security
// property.
func TestRequestLogOmitsInviteToken(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name           string
		method         string
		path           func(inviteToken string) string
		appCompatLevel string
		wantStatus     int
		wantRoute      string
	}{
		{
			name:       "preview",
			method:     http.MethodGet,
			path:       func(inviteToken string) string { return "/invites/" + inviteToken },
			wantStatus: http.StatusOK,
			wantRoute:  "GET /invites/{token}",
		},
		{
			name:       "accept",
			method:     http.MethodPost,
			path:       func(inviteToken string) string { return "/invites/" + inviteToken + "/accept" },
			wantStatus: http.StatusNoContent,
			wantRoute:  "POST /invites/{token}/accept",
		},
		{
			name:           "rejected before routing",
			method:         http.MethodGet,
			path:           func(inviteToken string) string { return "/invites/" + inviteToken },
			appCompatLevel: "0",
			wantStatus:     http.StatusBadRequest,
			wantRoute:      "GET /invites/{token}",
		},
		{
			name:       "path that matches no route",
			method:     http.MethodGet,
			path:       func(inviteToken string) string { return "/invites/" + inviteToken + "/" },
			wantStatus: http.StatusNotFound,
			wantRoute:  "unmatched",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			var logs bytes.Buffer
			pool := dbtest.New(t)
			server := testServer{
				handler: New(slog.New(slog.NewJSONHandler(&logs, nil)), pool, fakeVerifier{}, testVersion),
				queries: db.New(pool),
				pool:    pool,
			}
			_, _, sessionToken := server.seedUser(t, "Bob")
			familyRow := server.seedFamily(t, "Home")
			inviteToken := server.seedInvite(t, familyRow.ID, time.Now().Add(time.Hour))

			req := httptest.NewRequestWithContext(t.Context(), tt.method, tt.path(inviteToken), nil)
			req.Header.Set("Authorization", "Bearer "+sessionToken)
			if tt.appCompatLevel != "" {
				req.Header.Set(appCompatLevelHeader, tt.appCompatLevel)
			}
			rec := httptest.NewRecorder()
			server.handler.ServeHTTP(rec, req)

			checkStatus(t, rec, tt.wantStatus)
			if strings.Contains(logs.String(), inviteToken) {
				t.Errorf("logs contain the invite token:\n%s", logs.String())
			}
			var requestLog struct {
				Route string `json:"route"`
			}
			if err := json.Unmarshal(logs.Bytes(), &requestLog); err != nil {
				t.Fatalf("decode log %q: %v", logs.String(), err)
			}
			if requestLog.Route != tt.wantRoute {
				t.Errorf("logged route = %q, want %q", requestLog.Route, tt.wantRoute)
			}
		})
	}
}

func TestRequireAuthRejects(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name string
		// authorization returns the Authorization header to send, given a valid
		// token and an expired one.
		authorization func(validToken, expiredToken string) string
	}{
		{
			name:          "missing header",
			authorization: func(string, string) string { return "" },
		},
		{
			name:          "non-bearer scheme",
			authorization: func(valid, _ string) string { return "Basic " + valid },
		},
		{
			name:          "unknown token",
			authorization: func(string, string) string { return "Bearer " + rand.Text() },
		},
		{
			name:          "expired session",
			authorization: func(_, expired string) string { return "Bearer " + expired },
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			server := newTestServer(t)
			user, _, validToken := server.seedUser(t, "Alice")
			_, expiredToken := server.seedSession(t, user, time.Now().Add(-time.Minute))

			req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/me", nil)
			if header := tt.authorization(validToken, expiredToken); header != "" {
				req.Header.Set("Authorization", header)
			}
			rec := httptest.NewRecorder()
			server.handler.ServeHTTP(rec, req)

			checkStatus(t, rec, http.StatusUnauthorized)
			if rec.Header().Get("WWW-Authenticate") == "" {
				t.Error("WWW-Authenticate header is missing")
			}
		})
	}
}

func TestRequireAuthAcceptsLowercaseScheme(t *testing.T) {
	t.Parallel()
	server := newTestServer(t)
	_, _, token := server.seedUser(t, "Alice")

	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/me", nil)
	req.Header.Set("Authorization", "bearer "+token)
	rec := httptest.NewRecorder()
	server.handler.ServeHTTP(rec, req)

	checkStatus(t, rec, http.StatusOK)
}

func TestRequireAuthExtendsSessionAfterInterval(t *testing.T) {
	t.Parallel()
	server := newTestServer(t)
	_, session, token := server.seedUser(t, "Alice")
	// A session last used two days ago that expires in an hour. The API
	// doesn't expose session timestamps, so this test reads the database.
	_, err := server.pool.Exec(t.Context(),
		`UPDATE sessions SET last_used_at = now() - interval '2 days', expires_at = now() + interval '1 hour' WHERE id = $1`,
		session.ID)
	if err != nil {
		t.Fatalf("backdate session: %v", err)
	}

	checkStatus(t, server.do(t, http.MethodGet, "/me", token, nil), http.StatusOK)

	var expiresAt time.Time
	if err := server.pool.QueryRow(t.Context(), `SELECT expires_at FROM sessions WHERE id = $1`, session.ID).Scan(&expiresAt); err != nil {
		t.Fatalf("read session: %v", err)
	}
	if minWant := time.Now().Add(auth.SessionTTL - time.Hour); expiresAt.Before(minWant) {
		t.Errorf("expires_at = %v, want it extended to about %v from now", expiresAt, auth.SessionTTL)
	}
}
