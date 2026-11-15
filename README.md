# 🎌 Anime Quest: real-time team quiz

A live multiplayer quiz for parties and streams. The host runs the game from a control panel, players answer from their phones, and a separate screen mode shows the board on a TV or stream.

**[▶ Live demo](https://gigantic536wall.github.io/anime-quest/)** · [Русская версия](README.ru.md)

<!-- TODO: screenshots / GIF: player screen, host panel, TV screen -->

## Features

- **2–8 teams** playing from their phones, all synced in real time through Firebase
- **3 views**: player (phone), host control panel (`#admin`) and TV/stream screen (`#screen`) that hides answers and chat
- **8 round types** + warm-up: clues with decreasing points, true/false, closest number, timeline ordering, emoji cipher, final with bets, and an **AI "Akinator" round** powered by Google Gemini
- **Full host control**: start from any round or question, pause, +15 seconds, restart a question, manual score edits, kick and ban
- **Smart answer checking**: answers are matched with typo tolerance; anything unclear goes to the host for a ✓/✗ review
- **One answer per team**: the first answer counts, and teammates see it instantly
- **Global and team chat**, fun facts between questions
- **Custom question packs** in JSON with a validation script

## Security

The previous version had the typical issues of a quick prototype. Version 4 fixes all of them:

| Before | After |
|---|---|
| Database open to everyone for reading and writing | `database.rules.json`: players can write only their own answer and only while the timer runs; game state and scores are host-only |
| Hardcoded host password | Firebase Authentication; host rights stored in the database |
| Correct answers shipped in the JS bundle | Answers live in a private database branch, never in the build or the repository |
| Teams could read each other's answers | Answers and team chat are visible only to the team and the host |
| Express server with `CORS *` | No server at all: fully static site |
| API key in the code | The Gemini key is entered in the host panel and stays in the host's browser |

All of this is verified by an end-to-end test (`npm run test:rules`) with **73 checks**, including attack attempts: writing someone else's answer, answering after the timer, faking the author or timestamp, switching teams mid-game, reading secrets.

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS
- **Backend:** Firebase Realtime Database, Firebase Authentication, security rules
- **AI:** Google Gemini API
- **Testing:** Vitest, Firebase Emulator Suite
- **CI/CD:** GitHub Actions → GitHub Pages

## Project structure

```
src/
  admin/    host panel: game engine, controls, answer review, Gemini integration
  player/   player screen and answer inputs
  ui/       shared components: scoreboard, chat
  lib/      scoring, game state, text matching, pack validation (+ unit tests)
scripts/    pack checker, emulator seeding, security rules test
packs/      question packs (only example.json is public)
database.rules.json   Firebase security rules
```

## Run locally

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests
npm run build
```

Rehearse the whole game without a real database (needs [firebase-tools](https://firebase.google.com/docs/cli) and Java 11+):

```bash
npm run emu          # Firebase emulator
npm run emu:seed     # test host, question pack and teams
npm run dev:emu      # site connected to the emulator
npm run test:rules   # end-to-end security rules test
```

## Deploy your own

1. Create a Firebase project, enable **Anonymous** and **Email/Password** sign-in, and create the host user.
2. In Realtime Database, add `admins/<host UID>: true` and publish `database.rules.json`.
3. Put your web app's `apiKey` and `appId` into `src/config.ts` (they are public by design; access is protected by the rules).
4. In GitHub: **Settings → Pages → Source: GitHub Actions**. Every push to `main` runs the tests, builds the site and deploys it.

## Question packs

Packs are JSON files; see `packs/example.json` for every question type (`text`, `choice`, `number`, `order`, `clues`, `akinator`, `bet`). Validate a pack with `npm run check-pack packs/my-pack.json`, then upload it from the host panel.
