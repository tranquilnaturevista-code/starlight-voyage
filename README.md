[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/tranquilnaturevista-code/starlight-voyage/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/tranquilnaturevista-code/starlight-voyage/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# Starlight Voyage — Chart the Meridian System

A complete 2D space exploration game: fly a survey ship across the Meridian
star system, scan all eight of its worlds — jungle Virelia, ocean Thalassa
Prime, lava Cinderfall, ice Glaciem, desert Khar Dune, gas giant Zephyrus,
iron Ferrum, crystal Nereid — trade ore, crystal and bio-samples at stations,
recover derelict probes, dodge the asteroid belt, mind your fuel, and dock
back at Port Meridian to complete the Grand Survey.

**Entry for the [make.fun bounty "Make the best space exploration game"](https://make.fun/bounty/best-space-exploration-game-20261204-1200)** ($175, 50 places, closes 2026-12-07 12:00 UTC).

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and open http://localhost:8080). No network, no install, no build step.

- **Fly:** WASD or arrow keys to thrust (the ship has inertia — tap to nudge, hold to burn). **Or click** a world, a station, or any point in space and the autopilot flies you there.
- **Scan:** fly close to a world and hold still inside its dashed ring — the scan takes 4 seconds and charts the world, paying data plus its ore, crystal or bio haul. The discovery log (right) records everything you find.
- **Trade:** dock at a station with **E** (or click it). Sell cargo for credits, buy fuel, repair your hull. Undock with **E** or the button.
- **Survive:** asteroids cost 12 hull a hit, the sun's corona burns, and thrust drinks fuel. Run dry and you drift — 15 seconds to a rescue window, then the run ends stranded.
- **Win:** chart all 8 worlds, then dock at Port Meridian. **Lose:** hull 0, or stranded out of fuel.
- **Pause:** **P**. **Mute:** **M**. Best score is kept in your browser.

## The loop

Launch from Port Meridian → fly to the nearest uncharted world → hold the scan ring → bank the data and cargo → sell at a station when the hold is full or the tanks run low → repeat until all 8 worlds are charted → fly home to Port Meridian.

## Screenshots

`shots.json` lists the four staged scenes; `node starlight-shots.mjs` (in `~/workspace/makefun/`) re-takes them in headless Chromium from the game's own `?shot=` scenes — real renders of the game's code, never edited:

1. `1-cover.jpg` — mid-flight, first scan under way
2. `2-station.jpg` — docked at Port Meridian, trade terminal open
3. `3-survey.jpg` — deep in the run, six worlds charted
4. `4-end.jpg` — the Grand Survey complete

## Files

- `game/index.html` + `game/src/*.js` — the game (canvas 2D, no libraries, no network)
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` with the kit's `buildDossier`
- `vendor/makefun-game.ts` — the kit's library, unchanged
- `screenshots/` — the four screenshots above
- `serve.ts` — tiny static server for local play-testing
