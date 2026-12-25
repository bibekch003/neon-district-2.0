# NEON DISTRICT 2.0 — feature status

Honest checklist for this build. "Done" = implemented and exercised by the
headless browser test; "not done" = not in this delivery.

## Done and tested

| System | Status |
|---|---|
| Three.js rendering, city, day/night | done (carried over + sky system) |
| Rapier physics, chunk streaming, distance tiers | done |
| Player: walk, sprint, jump, third-person camera | done |
| Vehicles: enter/exit, drive, 3 types (sedan / sports / suv) | done |
| AI traffic, pedestrians | done |
| HUD: money, objective, minimap, speedometer, prompts, toast | done |
| Mission framework (data driven) + 5 story missions + 3 side jobs | done |
| Phone: map, job list, profile, settings | done |
| Save / load (localStorage, versioned, export/import) | done |
| Weather: clear / cloudy / rain / fog | done |
| Audio: ambience, engine, rain, chimes, mute (M) | done |
| Graphics presets (performance / balanced / ultra) | done (pixel ratio) |
| XP / level tracking | done (basic) |
| Vite production build | done — `npm run build`, tested in headless Chrome |

## Partial

| System | What exists |
|---|---|
| City | one 5x5-block district. The district definitions from the brief (10 districts) are not built. |
| Missions | 8 of the 23 story missions (Chapter 1 only). Chapter 1 has 5 playable; the other chapters are not written. |
| Endings | no branching endings yet — story state (`flags`, `relations`) exists in the save schema but nothing drives it. |
| Buildings / interiors | no enterable interiors. |
| Police / wanted | not implemented. |
| NPC AI | pedestrians loop around blocks; no routines, dialogue, traffic lights. |
| Inventory / shops / economy | money + mission rewards only; no shops, no inventory UI. |

## Not done

- 10 districts, 23-mission campaign, 3 endings, cinematic system
- Character customisation, first-person camera, crouch
- Vehicle damage, fuel, dealership, garage, customisation
- Tauri / Electron desktop build, SQLite persistence
- LOD, instanced rendering, post-processing, shadows
- Controller support, objective failure states, checkpoints
- Dialogue / voice, NPC routines, police dispatch

## Performance

Headless (software WebGL, ~5 fps) is not representative. No profile has been
taken on real hardware yet. The physics tier numbers from the test run:
near 1 / mid 7 / far 16 with 16 bodies unloaded and 6 chunks loaded.

## Visual pass (v2.1)

- ACES filmic tone mapping, PCF soft shadows from a player-following sun, sky gradient background, stars at night.
- Cars gained windscreens and cast shadows; buildings and trees cast shadows; ground receives them.
- On-screen toolbar (phone / map / sound / menu); pointer capture is opt-in so UI stays clickable.
- Click pedestrians for a line of dialogue.

## Detail pass (v2.2)

- Crosswalks at every intersection (one instanced mesh, ~700 stripes).
- Traffic lights at all 36 junctions, cycling green → amber → red.
- Sidewalk furniture: benches, bins, hydrants on every block.
- Neon shop signs on half of the buildings.
- HUD clock + weather icon driven by the sky system.

## World expansion (v2.3)

- City grid 5x5 -> 17x17 blocks (~11x area, ~980 m across).
- Visual chunk streaming (VisualStreamer): buildings, crosswalks, traffic lights and
  benches are built per 64 m chunk and removed when you walk away. Ground, sidewalks,
  trees and lamps are instanced once.
- Waterfront east of the city: water plane, quay wall, 9 boats (boat, motorboat,
  sailboat, ferry, yacht, cargo ship, submarine) you can board and drive.
- Airfield strip by the shore: helicopter, plane, hot air balloon (Space climbs,
  Shift descends, land before getting out).
- 26 vehicle types total (16 land, 7 water, 3 air), all data-driven.
- Not done: rail (train / metro / tram), district boundaries, landmarks.

## Performance & rendering pass (v2.4)

- PerfMonitor: rolling FPS / frame-time, adaptive resolution scale (drops when below 90% of
  60 fps, recovers above 97%), F3 debug overlay with draw calls, triangles, geometries, textures.
- Post-processing: EffectComposer with MSAA HDR target, UnrealBloomPass, OutputPass (ACES).
  Disabled on the "performance" preset.
- PBR: procedural normal + roughness maps on the road, image-based lighting (RoomEnvironment PMREM).
- Draw-call reduction: buildings use 1 material + roof plane instead of a 6-material array
  (1334 -> ~950 draw calls measured in the headless run).
- Physics: Rapier collision layers (world / vehicle / prop / player), CCD on fast bodies,
  destructible crates that shatter into 4 debris bodies on a hard impact.
- Fixed-timestep physics (1/60, max 5 substeps, clamped frame delta) already in place.

## GTA-style pass (v2.5)

- HUD: health bar, wanted stars, mission banner with timer, rotating minimap (roads, player,
  checkpoints, police), 11-button action bar (fly up/down, map, car, camera, pistol, rifle,
  fire, next mission, clear wanted, radio).
- Jetpack (Page Up / Page Down), full-screen map (M, pauses the sim), camera toggle (C) and
  automatic rear view while reversing.
- Weapons: pistol + rifle (keys 1/2), hitscan raycast against peds, cars and police, tracer
  lines and muzzle flash; shooting / running over peds / stealing cars raises the wanted level.
- Police: up to 3 chasing patrol cars with flashing lights, ram damage, 15 s out-of-sight clear.
- Checkpoint missions: glowing cylinders, timed runs, cash rewards, "next mission" teleport.
- Radio: 3 procedural Web Audio synth stations + off (R).
- Not done: ragdolls, vehicle suspension, audio for sirens (sirens are visual only).
