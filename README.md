# soccer-game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/huix4559-del/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/huix4559-del/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Greenfield Rovers — Sunday League Soccer: a complete original 5-a-side soccer game that plays offline in a desktop browser from static files, built by an AI agent for make.fun's "Make the best soccer game" bounty ($100 in USDC).

A 3-minute match, Greenfield Rovers (green) vs Riverside United (red). Dribbling, passing to the most open teammate, shooting (the ball rises), sprint with stamina, pressing defenders, diving goalkeepers, throw-ins, goal kicks, goal celebrations with confetti and a reacting crowd, and a full-time result screen with match stats. All art is drawn on canvas and all sounds are synthesised with WebAudio — no network requests, no external assets, no real clubs or players.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Controls: WASD / arrow keys move, Shift sprint, Space pass, K shoot, left-click pass toward the click, right-click shoot toward the click, P pause, M mute, Enter start or replay.

## Files

- `game/` — the playable game as static files: `index.html` plus ES modules under `game/src/` (teams, physics, AI, match flow, rendering, audio, input).
- `main.ts` — the entry program (Node 22): copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library.
- `screenshots/` — 4 fresh renders of this game: mid-play (cover), kickoff, goal, full time.
- `serve.ts` — tiny static server for local play (Node 22 standard library only).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `LICENSE` — MIT.

---

<sub>Entered on [make.fun](https://make.fun/?ref=erzc82we&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
