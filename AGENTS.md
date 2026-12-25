# AbuLogi

A clickable, working prototype of a parcel delivery service in the southern West Bank. Two people use it to agree on features. The full spec is `docs/spec.md`, and `docs/additions.md` holds what was decided later, and `docs/design.md` holds the look. Read all three first.

At its core this is logistics software. Moving parcels comes first: where each one is, who has it, what moves next, and whether it will be on time.

There is no server and no database. All data is made up and lives in the browser (`localStorage`). The signed-in person lives in the tab (`sessionStorage`), so one browser can hold a shop tab and a driver tab side by side.

## Where things go

| Folder | What it holds |
|---|---|
| `src/domain/` | Every rule: permissions, status changes, money, duplicates, reads. Pure TypeScript. No React, no browser, no `Date.now()`. |
| `src/ui/` | The look: `theme.css` and plain components. No app words, no domain types. |
| `src/i18n/` | English and Arabic: language state, formatting, shared words. |
| `src/data/` | The browser store, the session, and the hooks screens use. |
| `src/components/` | Parts that know the domain: status pills, money, timelines, app shell. |
| `src/features/<area>/` | Screens for one area: `shop`, `dispatch`, `driver`, `office`, `buyer`, `messages`, `feature-map`. Each has its own `strings.ts`. |
| `src/app/` | Routes only. A page file imports its screen from `src/features`. |

`src/domain/types.ts` and `src/domain/api.ts` are the contract. Change them only on purpose, because every area depends on them.

## Rules

1. **Rules live in the domain.** Screens call `useRun()` with a command and show the error it returns. A screen never edits state, never re-implements a rule, and never reads `state.parcels` directly. It uses the read functions, which already apply permissions.
2. **The look lives in `src/ui`.** `docs/design.md` describes it. Changing the design must stay a change to that one folder. In `src/features`, `src/components` and `src/app`, use Tailwind for layout only (flex, grid, gap, width, padding, margin, order, overflow, responsive prefixes). No colors, font sizes, font weights, borders, shadows, radii or hex values there. If a component is missing, add it to `src/ui`. A test enforces this.
3. **Every word has English and Arabic**, in `strings.ts` as `{ en, ar }`. No text in JSX. Plain, short words. Arabic should read like a person from Hebron or Bethlehem wrote it for a shop owner: simple Modern Standard Arabic, not a word-by-word translation.
4. **Right to left works.** Use `ms/me/ps/pe/start/end`, never `ml/mr/pl/pr/left/right`. Wrap parcel IDs, phone numbers and references in `<Ltr>`. Use Western digits (0-9) in both languages. Flip arrows that mean forward or back.
5. **Phones first.** Most people use an iPhone, some use Android, and staff also use laptops. It must work at 360px wide and look right at 1440px. Tap targets are at least 44px on touch screens; with a mouse they may be as small as `docs/design.md` says. Inputs are at least 16px, or iPhones zoom in. Use only browser features that work in Safari. No hover-only actions.
6. **Money is whole agorot.** Convert only at the edges, with `parseShekels` and `<Money>`.
7. **Accessible.** Real buttons, links and labels, visible focus, errors tied to their field, status never shown by color alone.
8. **Few words on screen.** Short labels, no explainer paragraphs, no tiny uppercase labels. Charts are labeled bars, never lines.
9. **Say what is pretend.** Text messages, sign-in codes, bank transfers and the carrier link are simulated. Label them so.
10. **Made-up people only.** Never put real customers or real phone numbers in this repo.

## Working here

- One branch: `main`. A push to `main` runs the checks and updates staging.
- Before you push: `npm run check` (types, lint, unit tests) and `npm run e2e`.
- Several agents may work in this folder at once. Touch only the files you were given. Never run `git` writes, `npm install`, `next dev` or `next build` unless your task says so.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
