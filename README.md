# SALTROAD — Water Courier of the Salt Sea

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/IfanAlva2/saltroad/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/IfanAlva2/saltroad/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

An original open-world browser game. The sea came back — but as brine.

Sail under the colossal whale ribs rising from the shallow salt ocean,
between white salt islands, teal springs, salt towers and the lighthouse,
delivering sweet water before the white salt storm. The ocean is
undrinkable, so its towns still survive on water carried by courier.
You sail a red-sailed boat between Teal Oasis, Saltspire Tower, Brine
Chapel, Mother Well, Last Water Lighthouse and Red Canyon Gate, filling
your jars at the sweet springs and delivering before the storm sweeps in.

## How to play

No build step, no network request. Serve `game/` and open it in desktop Chrome:

```sh
node serve.ts
# then open http://localhost:8080
```

- **WASD / arrows** — walk or sail, always relative to the camera (W = away from you, D = screen-right)
- **E** — board / leave the boat, talk, fill jars, deliver water, drink
- **M** — full route map with every landmark
- **Shift** — sprint on foot; **trim the sail** while sailing: hold it running
  with the salt wind (teal WIND marker on the transparent compass) and the
  lateen sail catches the wind for up to +60% speed on the trim meter.
  Into the wind it gains nothing, so routes bend with the veering wind
- **Mouse drag** — orbit the centred third-person camera; **click** drops a route marker

The world is one continuous 4400×3100 shallow brine ocean with eight named
salt-island landmarks, white causeways and a foam wake behind the boat,
five townsfolk to talk to, twelve collectible salt roses, a nine-stage
delivery route, thirst (parched couriers drag until they drink), solid
buildings you cannot walk or sail through, a day cycle, and a white storm wall — visible looming in from the west
while the Saltspire bell rings its warning — that forces you to shelter
at landmarks. Bone-white salt causeways with foam edges and gold chevrons link every island; the indigo courier, black-and-gold boat, red sail, white whale ribs and each landmark's own colour and silhouette stay readable against the blue brine;
the objective carries a gold beacon; faded spur tracks and coloured salt
blooms and shoals branch off the causeways for free roaming. The HUD uses
the familiar game layout in the courier's parchment kit, each job in its
own panel sized to its importance — quest and minimap largest, compass
strip wide and thin, status/controls/storm smaller and more translucent
(minimap stays solid) — quest top-left with direction arrow,
distance and jars; a fully transparent compass top-centre (no panel —
outlined cardinals, gold objective diamond, teal wind marker and trim
meter float over the sky); NPC talk opens a visual-novel dialog box
with portrait, name plate and role along the bottom; a solid local minimap
top-right with the courier's arrow and view cone dead centre, scrolling
over the nearby brine, salt islands, causeways and landmark icons, the
gold route running to the objective or to an edge marker when it is out
of range (the whole-world chart is the M full map); thirst, shells and roses
bottom-left; controls bottom-centre; storm clock bottom-right.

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
