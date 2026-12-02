# Contributing to canon

## The one rule: never push to `main`

All changes reach `main` through a pull request. GitHub enforces this with branch
protection on `main`, for everyone including the repo admin:

- Pushing to `main` directly is rejected.
- A PR can only be merged once **CI passes** and **the other person has approved it**.
  Pushing again after an approval clears it, so the reviewer approves the final version.
- Force-pushing or deleting `main` is blocked.

## Branches

There are two of us, each on a personal branch:

| Branch    | Owner   |
|-----------|---------|
| `anubhav` | Anubhav |
| `ayush`   | Ayush   |

Work only on your own branch. Don't push to anyone else's.

GitHub **deletes your branch automatically when your PR is merged**. That's
on purpose: your next branch starts fresh from the latest `main`, so you never
have to clean up old commits.

## Workflow

1. **Start a fresh branch from `main`** (also do this after each merged PR):

   ```powershell
   git checkout main
   git pull
   git checkout -B <your-branch>
   git push -u origin <your-branch>
   ```

2. **Work and commit on your branch.** Keep commits focused, with clear messages.
3. **Keep PRs small.** One feature or fix per PR. If a change is large, ship it in
   parts. A reviewer should be able to read a PR in one sitting.
4. **Check that it builds:** `pnpm typecheck` and `pnpm test`.
5. **Push and open a PR into `main`:** `git push`, then `gh pr create --base main`
   (or use the GitHub UI). Fill in the PR template with a real title and description.
6. **Wait for CI to pass and for the other person to approve.** CI runs the typecheck and
   all tests on every PR (the ✅ or ❌ next to your latest commit). GitHub keeps the merge
   button locked until both are done.
7. **The author merges with "Squash and merge".** GitHub deletes the branch.
   Go back to step 1 for your next piece of work.

While a PR is open, you can keep pushing fixes to your branch and the PR updates.
Don't start unrelated work on top of an open PR. Wait for the merge, or it ends up
in the same PR.

## When someone else's PR is merged while you're working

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

## If GitHub rejects your push to main

You committed on your local `main`. Move those commits to your branch, put your
local `main` back where GitHub's is, and open a PR as usual. `-B` replaces your local
branch, so first push anything on it you want to keep:

```powershell
git fetch origin
git checkout -B <your-branch>
git branch -f main origin/main
git push -u origin <your-branch>
```

If `git push` then says your branch already exists on GitHub with other commits, ask
before forcing anything.

## If the other person is away

With two of us, every PR needs the other one's approval. For something that really
can't wait (the live site is broken), the repo admin can switch the protection off
in **Settings → Branches**, merge, and switch it straight back on. Tell the other
person afterwards.

## Local setup

See [README.md](README.md).
