# Working on AbuLogi together

## Where things stand (Dec 25, 2026)

The foundation is in: the delivery rules, the look, the app shell, the map, and English and Arabic.

Every screen is in, and you can edit any of them. AbuLogi is a logistics company's own admin tool first: dispatch and the owner. Shops, drivers and buyers have simple pages that feed it. Before adding a feature, ask whether it helps move a parcel. See the last section of `docs/additions.md`.

Both of us push to `main`, so run `git pull --rebase origin main` before you start and again before you push.

Good ways to start today:

- Run the app and click through it. Start with **Feature map** and its "Questions to settle".
- Read the spec.
- Check the Arabic wording in `src/i18n/shared.ts` and `src/components/strings.ts`.
- Try https://abulogi.vercel.app on real phones.
- Open an issue with what you find or want changed.

## Start here

1. Ask Suphian to add your GitHub account to the repo, so you can push.
2. Follow "Run it" in the [README](README.md).
3. Read [AGENTS.md](AGENTS.md). If you use a coding agent, it should read that file before anything else. Claude Code and Codex pick it up by themselves.

You could give your agent this:

> Read AGENTS.md, docs/spec.md, docs/additions.md and docs/design.md. Run the app and click through it as a shop, a dispatcher, a driver and the office. Then tell me what you would work on first, and wait for my answer before you change anything.

## How we share the code

- There is one branch, `main`. Every push to it updates https://abulogi.vercel.app within a few minutes.
- Pull before you start and again before you push: `git pull --rebase`.
- Make small commits that do one thing. Never force-push.
- Run `npm run check` before every push. Run `npm run e2e` when you changed a screen or a rule. The first time, run `npx playwright install chromium webkit`.
- The site only updates when `npm run check` passes. If it fails, https://abulogi.vercel.app keeps the last working version, so fix that before anything else.
- Colors go in `src/ui/theme.css`, never in a page. A test checks this. The sign-in color is `--color-welcome`.

## Staying out of each other's way

Say what you are taking in a GitHub issue before you start. One area is a good size: `src/features/shop`, `dispatch`, `driver`, `office`, `buyer`, `messages` or `feature-map`.

These files affect every area, so agree on a change first:

- `src/domain/types.ts` and `src/domain/api.ts`
- `src/ui/types.ts` and `src/ui/theme.css`
- `docs/design.md`

## Agreeing on features

Open **Feature map** in the app. It lists every feature as Works, Simulated or Later. **Discuss** opens a GitHub issue with the feature filled in.

## Keep out of the repo

This repo is public. No passwords, keys, real customers, real phone numbers or real addresses.
