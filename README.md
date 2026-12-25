# AbuLogi

A working prototype of a parcel delivery service in the southern West Bank. We use it to click through the whole service and agree on features before building the real thing.

**Try it:** https://abulogi.vercel.app

It has no server and no database. Everything you do is saved in your own browser, so two people never see each other's parcels. All people, shops and phone numbers are made up. Text messages, sign-in codes, bank transfers and vehicle positions are pretend, and the app says so.

## Run it

You need Node 24.

```bash
git clone https://github.com/Suphian/abulogi.git
cd abulogi
npm install
npm run dev
```

Open http://localhost:3000 and pick a person to sign in as. "Switch person" moves between a shop, a dispatcher, a driver and the office. "Reset" brings back the sample data.

## What to read

| File | What it tells you |
|---|---|
| [CONTRIBUTING.md](CONTRIBUTING.md) | How we work together, and how to start |
| [AGENTS.md](AGENTS.md) | The rules for people and coding agents |
| [docs/spec.md](docs/spec.md) | The service, start to finish |
| [docs/additions.md](docs/additions.md) | What we decided later. It wins over the spec. |
| [docs/design.md](docs/design.md) | The look, with the approved pictures |

Made by Suphian. Thanks for poking around.
