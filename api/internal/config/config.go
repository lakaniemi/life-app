// Package config turns environment variables into the settings the
// entrypoints in cmd/ pass down to the rest of the code.
package config

import (
	"cmp"
	"errors"
	"fmt"
	"io/fs"
	"maps"
	"os"
	"slices"
	"strings"
	"unicode"

	"github.com/joho/godotenv"
)

// LogFormat selects how log lines are written.
type LogFormat string

// Log formats.
const (
	LogFormatPretty LogFormat = "pretty"
	LogFormatJSON   LogFormat = "json"
)

// localDatabaseURL points at the Postgres in compose.yaml.
const localDatabaseURL = "postgres://lifeapp:lifeapp@localhost:5432/lifeapp?sslmode=disable" //nolint:gosec // local-only dev credentials, same as compose.yaml

const defaultEnvironment = "prod"

// defaults is picked by ENVIRONMENT; environment variables override it. An
// empty field has no default.
var defaults = map[string]Config{
	"prod": {
		LogFormat: LogFormatJSON,
		Port:      "8080",
	},
	"dev": {
		LogFormat:   LogFormatPretty,
		Port:        "8080",
		DatabaseURL: localDatabaseURL,
	},
}

// Config holds concrete settings. It deliberately has no environment name, so
// code can't branch on "are we in dev?"; ENVIRONMENT only picks defaults.
type Config struct {
	LogFormat   LogFormat
	Port        string
	DatabaseURL string
	// GoogleClientIDs are the OAuth client IDs whose Google ID tokens are
	// accepted (the token's aud). See docs/AUTH.md.
	GoogleClientIDs []string
}

// Load reads configuration from the environment, after adding variables from
// an optional .env file without overriding ones already set.
func Load() (Config, error) {
	if err := godotenv.Load(); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return Config{}, fmt.Errorf("load .env: %w", err)
	}
	return fromEnv(os.Getenv)
}

// GOOGLE_CLIENT_IDS is required only by the API server, so it's validated
// where it's used (google.New), not here.
func fromEnv(getenv func(string) string) (Config, error) {
	env := cmp.Or(getenv("ENVIRONMENT"), defaultEnvironment)
	envDefaults, ok := defaults[env]
	if !ok {
		return Config{}, fmt.Errorf("unknown ENVIRONMENT %q (want one of %q)", env, slices.Sorted(maps.Keys(defaults)))
	}

	cfg := Config{
		LogFormat:       envDefaults.LogFormat,
		Port:            cmp.Or(getenv("PORT"), envDefaults.Port),
		DatabaseURL:     cmp.Or(getenv("DATABASE_URL"), envDefaults.DatabaseURL),
		GoogleClientIDs: splitList(getenv("GOOGLE_CLIENT_IDS")),
	}
	if cfg.DatabaseURL == "" {
		return Config{}, errors.New("DATABASE_URL is not set")
	}
	return cfg, nil
}

func splitList(s string) []string {
	return strings.FieldsFunc(s, func(r rune) bool { return r == ',' || unicode.IsSpace(r) })
}
