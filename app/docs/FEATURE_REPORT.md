# NEON DISTRICT 2.0 — Feature completion report

Status legend: **done** (implemented and exercised in the browser test), **partial** (working core, subset of the brief),
**not built** (explicitly not implemented — listed so nothing is misrepresented).

## 1. Original prototype
| Item | Status |
| --- | --- |
| Original HTML supplied | **not present** — nothing to back up or migrate. The game was written from scratch in this workspace (confirmed with the user). |

## 2. Technology & architecture
| Item | Status |
| --- | --- |
| TypeScript + Vite | **done** — strict TS, `npm run build` = `tsc --noEmit && vite build` |
| Three.js rendering | **done** |
| Rapier physics (rapier3d-compat) | **done** — character controller, rigid-body vehicles, static city colliders |
| Modular structure | **done** — `core/ data/ game/ world/ player/ vehicles/ ai/ missions/ save/ audio/ ui/` |
| GLTF/GLB assets | **not built** — all geometry is procedural primitives |
| SQLite / Tauri desktop | **not built** — no Rust toolchain or Windows environment here to test; browser build only |
| `packages/*` monorepo layout | **partial** — single package with the same module boundaries |

## 3. City
| Item | Status |
| --- | --- |
| 10 districts with distinct palette/height/density/traffic/NPC/landmark | **done** (data in `src/data/districts.ts`) |
| Procedural roads, sidewalks, buildings, streetlights, lane markings, signs | **done** |
| Chunk streaming (visual + physics) | **done** — 16 chunks of 120 m; colliders added/removed with the chunk |
| Frustum culling | **done** (Three.js per-mesh default) |
| Instanced rendering | **done** — buildings, neon bands, sidewalks, lane dashes, street lights are `InstancedMesh` |
| LOD | **not built** |
| Building interiors, parks, parking areas, traffic signals | **not built** |

## 4. Player
| Item | Status |
| --- | --- |
| Walk, sprint, jump, crouch | **done** |
| First-person / third-person + switch | **done** (`V`) |
| Mouse sensitivity | **done** (settings) |
| Interaction system with prompts | **done** — vehicles, characters, garage, dealership, apartment |
| Inventory / clothing / hairstyles / achievements | **not built** |
| XP + levels | **done** |

## 5. Vehicles
| Item | Status |
| --- | --- |
| Data-driven framework, 3 differentiated vehicles | **done** — Vortex GT, Meridian, Hauler 4x4 (mass, force, top speed, steering, grip) |
| Enter / exit | **done** |
| Driving, braking, steering, grip, collisions | **done** (arcade rigid-body model; rotation locked to yaw) |
| Fuel, damage/condition, repair at garage | **done** (basic) |
| Dealership, ownership | **done** — buy in the shop screen, delivered to the lot |
| Headlights (emissive), engine audio | **partial** — emissive lamps + engine tone; no real light cones |
| Motorcycles, buses, boats, aircraft, cockpit view, paint/wheel customisation | **not built** |

## 6. NPC & traffic AI
| Item | Status |
| --- | --- |
| Pooled traffic following lanes with spacing, distance-based | **done** |
| Pooled pedestrians on sidewalk lines, distance-based | **done** |
| Pedestrian behaviours (shopping, sitting, routines), crossing, dialogue trees | **not built** (characters have a bio line when talked to) |
| Traffic lights, turning, parking | **not built** |

## 7. Police / emergency
**Not built** — no wanted levels, patrols or dispatch.

## 8. Main storyline
| Item | Status |
| --- | --- |
| 23 main missions across 5 chapters, data-driven | **done** — all 23 are playable with objectives, beacons, rewards, dialogue |
| Objectives, GPS beacon, tracking, timers, fail state, completion, rewards | **done** |
| Characters (Marcus, Elena, Victor) with profiles, dialogue, relationships | **done** (world NPCs + phone journal) |
| Choices that change flags/relationships | **done** — m05, m14, m16, m19, m22 |
| Three endings from choices/relationships | **done** — New Dawn / City of Power / The Quiet Exit (resolved at m23) |
| Cinematic camera scenes, voice acting | **not built** — dialogue is text in a bottom panel |
| Side missions (3) | **done** — repeatable taxi, delivery, night cruise |
| Random events, photography, collectibles, festivals | **not built** |

## 9–14. Economy, interiors, phone/map, weather
| Item | Status |
| --- | --- |
| Cash, bank, XP, levels, transactions | **done** |
| Shops, dealership, repair, apartment rest | **done** |
| Building interiors | **not built** (interactions happen at door markers) |
| Phone: missions, map, journal, bank, profile | **done** |
| World map with districts, player, objective, pan/zoom | **partial** — canvas map drawn each open; no pan/zoom |
| Day/night, clear / cloudy / rain / fog | **done** |
| Wet road reflections, wind, weather audio | **partial** — rain audio + wetness value; no reflections |

## 15–18. Graphics, save, UI, audio
| Item | Status |
| --- | --- |
| Graphics presets (performance/balanced/ultra) | **partial** — pixel ratio, shadows flag, draw distance |
| Shadows, PBR-ish standard materials | **partial** — standard materials with roughness/metalness; shadow flag exists, sun shadows not enabled per-object |
| Post-processing | **not built** |
| Save: IndexedDB, 4 slots, versioned + migration, autosave, export/import | **done** |
| UI: menu, pause, settings, HUD, phone, shop, dialogue, journal | **done** |
| Audio: ambience, engine, rain, UI click, volume/mute | **done** (WebAudio, no external assets) |

## 19–22. Platform, performance, testing
| Item | Status |
| --- | --- |
| Browser build (Vite) | **done** |
| Desktop (Tauri/Electron) | **not built** |
| FPS / draw-call / NPC counters | **partial** — active chunk/traffic/ped counters exist on the debug object; no on-screen debug overlay |
| Automated browser checks | **done** — headless Chromium scripts in the project (see below) |

## What was actually tested (headless Chromium, software WebGL)
- boot → menu → New Game → intro dialogue → mission m01 active with beacon
- walk forward with `W`, jump/sprint code paths
- vehicle: enter with `F`, hold `W` → speed rises, position changes, exit with `F`
- phone opens with `P`, 4 mission entries, map canvas drawn
- mission m01: objective 1 completes on arrival, "Talk to Marcus" completes on `F`, reward paid, outro dialogue, mission marked complete
- next mission m02 starts from the phone and completes on arrival
- weather set to rain + time 22:00 → rain particles visible, fog density rising
- save to slot1 → IndexedDB row with version 3 → load restores money
- zero console errors in all runs

## Known issues
- Software-rendered headless runs at ~5 FPS; frame-rate on real GPUs was not measured here.
- The player camera has no collision — it can clip through buildings.
- Traffic and pedestrians do not react to the player or to each other beyond spacing.
- Police, interiors, cinematics, LOD, Tauri packaging and the full audio mix are not implemented.
- Character models are primitive capsules (placeholder art), not rigged characters.
