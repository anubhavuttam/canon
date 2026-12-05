# Contributing to canon

## The one rule: never push to `main`

All changes reach `main` through a pull request. GitHub enforces this with branch
protection on `main`:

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

1. **Start a fresh branch from `main`** (also do this after each merged PR).
   `-B` below replaces your local branch, so first check it for commits you never
   pushed, for example ones made while your last PR waited for approval:

   ```powershell
   git log --oneline <your-branch> --not --remotes
   ```

   If that lists any, don't start fresh: bring `main` into your branch as in
   **When someone else's PR is merged while you're working**, and push with
   `git push -u origin <your-branch>`. It can also list commits that were already
   merged; merging is safe either way. Otherwise:

   ```powershell
   git checkout main
   git pull
   git checkout -B <your-branch>
   git push -u origin <your-branch>
   ```

2. **Work and commit on your branch.** Keep commits focused, with clear messages.
3. **Keep PRs small.** One feature or fix per PR. If a change is large, ship it in
   parts. A reviewer should be able to read a PR in one sitting.
4. **Check that it builds:** `pnpm typecheck`, `pnpm lint` and `pnpm test`.
5. **Push and open a PR into `main`:** `git push`, then `gh pr create --base main`
   (or use the GitHub UI). Fill in the PR template with a real title and description.
6. **Wait for CI to pass and for the other person to approve.** CI runs the typecheck, lint and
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
local `main` back where GitHub's is, and carry on with a PR as usual. First check
whether your branch is on GitHub:

```powershell
git fetch origin
git ls-remote --heads origin <your-branch>
```

**If that prints nothing**, your branch isn't on GitHub, usually because your last
PR was merged and GitHub deleted it. `-B` replaces your local branch, so first check
it for commits you never pushed (you don't need to switch to it):

```powershell
git log --oneline <your-branch> --not --remotes
```

If that lists any, use the merge steps below instead, with
`git push -u origin <your-branch>` as the last command. It can also list commits
that were already merged; merging is safe either way. If it lists nothing, or Git
doesn't know the branch, start the branch again from your commits:

```powershell
git checkout -B <your-branch> main
git branch -f main origin/main
git push -u origin <your-branch>
```

**If it prints a line**, you have pushed work on the branch, maybe an open PR. Merge
your commits into it instead. (Don't use `checkout -B` here: it replaces your local
branch, so the push is rejected, and forcing it would wipe the pushed work.)

```powershell
git checkout <your-branch>
git merge main
git branch -f main origin/main
git push
```

If the branch has an open PR, these commits join it. If they don't belong there,
leave them on your local `main` until that PR is merged, then use the first steps.

If you kept committing on the branch after its PR was merged, this brings the
merged commits back. Nothing is lost, but if your newer commits change the same
lines, the PR can show conflicts that the local merge didn't. Run
`git merge origin/main` before `git push` to see and fix them locally.

If a push is still rejected, ask before forcing anything.

## If a bad change reaches main

Don't rewrite `main`'s history. Fix it with a new PR: a revert (the **Revert**
button on the merged PR, or `git revert <commit>` on your branch) or a follow-up
commit.

## If the other person is away

With two of us, every PR needs the other one's approval. Only Anubhav can get around
that: the repo belongs to Anubhav's GitHub account, and GitHub doesn't let a
collaborator on a personal repo be an admin. The Vercel project and both Supabase
projects (live and dev) are on Anubhav's accounts too. The protection isn't enforced
for admins, so Anubhav can merge a PR without an approval.

- **Ayush is away** and something can't wait: Anubhav waits for CI to pass (an admin
  merge skips that check too), merges with
  `gh pr merge <number> --squash --admin`, and tells Ayush afterwards, so Ayush can
  still read it and raise problems in a follow-up PR.
- **Anubhav is away:** Ayush can't merge or roll back the site. Open the fix PR and
  contact Anubhav. The site stays as it is until Anubhav approves.

## Local setup

See [README.md](README.md).
