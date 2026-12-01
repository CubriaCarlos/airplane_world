# Tiny Skies

A chill 3D airplane exploration game inspired by *Super Mario Galaxy*'s tiny worlds. Fly freely between 11 living miniature planets and a wandering space whale, weave through puffy clouds, perform barrel rolls, draw with sky-writing smoke, deliver cozy Sky Mail, and snap vintage postcards.

## How to Play

- **Option 1 (simplest):** Double-click `index.html` to open it directly in your browser.
- **Option 2 (local server):**
  ```powershell
  python -m http.server 8000
  ```
  Then open `http://localhost:8000`.

## Controls

| Key / Input | Action |
|---|---|
| `W` / `↑` | Climb (nose up) |
| `S` / `↓` | Dive (nose down) |
| `A` / `←` and `D` / `→` | Turn left / right |
| `Q` / `E` | Barrel roll left / right (corkscrews your ribbon trail!) |
| Hold Left Mouse / Touch | Steer toward pointer |
| `Shift` | Boost speed |
| `Space` / `Ctrl` | Slow cruise |
| `V` | Swap aircraft (`Classic Prop`, `Paper Airplane`, `Vintage Biplane`, `Sunny Seaplane`) |
| `C` | Cycle unlocked paint jobs (unlock more via Sky Mail!) |
| `B` | Toggle Sky-Writing smoke (draw shapes around planets) |
| `M` | Cycle Sky Mood (`Dreamy Dusk`, `Cotton-Candy Sunrise`, `Golden Sunset`, `Starry Midnight`, `Auto Cycle`) |
| `K` (or `Enter` in Photo Mode) | Snap & download a vintage Postcard (also saved to Journal Scrapbook) |
| `F` | Toggle Autopilot cruise to next world |
| `T` | Cycle ribbon trail color (`rainbow`, `sunset`, `white`, `gold`) |
| `J` | Open / close Sky Journal & Postcard Scrapbook |
| `H` | Toggle controls help |
| `N` | Mute / unmute sound |
| `P` | Toggle Photo mode (hide UI) |
| `Esc` | Pause / unpause |

Release the steering keys near a planet and the airplane automatically settles into a relaxing orbit around it. Hold **`W`** to climb out and fly to another world.

## Features

- **11 Tiny Living Worlds:**
  1. **Verdant Hollow** — spinning windmills, wandering sheep, a circling 4-car ring train, and a flock of birds.
  2. **Azura** — animated ocean waves (fly low to kick up a sparkling water wake!), a sweeping lighthouse beam, sailboats, and breaching whales.
  3. **Dunehold** — golden dunes, pyramids, an oasis, drifting hot-air balloons, a dust devil, and a camel caravan.
  4. **Glacia** — snowy pines, igloos, waddling penguins, falling snow, and a dancing polar aurora.
  5. **Ember** — glowing lava seas and a grumpy volcano that erupts fireworks every few seconds.
  6. **Sporeling** — breathing glowing mushrooms, drifting spores, and floating jellyfish.
  7. **Halo** — a banded gas giant with icy rings, hundreds of orbiting rock chunks, and a tiny moon.
  8. **Little Rose** — a miniature world with one huge tree, a swing, a rose under glass, paper lanterns, and fireflies.
  9. **Sakura** — cherry blossom trees shedding drifting pink petals, a glowing 3-tier pagoda, red torii gates, and a circling paper dragon.
  10. **Clockwork** — giant spinning brass gears, a ticking bell tower with a swinging pendulum, and floating cog-islands.
  11. **Cloud Archipelago** — balloon-suspended floating sky-islands with rope bridges, an open starry center you can fly straight through, and space waterfalls pouring into the stars.
- **Momo the Space Whale** swimming along a sky route between planets.
- **Playful Clouds:** Flying through clouds wraps you in soft fog, scatters rainbow mist, and pops out tiny glowing winged cloud sprites.
- **Zero-Pressure Sky Mail:** Fly through glowing floating envelopes orbiting planets and glide past the marked (`✉`) destination world to deliver letters and unlock new airplane paint jobs.
- **Per-Planet Musical Layers & Sky Moods:** Each world fades in its own gentle procedural instrument layer, and switching sky moods updates sunset/midnight lighting and cozy glowing windows.

## URL Debug Parameters

Append query parameters to `index.html` for quick jumps or screenshots:
- `?autostart=1` — skip the title screen.
- `?autopilot=1` — start with autopilot engaged.
- `?warp=0..10` or `?warp=whale` — start orbiting planet `0–10` or near Momo.
- `?plane=0..3` — choose starting aircraft (`0` Prop, `1` Paper, `2` Biplane, `3` Seaplane).
- `?mood=0..4` — choose Sky Mood (`0` Dusk, `1` Sunrise, `2` Sunset, `3` Midnight, `4` Auto).
- `?skywrite=1` — enable sky-writing smoke at start.
- `?roll=1` — perform a barrel roll near the end of pre-simulation.
- `?time=12` — pre-simulate `12` seconds before the first render.
- `?cam=orbit` — slow cinematic orbit camera around the nearest planet.
