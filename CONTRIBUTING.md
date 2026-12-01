# Contributing to canon

## The one rule: never push to `main`

All changes reach `main` through a pull request. GitHub can't enforce this on
our plan, so it's a team agreement. Please stick to it.

## Workflow

1. Update main: `git checkout main && git pull`
2. Branch: `git checkout -b <type>/<short-description>`
   - `feat/` new feature (e.g. `feat/igdb-import`)
   - `fix/` bug fix
   - `chore/` tooling, config, docs, deps
3. Commit small, focused changes with clear messages.
4. Before pushing, check that it builds: `pnpm typecheck`
5. Push and open a PR: `git push -u origin HEAD`, then `gh pr create` (or use the GitHub UI).
6. Get **at least one approval** from another teammate.
7. The author merges with **Squash and merge**. The branch is deleted automatically.

## Reviewing

- Review within a day if you can.
- Approve when it's good enough to ship, not when it's perfect. Nits can be follow-ups.
- Use "Request changes" only for real problems (bugs, broken builds, data loss).

## If you pushed to main by accident

Don't force-push or rewrite history. Tell the team, then fix it forward with a
new PR (revert or follow-up commit).

## Local setup

See [README.md](README.md).
