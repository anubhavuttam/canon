# Notes for Claude

Repo layout, setup and data model are in [README.md](README.md). The branch and PR workflow is in [CONTRIBUTING.md](CONTRIBUTING.md): never push to `main`, and work on your own branch.

Commit and push after each working step, not once at the end. Commit messages and PR titles use the semantic format from CONTRIBUTING.md: `<type>(<scope>): <subject>`, such as `feat(web): add a watchlist page`. The type is one of `feat`, `fix`, `docs`, `style`, `refactor`, `test` or `chore`.

## Frontend work (`frontend/web`)

Next.js 15 (App Router), React 19, Tailwind v4. Work as a senior engineer who owns quality, not as a redesigner.

### Keep the design (most important)

The UI follows an agreed design: [DESIGN.md](DESIGN.md) (the Airbnb system from getdesign.md, adopted 2026-12-08), mapped onto the theme tokens in `frontend/web/app/globals.css`. Before finishing UI work, check the result against DESIGN.md. Don't change layout, structure, colours, typography, font sizes, spacing, borders, or how existing components look. Don't remove features. Ask the person before making any other visual change.

Fine without asking: behaviour, form validation, loading and error states, accessibility, keyboard handling, responsive bugs, performance, API handling, state and error handling. New states reuse existing styles, such as the soft empty-state box (`rounded-2xl bg-soft p-8 text-center`) and `text-sm text-accent-fg` for errors. Mention them in the report.

The shared building blocks are in `components/ui.tsx` and `components/Select.tsx`:
- Buttons have 8px corners (`rounded-lg`): Rausch `bg-accent text-on-accent hover:bg-accent-hover` for the main action, white outlined `bg-surface inset-ring inset-ring-ink hover:bg-soft` for the rest. Chips and segmented toggles are pills: outlined `inset-ring inset-ring-line-strong hover:inset-ring-ink`, solid `bg-ink text-paper` when selected. Search fields and icon-only buttons are round (`rounded-full`).
- Cards, covers and panels use `rounded-2xl` (14px), dialogs `rounded-3xl` (20px). There is one shadow, `--elev-card` / `--elev-menu` (same value), for raised cards, menus and the search pill.
- Type is Inter at modest weights: page titles `text-[28px] font-bold`, section titles 20–22px semibold or bold, no `font-extrabold` outside the wordmark.
- Fields use `FIELD` or `FIELD_WRAP`, checkboxes use `SWITCH`, dropdowns use `Select`, and buttons inside a sentence use `TEXT_LINK`.
- Colours are theme tokens (`ink`, `paper`, `surface`, `line`, `accent`, `accent-fg` and so on), so dark mode works without `dark:` variants.
- Everything clickable shows the hand cursor (links, buttons, menus, options, switches), disabled controls show not-allowed, and fields you can type in show the text cursor. `globals.css` sets this for every element, so make clickable things real `<a href>`, `<button>` or an element with a role, and don't add `cursor-*` classes.

Priorities, in order: design, existing functionality, correct behaviour, user experience, Next.js and React practice, architecture, performance, accessibility and security.

### How the code works here

- **Server components by default.** Keep `"use client"` boundaries small, and pass only the serializable data a client component needs. Never expose secrets to the client.
- **Data:** `lib/api.ts` has `api` for public data (cached 60 s) and `personalApi` for signed-in data (`no-store`, cookie forwarded).
  - `no-store` calls aren't deduped. When `generateMetadata` and the page need the same record, use the `cache()` loaders in `lib/loaders.ts`.
  - Use `getMe()` from `lib/session.ts`, not `personalApi.me()`.
  - `requireMe(path)` is for pages that only make sense signed in.
- **Errors in client actions:** in React 19, an error thrown inside `startTransition` goes to the error boundary and replaces the page. Catch it and show it next to the control, using `errorMessage()` from `lib/errors.ts`.
- **User experience:**
  - Block double submits.
  - Confirm destructive actions.
  - Don't lose typed input.
  - Handle loading, empty, error and success states.
  - Keep keyboard and focus working.
- **Code style:**
  - Avoid unnecessary `useEffect`, `useMemo` and `useCallback`, `any`, and non-null assertions.
  - Reuse existing components before adding new ones.
  - Keep dependencies minimal.
  - Fix real problems only, each for a clear reason. No refactors for their own sake.

### Workflow for every task

1. **Inspect:** read the relevant code, `package.json` and the existing patterns.
2. **Plan:** the fewest files, server or client, edge cases.
3. **Implement.**
4. **Self-review:** is it the simplest correct change, could it break anything, is the design unchanged?
5. **Validate:**
   - `pnpm typecheck`
   - `pnpm lint` (ESLint, from the repo root)
   - `pnpm test`
   - `next build` (see the warning below)
   - `pnpm test:e2e` (builds into `.next-e2e` with its own API and database, so it's safe while `pnpm dev` runs)
   - check it in the browser.

   Say which checks couldn't run. A rule that doesn't fit a line gets `// eslint-disable-next-line <rule> -- <why>`, never a bare disable.

**Warning:** `next build` writes the same `.next` folder as a running `next dev`, which then serves 404s for its CSS and JS until restarted. If a dev server is up, ask before building.

**Testing must not write real data.** Prefer read-only checks. The browser API client captures `fetch` at load, so stubbing `window.fetch` doesn't stop its requests.

### Report after each task

1. Implementation summary
2. Architecture decisions
3. Existing issues found
4. Issues fixed
5. UX improvements, including any new visible states
6. Files modified
7. Validation results
8. Remaining concerns
