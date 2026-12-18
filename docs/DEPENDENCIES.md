# Dependencies

Dependabot keeps dependencies current, and most updates merge without a human. CI is the safety net. Merging to `main` deploys the API, so an auto-merged Go update reaches production as soon as its checks pass.

## What updates and how

Config: [`.github/dependabot.yml`](../.github/dependabot.yml).

| Ecosystem | What | PRs |
| --------- | ---- | --- |
| Go modules | `api/go.mod`, including the `go tool` dependencies | weekly |
| Docker | `api/Dockerfile`'s `golang` image, which is the Go toolchain that ships | weekly, no cooldown |
| GitHub Actions | workflows and `.github/actions/*`, pinned to commit SHAs | weekly |
| npm | `app/`, except the packages the Expo SDK decides | weekly |
| Expo SDK | `expo`, with every SDK-managed package aligned to it | weekly |

Each ecosystem gets one PR a week (Mondays 07:00 Helsinki time) for its patch and minor updates, and one for its majors. Security updates come as soon as an advisory is published, grouped per ecosystem.

Routine updates wait 7 days after an upstream release (`cooldown`), so a hijacked release has time to be noticed and yanked before auto-merge takes it. Security updates aren't delayed. Neither is the `golang` image: Go point releases are mostly security fixes, and the standard library has no Dependabot advisories.

## What merges on its own

[`dependabot-automerge.yml`](../.github/workflows/dependabot-automerge.yml) turns on auto-merge for every Dependabot PR except majors. GitHub merges it once the required checks pass:

- `api`: lint, `sqlc diff`, build and tests against Postgres, on the Go version in the Dockerfile.
- `app`: `expo install --check`, lint, typecheck and tests.
- `app-build`: builds the APK when app dependencies change, because the other checks never compile native code.

An app update lands on `main` only. Users get it with the next APK release.

## What stays manual

- **Majors.** Their PR stays open for a human. A security fix that needs a major also waits.
- **Expo SDK upgrades** (e.g. 58 → 59), with Expo's upgrade guide. Dependabot ignores `expo` majors.
- **Versions Dependabot can't see.** These include the `golangci-lint` version in `api.yml`, Node in `app/.nvmrc`, Java in the build-apk action, `postgres` in `api.yml` and `compose.yaml`, and the `go` line in `api/go.mod`. That last one is the minimum language version, not the toolchain.
- **A red PR.** If CI fails, the PR waits for a fix. Push the fix to its branch.

## Expo

Most of the app's native packages have one version per Expo SDK (`expo/bundledNativeModules.json`), and CI rejects any other. So Dependabot ignores them (the `ignore` list in `dependabot.yml`) and updates only `expo` itself. [`expo-align.yml`](../.github/workflows/expo-align.yml) then runs `npx expo install --fix` on that PR and pushes the result with the App's token, which brings every SDK-managed package to the versions the new `expo` expects.

A package added with `npx expo install` goes into the `ignore` list too. If one is missing, Dependabot bumps it in the weekly npm PR, and expo-align pulls it back in line in a commit of its own, which is how you'll notice.

Once expo-align has pushed to a PR, Dependabot stops rebasing it. Auto-merge usually lands it the same day. If it goes stale, close it, and Dependabot opens a fresh one on its next run.

## Outside the repo

Auto-merge depends on these GitHub settings.

- **The automerge App.** It merges and pushes in place of `GITHUB_TOKEN`, whose merges don't trigger workflows, so `api.yml` wouldn't deploy them.
  - It's a private App on the owner's account, installed on this repo only, with Contents, Pull requests and Workflows write. Workflows is needed to merge Actions bumps, which change workflow files.
  - Its credentials are the Dependabot secrets `AUTOMERGE_APP_CLIENT_ID` and `AUTOMERGE_APP_PRIVATE_KEY`. Dependabot's runs see only Dependabot secrets.
  - To rotate the key, generate a new one on the App's page, replace the secret, then delete the old key.
- **"Allow auto-merge"** in the repo settings, with Dependabot alerts, security updates and grouped security updates turned on.
- **The `main` ruleset:**
  - Requires a PR with 0 approvals, since nobody approves the bot's PRs.
  - Requires the checks `api`, `app` and `app-build`. Without required checks, auto-merge merges before CI. Renaming one of those jobs blocks every merge until the ruleset is updated to match.
