# Working on AbuLogi together

## Where things stand (Dec 25, 2026)

The foundation is in: the delivery rules, the look, the app shell, the map, and English and Arabic.

The first version of the shop, dispatch, driver, office and buyer screens is in, and you can click through them. Still missing: the feature map, people, shops and rates, carrier results and the printed manifest.

These screens are still being finished and tested. **Until this note is gone, please do not edit `src/features`.**

Good ways to start today:

- Run the app and click through it.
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
- If the checks on GitHub turn red after your push, fix that before anything else.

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
