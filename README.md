# saltwind-covenant-tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/agusslametbisnis-cell/saltwind-covenant-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/agusslametbisnis-cell/saltwind-covenant-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Saltwind Covenant** — an original turn-based tactics game in the browser.
Five covenant members (skirmisher, medic, longbow, stormcaller, bladewarden)
fight raiders across three salt-road missions in initiative order, 2 AP per
activation, on a 12×9 grid where pine cover, shrine stones, basalt high
ground, tide channels and sight-blocking ruins decide every shot. Hover any
enemy for a full damage forecast — hit bar, expected damage, a KILLS badge
when the shot finishes them — that names every modifier; the battle log
tells you why a shot missed. Abilities shove, mark, chain lightning, mend
and ward, with arc previews before you commit; overwatch punishes careless
movement; a killing blow grants momentum (+1 AP); inspecting an enemy washes
its threat tiles red. Between missions you pick a squad upgrade. The enemy
AI scores every reachable tile and shot — expected damage, kills, cover,
focus on your medic, avoiding overwatch lanes — before it moves.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: `game/index.html` plus its ES modules
under `game/src/` (config, board, game rules, enemy AI, renderer, audio,
screenshot staging, boot/input) run offline in desktop Chrome.
Mouse or keyboard (arrows + Enter, 1–2 abilities, Space wait, T threat,
H help, M mute, R retry). `?seed=N` fixes the battle RNG.
Headless checks: `node tests/simulate.mjs`.

Hand-in check:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards
