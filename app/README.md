# NEON DISTRICT 2.0

The city never sleeps. An open-world city sandbox built with Three.js, Rapier and Vite.

## Run it

```bash
npm install
npm run dev        # dev server with hot reload
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
```

Open the printed URL. Click **NEW GAME**.

## Controls

| Key | Action |
| --- | --- |
| `W A S D` | move / drive |
| `Shift` | sprint · `Space` jump (handbrake in a car) |
| `Page Up` / `Page Down` | jetpack up / down |
| `F` or `E` | enter / exit vehicle |
| `1` / `2` | pistol / rifle — **click** fires |
| `C` | camera: chase ⇄ rear view (auto-rear while reversing) |
| `M` | full-screen map (pauses) |
| `R` | radio station (3 synths + off) |
| `Tab` | phone · `Esc` menu · `F3` perf overlay |

Every one of these also has a clickable button in the **action bar** on the right.


**F3** — performance overlay (FPS, frame time, draw calls)

| Key | Action |
|-----|--------|
| WASD | walk / drive |
| Mouse | look — click the canvas to capture the pointer, Esc to release |
| Shift | sprint |
| Space | jump |
| F | enter / exit the nearest car |
| Click ground | walk to that spot · click a car to walk to it and get in |
| Tab / toolbar | phone (map, jobs, profile, settings) |
| M | mute audio |
| Esc | pause menu / release mouse |
| Toolbar (bottom-left) | PHONE · MAP · SOUND · MENU — clickable without the keyboard |

## Project layout

```
src/
  main.ts                 bootstrap + game loop
  config.ts               tunables (physics, city, presets)
  core/input.ts           keyboard, mouse, pointer lock
  core/save.ts            versioned save slots (localStorage)
  physics/PhysicsWorldManager.ts   fixed timestep, tiers, sleeping, unload/respawn
  physics/ChunkStreamer.ts         static collider streaming
  world/city.ts           procedural city (buildings, roads, props)
  world/sky.ts            day/night + weather (clear / cloudy / rain / fog)
  vehicles/vehicles.ts    data-driven vehicle types + mesh factory
  ai/pedestrians.ts       sidewalk walkers
  missions/missions.ts    data-driven mission definitions + manager
  ui/hud.ts               HUD, minimap, prompts, toasts
  ui/phone.ts             phone: map, jobs, profile, settings
  audio/audio.ts          synthesised ambience, engine, chimes
```

## Adding content

- **A mission**: append an entry to `MISSIONS` in `src/missions/missions.ts`
  (`kind: 'go' | 'drive' | 'car'`, target `x/z/r`, reward). The phone job list,
  HUD objective, marker and save state pick it up automatically.
- **A vehicle type**: add an entry to `VEHICLE_TYPES` in `src/vehicles/vehicles.ts`
  (mass, top speed, accel, steer rate, collider box, colours).

## Status

See `docs/FEATURE-STATUS.md` — it lists what is implemented and what is not.

## Accessibility & interaction

- On-screen **toolbar** (bottom-left): PHONE, MAP, SOUND, MENU — the mouse stays free until you click the canvas, so the UI is always clickable.
- Click a **pedestrian** to hear a line of dialogue, click a **car** to walk to it and get in, click the **ground** to walk there.
- All key actions also have keys: Tab (phone), M (sound), Esc (pause).
