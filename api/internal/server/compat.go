package server

import (
	"log/slog"
	"net/http"
	"strconv"
)

// minAppCompatLevel is a constant so that raising it ships in the same deploy
// as the breaking change it protects (app/docs/ARCHITECTURE.md, "Version
// compatibility").
const minAppCompatLevel = 1

const appCompatLevelHeader = "App-Compat-Level"

// Requests without the header (curl, tests, health checks) pass: only the app
// sends it, and every build does.
func newRequireAppCompat(logger *slog.Logger) middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			header := r.Header.Get(appCompatLevelHeader)
			if header == "" {
				next.ServeHTTP(w, r)
				return
			}

			level, err := strconv.Atoi(header)
			if err != nil {
				writeErrorResponse(w, r, logger, newAPIError(http.StatusBadRequest, "invalid_compat_level", appCompatLevelHeader+" is not an integer"))
				return
			}
			if level < minAppCompatLevel {
				writeErrorResponse(w, r, logger, newAPIError(http.StatusBadRequest, "app_outdated", "this app version is too old for the API"))
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}
