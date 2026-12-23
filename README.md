# neon-harbor-kart-gp

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/davebunani/neon-harbor-kart-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/davebunani/neon-harbor-kart-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Neon Harbor Kart GP** — a three-lap kart race around a neon harbor at
night. Start on the grid against five rival karts (Capt. Volt, Mira Tide,
Juniper, Old Brass and Pip), thread the quay straight, lighthouse hairpin
and container chicane, grab glowing ? item boxes for a TURBO burst, a
SHIELD bubble or an EMP blast that stuns nearby rivals, and hit the teal
boost pads to slingshot past the pack. Live position, lap counter, race
timer, speedometer, item slot and a harbor minimap keep the whole race
readable at a glance; cross the checkered finish first to take the trophy.

- Complete kart racer: title screen, starting grid with countdown, three
  laps with lap banners and a final-lap call, item pickups, boost pads,
  off-road slowdown, kart collisions, rubber-banded AI rivals, and a
  finish podium with full standings and times.
- Keyboard and mouse: WASD / arrow keys drive, SPACE uses your item,
  mouse-hold is gas + steer, M mutes, Enter starts/restarts.
- Pure static files, no network, no libraries; all art is canvas-drawn
  (moonlit water, container stacks, a sweeping lighthouse beam) and every
  sound — engine hum, countdown, item chime, boost, EMP zap, fanfare — is
  synthesized with WebAudio.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser.

## Build the dossier

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed. Built for the make.fun "Make the best kart racer game" bounty.
