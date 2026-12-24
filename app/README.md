# NEON DISTRICT 2.0 — THE CITY NEVER SLEEPS

A single-player, open-world city sandbox built with **Three.js**, **Rapier** physics, **TypeScript** and **Vite**.
No backend. Everything (city, traffic, pedestrians, missions, story, economy, save) runs in the browser.

> Built from scratch in this workspace — no earlier NEON DISTRICT prototype existed here, so there was nothing to migrate or back up. The original A Little Beyond Time project is untouched.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
```

The production build in `dist/` is a static site: any static host works (GitHub Pages, Netlify, a local file server).

## Controls

| Key | Action |
| --- | --- |
| `W A S D` / arrows | Move (on foot) · throttle & steer (in a vehicle) |
| `Shift` | Sprint |
| `Space` | Jump (on foot) · brake (driving) |
| `C` / `Ctrl` | Crouch |
| `V` | Toggle first-person / third-person |
| Mouse | Look (click the canvas to capture the pointer) |
| `F` | Interact — enter/exit a vehicle, talk, use garage/dealership/apartment |
| `P` | Smartphone (missions, map, journal, bank, profile) |
| `Esc` | Pause menu |

## What is in the build

- **City**: 8×8 block procedural grid (480 m × 480 m), 10 named districts with distinct palettes, building heights, density, traffic and NPC counts, neon banding, sidewalks, lane markings, street lights, district signs, landmarks (Hale Tower, The Arcade, Terminal One…). Streamed in 16 chunks of 120 m: visual chunks toggle and physics colliders are added/removed with distance.
- **Player**: Rapier kinematic character controller — walk, sprint, jump, crouch, first/third person camera, mouse sensitivity.
- **Vehicles**: three data-driven vehicles (Vortex GT sports, Meridian sedan, Hauler 4x4 truck) sharing one physics model (engine force, lateral grip, speed-scaled steering, brakes, drag, fuel, condition/damage, repair at the garage). Enter/exit, ownership, dealership, paint colour.
- **Traffic AI**: pooled lane-following cars with spacing, distance-based simulation.
- **Pedestrians**: pooled NPCs walking sidewalk lines, distance-based activation.
- **Story**: 23-mission campaign across 5 chapters (data-driven), with briefings, dialogue, objectives, GPS beacon, timers, choices that change relationships and flags, rewards (cash + XP), level ups, three endings (New Dawn / City of Power / The Quiet Exit) resolved from those choices.
- **Side missions**: 3 repeatable jobs (taxi, delivery, night cruise).
- **Economy**: cash, bank, XP/levels, vehicle purchases, garage repair, apartment rest, phone bank transfer.
- **Save**: IndexedDB with 4 slots (3 manual + autosave), versioned schema (v3) with migration, export/import JSON, autosave every 30 s and after missions.
- **Phone / map / journal**: canvas world map with districts, objective and player marker; minimap; journal with chapter, characters, relationships, notes and ending.
- **Weather & time**: day/night cycle, clear / cloudy / rain / fog with fog density transitions and rain particles; sun, hemisphere and ambient lighting respond to time.
- **Audio**: WebAudio ambience, engine tone, rain channel, UI click, volume/mute in settings.

## Architecture

```
neon-district/
  index.html                 UI markup (HUD, menus, phone, shop, dialogue)
  src/
    main.ts                  boot, game loop, wiring, interactions, missions glue
    styles.css               all UI styling
    core/input.ts            keyboard / mouse / pointer lock
    data/districts.ts        10 district definitions + lookup
    data/vehicles.ts         3 vehicle definitions
    data/missions.ts         23 main missions + 3 side missions (data-driven)
    data/story.ts            characters, endings, journal notes
    game/state.ts            GameState, defaults, XP/level helpers, migration
    world/city.ts            procedural city, chunks, colliders, streaming
    world/environment.ts     day/night, weather, fog, rain
    player/player.ts         character controller + camera
    vehicles/vehicle.ts      physics car (shared by all vehicles)
    vehicles/traffic.ts      traffic AI
    ai/pedestrians.ts        pedestrian AI
    missions/missionSystem.ts objective tracking, timers, fail/complete
    save/save.ts             IndexedDB slots, export/import
    audio/audio.ts           WebAudio ambience/engine/rain
    ui/ui.ts                 HUD, screens, dialogue, phone, map, shop
```

Adding a vehicle = one entry in `src/data/vehicles.ts`. Adding a mission = one entry in `src/data/missions.ts`.
Adding a district = one entry in `src/data/districts.ts` (the generator picks palette, heights, density from it).

## Known limitations

See `docs/FEATURE_REPORT.md` for the honest feature-by-feature status, including what was not built
(interiors, police/wanted system, cinematics, desktop packaging, full audio set, richer NPC behaviours).
