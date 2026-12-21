// Package family implements families, their membership and the rules that
// keep every family valid.
//
// # Authorization
//
// Methods that act on an existing family take the caller's membership (the
// actor), as returned by Membership, and act on the actor's family only.
// Outsiders get ErrFamilyNotFound, so a family's existence isn't revealed to
// them. Admin-only actions check the role read after the lock (see
// Concurrency), not actor.Role, which may be stale.
//
// # Membership rules
//
//  1. Every family has at least one admin, so the only admin can't leave or be
//     demoted. They promote someone else first.
//  2. The only member can't leave. They delete the family instead.
//
// # Invites
//
// An invite is a random token, multi-use until it expires, with no revoking
// or listing, so only its SHA-256 is stored. An unknown and an expired token
// both give ErrInviteNotFound, so callers can't tell which tokens existed.
//
// # Concurrency
//
// The rules are check-then-write, and Postgres locks only the rows a statement
// writes: two admins leaving at once would both count two admins and leave
// the family with none. So every change that checks a family-wide rule or the
// actor's role first locks the family's row (Queries.LockFamily, SELECT … FOR
// UPDATE) until its transaction ends. That row works as a per-family mutex:
//
//   - One row per family, so transactions can't deadlock, as they could
//     locking member rows in different orders.
//   - It also blocks members joining meanwhile: the foreign key check on an
//     insert into family_members takes FOR KEY SHARE on the family row, which
//     conflicts with FOR UPDATE.
//   - Inserts referencing the family wait while it's held, which is fine for
//     transactions that take milliseconds.
//
// What a transaction checks must be read after the lock, in a separate
// statement: under Read Committed, a statement sees data as of its own start,
// so one that waited for the lock and read the members in the same statement
// would see them as they were before the previous holder committed.
//
// Rules for code here:
//   - Keep transactions short, with no calls to other services inside them.
//   - Lock the family before reading anything a family-wide rule or a role
//     check depends on, and read it in a separate statement after the lock.
//     lockMembers does both.
//   - Check the actor's role with checkAdmin on the members read after the
//     lock, never with actor.Role.
package family

import (
	"context"
	"errors"
	"fmt"
	"log/slog"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/lakaniemi/life-app/api/internal/db"
)

// The values of family_members.role.
const (
	RoleAdmin  = "admin"
	RoleMember = "member"
)

// Errors that callers distinguish with errors.Is. Anything else is an
// internal failure.
var (
	ErrFamilyNotFound       = errors.New("family not found")
	ErrFamilyMemberNotFound = errors.New("family member not found")
	ErrForbidden            = errors.New("only a family admin can do this")
	ErrSoleAdmin            = errors.New("a family must keep at least one admin")
	ErrSoleMember           = errors.New("the family's only member can't leave; delete the family instead")
	ErrInviteNotFound       = errors.New("invite not found or expired")
	ErrIDTaken              = errors.New("the id is already in use")
)

// Service creates, reads and changes families and their membership.
type Service struct {
	logger  *slog.Logger
	pool    *pgxpool.Pool
	queries *db.Queries
}

// NewService returns a Service. logger receives failures that don't fail the
// operation, such as cleanup errors.
func NewService(logger *slog.Logger, pool *pgxpool.Pool) *Service {
	return &Service{logger: logger, pool: pool, queries: db.New(pool)}
}

// Create creates a family with the user as its admin, and returns it with the
// user's role. If the user is already in a family with this ID, the call is
// taken as a retry: it returns that family as it is now and changes nothing.
// If they aren't, it returns ErrIDTaken.
func (s *Service) Create(ctx context.Context, familyID, userID uuid.UUID, name string) (db.GetFamilyForUserRow, error) {
	var familyRow db.GetFamilyForUserRow
	err := s.withTx(ctx, func(txQueries *db.Queries) error {
		inserted, err := txQueries.CreateFamily(ctx, db.CreateFamilyParams{ID: familyID, Name: name})
		if err != nil {
			return fmt.Errorf("create family: %w", err)
		}
		// Otherwise the ID exists: a retry, or someone else's family.
		if inserted > 0 {
			err = txQueries.AddFamilyMember(ctx, db.AddFamilyMemberParams{FamilyID: familyID, UserID: userID, Role: RoleAdmin})
			if err != nil {
				return fmt.Errorf("add admin: %w", err)
			}
		}

		// Read inside the transaction, so that a failed read undoes the insert
		// instead of reporting a created family as failed.
		familyRow, err = txQueries.GetFamilyForUser(ctx, db.GetFamilyForUserParams{FamilyID: familyID, UserID: userID})
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrIDTaken
		}
		if err != nil {
			return fmt.Errorf("get created family: %w", err)
		}
		return nil
	})
	if err != nil {
		return db.GetFamilyForUserRow{}, err
	}
	return familyRow, nil
}

// Membership returns the user's membership in the family: the actor for the
// methods that act on it. A non-member gets ErrFamilyNotFound, whether or not
// the family exists.
func (s *Service) Membership(ctx context.Context, familyID, userID uuid.UUID) (db.FamilyMember, error) {
	membership, err := s.queries.GetFamilyMember(ctx, db.GetFamilyMemberParams{FamilyID: familyID, UserID: userID})
	if errors.Is(err, pgx.ErrNoRows) {
		return db.FamilyMember{}, ErrFamilyNotFound
	}
	if err != nil {
		return db.FamilyMember{}, fmt.Errorf("get membership: %w", err)
	}
	return membership, nil
}

// ListForUser returns the families the user belongs to, with their role in
// each.
func (s *Service) ListForUser(ctx context.Context, userID uuid.UUID) ([]db.ListFamiliesForUserRow, error) {
	families, err := s.queries.ListFamiliesForUser(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("list families: %w", err)
	}
	return families, nil
}

// Get returns the actor's family and its members.
func (s *Service) Get(ctx context.Context, actor db.FamilyMember) (db.Family, []db.ListFamilyMembersRow, error) {
	familyRow, err := s.queries.GetFamily(ctx, actor.FamilyID)
	if errors.Is(err, pgx.ErrNoRows) {
		// Deleted since the actor's membership was read.
		return db.Family{}, nil, ErrFamilyNotFound
	}
	if err != nil {
		return db.Family{}, nil, fmt.Errorf("get family: %w", err)
	}
	members, err := s.queries.ListFamilyMembers(ctx, actor.FamilyID)
	if err != nil {
		return db.Family{}, nil, fmt.Errorf("list members: %w", err)
	}
	return familyRow, members, nil
}

// ListMembers returns the actor's family's members, in the order they joined.
func (s *Service) ListMembers(ctx context.Context, actor db.FamilyMember) ([]db.ListFamilyMembersRow, error) {
	members, err := s.queries.ListFamilyMembers(ctx, actor.FamilyID)
	if err != nil {
		return nil, fmt.Errorf("list members: %w", err)
	}
	// A family always has a member, so none means it was deleted since the
	// actor's membership was read.
	if len(members) == 0 {
		return nil, ErrFamilyNotFound
	}
	return members, nil
}

// Rename renames the actor's family. Only an admin may.
func (s *Service) Rename(ctx context.Context, actor db.FamilyMember, name string) (db.Family, error) {
	var renamed db.Family
	err := s.withTx(ctx, func(txQueries *db.Queries) error {
		members, err := lockMembers(ctx, txQueries, actor.FamilyID)
		if err != nil {
			return err
		}
		if err := checkAdmin(members, actor); err != nil {
			return err
		}

		renamed, err = txQueries.UpdateFamilyName(ctx, db.UpdateFamilyNameParams{ID: actor.FamilyID, Name: name})
		if err != nil {
			return fmt.Errorf("rename family: %w", err)
		}
		return nil
	})
	if err != nil {
		return db.Family{}, err
	}
	return renamed, nil
}

// Delete deletes the actor's family. Only an admin may. Its memberships and
// all family-owned data go with it through ON DELETE CASCADE.
func (s *Service) Delete(ctx context.Context, actor db.FamilyMember) error {
	return s.withTx(ctx, func(txQueries *db.Queries) error {
		members, err := lockMembers(ctx, txQueries, actor.FamilyID)
		if err != nil {
			return err
		}
		if err := checkAdmin(members, actor); err != nil {
			return err
		}

		if err := txQueries.DeleteFamily(ctx, actor.FamilyID); err != nil {
			return fmt.Errorf("delete family: %w", err)
		}
		return nil
	})
}

// withTx commits if fn returns nil. Inside fn, use txQueries: s.queries would
// run outside the transaction.
func (s *Service) withTx(ctx context.Context, fn func(txQueries *db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin transaction: %w", err)
	}
	// A no-op after Commit.
	defer func() { _ = tx.Rollback(ctx) }()

	if err := fn(s.queries.WithTx(tx)); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit transaction: %w", err)
	}
	return nil
}
