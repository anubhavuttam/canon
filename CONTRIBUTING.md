# Contributing to canon

## The one rule: never push to `main`

All changes reach `main` through a pull request. GitHub can't enforce this on
our plan, so it's a team agreement. Please stick to it.

## Branches

Each of us has a personal branch that lives as long as the project:

| Branch    | Owner   |
|-----------|---------|
| `anubhav` | Anubhav |
| `ayush`   | Ayush   |
| `chirag`  | Chirag  |

Work only on your own branch. Don't push to anyone else's.

## Workflow

1. **Start from an up-to-date branch.** Before starting new work, sync with `main`
   (see [Syncing with main](#syncing-with-main)).
2. **Work and commit on your branch.** Keep commits focused, with clear messages.
3. **Keep PRs small.** One feature or fix per PR. If a change is large, ship it in
   parts. A reviewer should be able to read a PR in one sitting.
4. **Check that it builds:** `pnpm typecheck` and `pnpm test`.
5. **Push and open a PR into `main`:** `git push`, then `gh pr create --base main`
   (or use the GitHub UI). Fill in the PR template with a real title and description.
6. **Get at least one approval** from a teammate.
7. **The author merges with "Squash and merge".** Your branch is not deleted
   (personal branches are kept). Sync it right away (step 1).

While a PR is open, you can keep pushing fixes to your branch and the PR updates.
Don't start unrelated work on top of an open PR. Wait for the merge, or it ends up
in the same PR.

## Syncing with main

### Right after your own PR is merged

Squash merge puts your work on `main` as one new commit, so your branch's old
commits are now duplicates. Reset your branch to `main`:

```powershell
git checkout <your-branch>
git fetch origin
git reset --hard origin/main
git push --force-with-lease
```

Only do this when everything on your branch has been merged. `reset --hard`
throws away unmerged commits.

### When someone else's PR is merged

Bring their changes into your branch so you're working on the latest code:

```powershell
git checkout <your-branch>
git fetch origin
git merge origin/main
git push
```

Fix any conflicts, commit, and push. Do this at least once a day, and always
before opening a PR.

## Reviewing

- Review within a day if you can.
- Approve when it's good enough to ship, not when it's perfect. Nits can be follow-ups.
- Use "Request changes" only for real problems (bugs, broken builds, data loss).

## If you pushed to main by accident

Don't force-push `main` or rewrite its history. Tell the team, then fix it with
a new PR (revert or follow-up commit).

## Local setup

See [README.md](README.md).
