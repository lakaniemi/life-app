package server

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/lakaniemi/life-app/api/internal/auth"
	"github.com/lakaniemi/life-app/api/internal/db"
	"github.com/lakaniemi/life-app/api/internal/family"
)

type middleware func(http.Handler) http.Handler

// withMiddlewares runs the first one listed first (outermost).
func withMiddlewares(mws ...middleware) middleware {
	return func(h http.Handler) http.Handler {
		for i := len(mws) - 1; i >= 0; i-- {
			h = mws[i](h)
		}
		return h
	}
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (rec *statusRecorder) WriteHeader(status int) {
	rec.status = status
	rec.ResponseWriter.WriteHeader(status)
}

// Unwrap lets http.ResponseController reach the underlying writer.
func (rec *statusRecorder) Unwrap() http.ResponseWriter {
	return rec.ResponseWriter
}

// routeOf returns the pattern of the route r matches, e.g.
// "GET /invites/{token}". Logs identify a request by its route and never by
// its path, because an invite's path holds its token. A request that matches
// no route gets a placeholder for the same reason: "/invites/<token>/" matches
// none.
//
// It asks the mux instead of reading r.Pattern, which the mux sets only on the
// copy of the request that reaches it (newAttachLogger makes one).
func routeOf(mux *http.ServeMux, r *http.Request) string {
	_, pattern := mux.Handler(r)
	if pattern == "" {
		return "unmatched"
	}
	return pattern
}

func newLogRequests(logger *slog.Logger, mux *http.ServeMux) middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			// Handlers that never call WriteHeader implicitly send 200.
			rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}

			next.ServeHTTP(rec, r)

			logger.InfoContext(r.Context(), "request",
				"method", r.Method,
				"route", routeOf(mux, r),
				"status", rec.status,
				"app_compat_level", r.Header.Get(appCompatLevelHeader),
				"duration", time.Since(start).String(),
			)
		})
	}
}

type authSession struct {
	UserID    uuid.UUID
	SessionID uuid.UUID
}

type (
	loggerKey           struct{}
	sessionKey          struct{}
	familyMembershipKey struct{}
)

// newAttachLogger is only for apiHandler.ServeHTTP. Everything else gets the
// logger as an argument.
func newAttachLogger(logger *slog.Logger) middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ctx := context.WithValue(r.Context(), loggerKey{}, logger)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func loggerFrom(ctx context.Context) *slog.Logger {
	logger, ok := ctx.Value(loggerKey{}).(*slog.Logger)
	if !ok {
		panic("loggerFrom: no logger in context; is the handler served through server.New?")
	}
	return logger
}

func sessionFrom(ctx context.Context) authSession {
	s, ok := ctx.Value(sessionKey{}).(authSession)
	if !ok {
		panic("sessionFrom: no session in context; is the handler wrapped in requireAuth?")
	}
	return s
}

func newRequireAuth(logger *slog.Logger, authService *auth.Service) middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			token, ok := bearerToken(r)
			if !ok {
				w.Header().Set("WWW-Authenticate", "Bearer")
				writeErrorResponse(w, r, logger, newAPIError(http.StatusUnauthorized, "unauthorized", "missing bearer token"))
				return
			}

			session, err := authService.Authenticate(r.Context(), token)
			if errors.Is(err, auth.ErrInvalidSession) {
				w.Header().Set("WWW-Authenticate", `Bearer error="invalid_token"`)
				writeErrorResponse(w, r, logger, newAPIError(http.StatusUnauthorized, "unauthorized", "invalid or expired session"))
				return
			}
			if err != nil {
				writeErrorResponse(w, r, logger, err)
				return
			}

			ctx := context.WithValue(r.Context(), sessionKey{}, authSession{UserID: session.UserID, SessionID: session.ID})
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// familyMembershipFrom returns the actor to pass to family.Service.
func familyMembershipFrom(ctx context.Context) db.FamilyMember {
	membership, ok := ctx.Value(familyMembershipKey{}).(db.FamilyMember)
	if !ok {
		panic("familyMembershipFrom: no membership in context; is the handler wrapped in requireFamilyMembership?")
	}
	return membership
}

// newRequireFamilyMembership responds 404 rather than 403 to outsiders, so
// they can't learn whether a family exists. It must run after requireAuth. It
// only checks membership; family.Service checks roles.
func newRequireFamilyMembership(logger *slog.Logger, familyService *family.Service) middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ctx := r.Context()
			userID := sessionFrom(ctx).UserID
			familyID, err := uuid.Parse(r.PathValue("familyID"))
			if err != nil {
				writeErrorResponse(w, r, logger, family.ErrFamilyNotFound)
				return
			}

			membership, err := familyService.Membership(ctx, familyID, userID)
			if err != nil {
				writeErrorResponse(w, r, logger, err)
				return
			}

			ctx = context.WithValue(ctx, familyMembershipKey{}, membership)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// The scheme is case-insensitive (RFC 9110 section 11.1).
func bearerToken(r *http.Request) (string, bool) {
	scheme, token, ok := strings.Cut(r.Header.Get("Authorization"), " ")
	if !ok || !strings.EqualFold(scheme, "Bearer") {
		return "", false
	}
	token = strings.TrimSpace(token)
	return token, token != ""
}
