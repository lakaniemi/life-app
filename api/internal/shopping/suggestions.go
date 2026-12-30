package shopping

import (
	"context"
	"fmt"

	"github.com/lakaniemi/life-app/api/internal/db"
)

// ListSuggestions returns the names on the grocery lists of the actor's family,
// open and completed, each once. Those on the most lists come first.
func (s *Service) ListSuggestions(ctx context.Context, actor db.FamilyMember) ([]db.ListShoppingItemSuggestionsRow, error) {
	suggestions, err := s.queries.ListShoppingItemSuggestions(ctx, actor.FamilyID)
	if err != nil {
		return nil, fmt.Errorf("list shopping item suggestions: %w", err)
	}
	return suggestions, nil
}
