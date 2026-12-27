package family_test

import (
	"errors"
	"log/slog"
	"sync"
	"testing"

	"github.com/google/uuid"

	"github.com/lakaniemi/life-app/api/internal/db"
	"github.com/lakaniemi/life-app/api/internal/dbtest"
	"github.com/lakaniemi/life-app/api/internal/family"
)

func seedUser(t *testing.T, queries *db.Queries, name string) db.User {
	t.Helper()
	created, err := queries.CreateUser(t.Context(), db.CreateUserParams{GoogleSub: "sub-" + name, Name: name})
	if err != nil {
		t.Fatalf("create user: %v", err)
	}
	return created
}

// TestConcurrentSelfDemotionsKeepOneAdmin catches a missing family lock.
// Without it, two admins who demote themselves at the same time both read
// "two admins" before either writes, both pass the sole-admin check, and the
// family ends up with no admin. Timing decides whether the two calls overlap,
// so the test repeats on a new family each round.
func TestConcurrentSelfDemotionsKeepOneAdmin(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	pool := dbtest.New(t)
	queries := db.New(pool)
	familyService := family.NewService(slog.New(slog.DiscardHandler), pool)
	alice, bob := seedUser(t, queries, "Alice"), seedUser(t, queries, "Bob")

	for round := range 20 {
		smiths, err := familyService.Create(ctx, uuid.New(), alice.ID, "Smiths")
		if err != nil {
			t.Fatalf("create family: %v", err)
		}
		err = queries.AddFamilyMember(ctx, db.AddFamilyMemberParams{FamilyID: smiths.ID, UserID: bob.ID, Role: family.RoleAdmin})
		if err != nil {
			t.Fatalf("add Bob as admin: %v", err)
		}
		var admins []db.FamilyMember
		for _, user := range []db.User{alice, bob} {
			membership, err := familyService.Membership(ctx, smiths.ID, user.ID)
			if err != nil {
				t.Fatalf("get membership: %v", err)
			}
			admins = append(admins, membership)
		}

		// Each goroutine writes only its own element, so errs needs no mutex.
		errs := make([]error, len(admins))
		var demotions sync.WaitGroup
		for i, admin := range admins {
			demotions.Go(func() {
				_, errs[i] = familyService.ChangeRole(ctx, admin, admin.UserID, family.RoleMember)
			})
		}
		demotions.Wait()

		succeeded, refused := 0, 0
		for _, err := range errs {
			switch {
			case err == nil:
				succeeded++
			case errors.Is(err, family.ErrSoleAdmin):
				refused++
			default:
				t.Fatalf("round %d: demotion failed: %v", round, err)
			}
		}
		if succeeded != 1 || refused != 1 {
			t.Fatalf("round %d: %d demotions succeeded and %d got ErrSoleAdmin, want 1 and 1", round, succeeded, refused)
		}
		members, err := familyService.ListMembers(ctx, admins[0])
		if err != nil {
			t.Fatalf("list members: %v", err)
		}
		adminCount := 0
		for _, member := range members {
			if member.Role == family.RoleAdmin {
				adminCount++
			}
		}
		if adminCount != 1 {
			t.Fatalf("round %d: family has %d admins, want 1", round, adminCount)
		}
	}
}

// TestAdminActionsCheckTheCurrentRole covers an admin demoted after their
// membership was read, which happens when the demotion lands between the
// middleware's read and the action's transaction. Endpoint tests can't time
// that, so this passes the stale membership to the service directly.
func TestAdminActionsCheckTheCurrentRole(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	pool := dbtest.New(t)
	queries := db.New(pool)
	familyService := family.NewService(slog.New(slog.DiscardHandler), pool)

	alice, bob, carol := seedUser(t, queries, "Alice"), seedUser(t, queries, "Bob"), seedUser(t, queries, "Carol")
	smiths, err := familyService.Create(ctx, uuid.New(), alice.ID, "Smiths")
	if err != nil {
		t.Fatalf("create family: %v", err)
	}
	for _, member := range []struct {
		user db.User
		role string
	}{{bob, family.RoleAdmin}, {carol, family.RoleMember}} {
		err := queries.AddFamilyMember(ctx, db.AddFamilyMemberParams{FamilyID: smiths.ID, UserID: member.user.ID, Role: member.role})
		if err != nil {
			t.Fatalf("add member: %v", err)
		}
	}

	membership := func(userID uuid.UUID) db.FamilyMember {
		found, err := familyService.Membership(ctx, smiths.ID, userID)
		if err != nil {
			t.Fatalf("get membership: %v", err)
		}
		return found
	}
	staleBob := membership(bob.ID)
	if _, err := familyService.ChangeRole(ctx, membership(alice.ID), bob.ID, family.RoleMember); err != nil {
		t.Fatalf("demote Bob: %v", err)
	}

	actions := []struct {
		name string
		run  func() error
	}{
		{"rename", func() error {
			_, err := familyService.Rename(ctx, staleBob, "Bobs")
			return err
		}},
		{"change role", func() error {
			_, err := familyService.ChangeRole(ctx, staleBob, carol.ID, family.RoleAdmin)
			return err
		}},
		{"remove member", func() error { return familyService.RemoveMember(ctx, staleBob, carol.ID) }},
		{"delete", func() error { return familyService.Delete(ctx, staleBob) }},
		{"create invite", func() error {
			_, _, err := familyService.CreateInvite(ctx, staleBob)
			return err
		}},
	}
	for _, action := range actions {
		if err := action.run(); !errors.Is(err, family.ErrForbidden) {
			t.Errorf("%s as demoted admin: err = %v, want ErrForbidden", action.name, err)
		}
	}
}
