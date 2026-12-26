// Package server is the API's HTTP layer: routes, handlers, middleware and
// JSON encoding. Domain logic lives in other packages (e.g. internal/auth);
// handlers here decode requests, call it, and map its results to responses.
package server

import (
	"log/slog"
	"net/http"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/lakaniemi/life-app/api/internal/auth"
)

// New returns the API's root handler with all routes and middleware applied.
// version identifies the running build and is reported by GET /health.
func New(logger *slog.Logger, pool *pgxpool.Pool, verifier auth.TokenVerifier, version string) http.Handler {
	mux := http.NewServeMux()
	addRoutes(mux, logger, pool, verifier, version)
	return withServerMiddlewares(logger, mux)
}

// withServerMiddlewares wraps mux in the middlewares that every request passes
// through. It's separate from New so that tests can run them around routes of
// their own.
func withServerMiddlewares(logger *slog.Logger, mux *http.ServeMux) http.Handler {
	return withMiddlewares(
		newLogRequests(logger, mux),
		newRecoverPanics(logger, mux),
		newAttachLogger(logger),
		newRequireAppCompat(logger),
	)(mux)
}
