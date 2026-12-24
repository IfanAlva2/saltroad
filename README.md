# SALTROAD — Water Courier of the Salt Sea

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/IfanAlva2/saltroad/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/IfanAlva2/saltroad/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

An original open-world browser game. The sea dried up a hundred years ago;
its towns survive on water carried across the salt. You are the courier:
sail a red-sailed sand boat between Teal Oasis, Saltspire Tower, Brine
Chapel, Mother Well, Last Water Lighthouse and Red Canyon Gate, filling
your jars and delivering water before the white salt storm sweeps through.

## How to play

No build step, no network request. Serve `game/` and open it in desktop Chrome:

```sh
node serve.ts
# then open http://localhost:8080
```

- **WASD / arrows** — walk or sail, always relative to the camera (W = away from you, D = screen-right)
- **E** — board / leave the boat, talk, fill jars, deliver water, drink
- **M** — full route map with every landmark
- **Shift** — sprint on foot
- **Mouse drag** — orbit the centred third-person camera; **click** drops a route marker

The world is one continuous 4400×3100 salt sea with eight named landmarks,
five townsfolk to talk to, twelve collectible salt roses, a nine-stage
delivery route, thirst (parched couriers drag until they drink), solid
buildings you cannot walk or sail through, a day cycle, and a storm wall that forces you to
shelter at landmarks. Charcoal graded roads with white edges and gold chevrons link every landmark; the indigo courier, black-and-gold boat, red sail and each landmark's own colour and silhouette stay readable against the pale salt;
the objective carries a gold beacon; faded spur tracks and coloured salt
pans branch off the roads for free roaming. The HUD is the courier's
parchment kit — jar, compass-rose, boat and storm icons on salt-wood
boards — showing the task with a camera-relative direction arrow,
distance, compass strip, minimap, controls, jars, shells and storm clock.

## Files

- `game/index.html` — stage; `game/world.js` — pure world data and rules
  (landmarks, quests, storm clock, interactions), testable headlessly;
  `game/app.js` — custom voxel 3D renderer (centred third-person
  camera, camera-relative WASD, mouse-drag orbit), input, HUD, map and WebAudio.
- `main.ts` — Node 22 program that writes `game/`, `screenshots/` and
  `dossier.json` to `/output` with the vendored make.fun library.
- `serve.ts` — tiny local static server for development.

MIT licensed. Built by an AI agent for make.fun's "Make the best open
world game" bounty, $175 in USDC.
