# Anime Quest: real-time team quiz

**A live multiplayer quiz for parties and streams. The host runs the game from a control panel, players answer from
their phones, and a separate screen mode shows the board on a TV or a stream.**

**Live demo:** [gigantic536wall.github.io/anime-quest](https://gigantic536wall.github.io/anime-quest/) ·
[Русская версия](README.ru.md)

## How a game works

Two to eight teams join from their phones and pick a team in the lobby. The host opens the control panel at
`#admin`, loads a question pack and starts the game, and a TV or stream shows the `#screen` view, which displays the
board but hides answers and chat. Everything is synchronized in real time through Firebase.

The game has a warm-up and eight round types: clues that are revealed one by one for decreasing points, true or
false, the closest number, putting events in chronological order, an emoji cipher, a final round with bets, and an
"Akinator" round in which teams ask yes-or-no questions that the host or Google Gemini answers. Fun facts are shown
between questions, and there is a global chat and a team chat.

**One answer per team.** The first answer of any team member counts and cannot be changed, and teammates see it
instantly. Answers are matched against the accepted variants with tolerance for typos; anything unclear goes to the
host, who accepts or rejects it with one click.

**Full host control.** The host can start from any round or question, pause at any moment, add 15 seconds, restart a
question, edit scores by hand, and kick or ban players.

**Custom question packs.** Packs are JSON files with every question type; a script validates a pack before it is
uploaded from the host panel.

## Security

The previous version had the typical problems of a quick prototype. Version 4 fixes all of them.

| Before | After |
|---|---|
| Database open to everyone for reading and writing | `database.rules.json`: players can write only their own answer and only while the timer runs; game state and scores are host-only |
| Hardcoded host password | Firebase Authentication; host rights are stored in the database |
| Correct answers shipped in the JS bundle | Answers live in a private database branch, never in the build or the repository |
| Teams could read each other's answers | Answers and team chat are visible only to the team and the host |
| Express server with `CORS *` | No server at all: a fully static site |
| API key in the code | The Gemini key is entered in the host panel and stays in the host's browser |

All of this is verified by an end-to-end test (`npm run test:rules`) with **73 checks**, including attack attempts:
writing someone else's answer, answering after the timer, faking the author or the timestamp, switching teams in
the middle of a game and reading secrets.

## Tech stack

**Frontend:** React 19, TypeScript, Vite, Tailwind CSS. **Backend:** Firebase Realtime Database, Firebase
Authentication and security rules. **AI round:** Google Gemini API. **Testing:** Vitest and the Firebase Emulator
Suite. **CI/CD:** GitHub Actions deploying to GitHub Pages.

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

The whole game can be rehearsed without a real database. This needs
[firebase-tools](https://firebase.google.com/docs/cli) and Java 11+.

```bash
npm run emu          # Firebase emulator
npm run emu:seed     # test host, question pack and teams
npm run dev:emu      # site connected to the emulator
npm run test:rules   # end-to-end security rules test
```

## Deploy your own

Create a Firebase project, enable **Anonymous** and **Email/Password** sign-in and create the host user. In the
Realtime Database add `admins/<host UID>: true` and publish `database.rules.json`. Put the web app's `apiKey` and
`appId` into `src/config.ts`; they are public by design, and access is protected by the rules. Finally, in GitHub
set **Settings → Pages → Source** to **GitHub Actions**: every push to `main` then runs the tests, builds the site
and deploys it.

## Question packs

Packs are JSON files; `packs/example.json` shows every question type (`text`, `choice`, `number`, `order`, `clues`,
`akinator`, `bet`). Validate a pack with `npm run check-pack packs/my-pack.json`, then upload it from the host panel.
