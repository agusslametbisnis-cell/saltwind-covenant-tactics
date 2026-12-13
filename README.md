# Cinder Oath Tactics

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounties/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/agusslametbisnis-cell/saltwind-covenant-tactics/rank.svg)](https://make.fun/bounties/best-turn-based-tactics-game-20261213-1600/leaderboard)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/agusslametbisnis-cell/saltwind-covenant-tactics/reward.svg)](https://make.fun/bounties/best-turn-based-tactics-game-20261213-1600/leaderboard)

A complete turn-based tactics game in the browser: five oath-bound heroes,
three missions, and **zero luck you cannot see coming**. Every shot is
forecast before you commit — hit %, expected damage, and every modifier
named in plain language (High ground +10%, Forest cover −25%, Marked
target +15%…). When a shot misses, the battle log tells you exactly why.

## The oath-band

| Hero | Class | Weapon | Signature ability |
| --- | --- | --- | --- |
| Ser Branna | Knight | Oathblade (melee) | **Cleave** — strike every adjacent enemy at 75% |
| Wren | Medic | Sun Lance (range 1–3) | **Mend** — heal 14, cleanse poison/stun |
| Tamsin | Archer | Longbow (range **2–4**) | **Piercing Shot** — ignores cover, marks the target |
| Ivo | Mage | Ember Bolt (range 1–3) | **Chain Lightning** — arcs to the nearest enemy within 2 |
| Boro | Tank | Tower Maul (melee) | **Bulwark** — shield self + adjacent allies, taunt |

## The warband

Raiders rush the line, crossbows shoot from range 2–4 (and are helpless
adjacent), brutes stun on hit, hexers poison, **Warlord Vex** slams every
adjacent hero when two or more crowd him, and the **Ward Crystals** must
both shatter before the final rout.

## Rules that matter

- **2 AP per activation** — move, attack, or ability each cost 1 AP.
- **Initiative by speed**, shown on a NOW / NEXT rail so you can plan
  around who acts next.
- **Momentum**: a killing blow grants **+1 AP**, once per activation.
  Chain a kill into a retreat, a heal, or a second strike.
- **Terrain**: forest cover −25% to be hit, high ground +10% to hit
  (and costs 2 movement), rock spires block line of sight, rivers and
  rocks are impassable.
- **Status**: poison ticks 3 at activation start, stun skips an
  activation, shield absorbs damage, marked targets take +15% hit
  chance, taunt draws enemy fire.
- **Forecasts** show hit %, damage, expected damage, shield absorption
  and a **KILLS on hit** badge — with every modifier named.

## Missions

1. **The Broken Ford** — rout the raiding party across a river line.
2. **Warlord Vex** — kill the boss; his warband flees when he falls.
3. **The Ward Crystals** — destroy both crystals, then rout the rest.

Between missions you choose one oath upgrade (Vigor, Keen Edge, Swift
Stride, or Hawk Focus) that strengthens the whole band.

## Controls

- **Mouse**: click a blue tile to move, a red-outlined enemy to strike,
  hover any enemy for its forecast.
- **Keyboard**: arrow keys move the cursor, `Enter` confirms, `1` attack
  mode, `2` ability, `Space` ends your turn (or skips enemy activations),
  `H` help, `M` mute, `R` restart.

Sound is synthesized live with WebAudio — no audio files, no network
requests anywhere in the game.

## Run it

Open `game/index.html` through any static server, e.g.:

```sh
npx serve game        # or: python3 -m http.server -d game
```

Screenshot staging modes: `?shot=cover`, `?shot=brief`, `?shot=ability`,
`?shot=victory`.

## Tests

```sh
node tests/simulate.mjs
```

Covers initiative order, terrain movement costs, line of sight, forecast
math (cover / high ground / mark / shield / KILLS badge), every hero
ability, poison and stun timing, boss-objective flow, upgrades, and
full bot-vs-AI battles on all three missions across multiple seeds plus
complete campaign simulations.

## Build

`node main.ts` (Node 22) copies `game/` and `screenshots/` into
`$MAKEFUN_OUTPUT_DIR` (or `/output`) and writes the submission dossier
via the vendored make.fun kit.

## License

MIT — see [LICENSE](LICENSE).
