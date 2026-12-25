# DEVELOPMENT STATUS — Road King (web build)

_Last updated: 2026-12-25 · build 2.0.0-web_

## 2.0 upgrade — what changed (see CHANGELOG.md for detail)
| Area | Status |
|---|---|
| Detailed truck model + cockpit + live mirrors + indicators + wipers | DONE (tested headless) |
| Fixed 60 Hz timestep, clutch, brake fade, ABS clamp, wheel slip, upgrades wired | DONE (tested headless) |
| Tunnel + bridge + ports + airport + dealerships + rest stops + village houses | DONE (tested headless) |
| Traffic lane changes, weather speed factor, distance LOD | DONE (tested headless) |
| Sky dome, clouds, stars, environment reflections, grass texture | DONE (tested headless) |
| Exhaust layer, wind, ambience, indicator tick | DONE |
| Paint palette, transmission setting | DONE |
| Still missing: photoreal assets, multiplayer, native exe, force-feedback, toll geometry, cargo animations | see MISSING_ASSETS.md |


Status legend: **DONE** = implemented and exercised in the automated headless test ·
**PARTIAL** = implemented with limits · **NOT DONE** = not implemented.

## Environment note

The build environment has no Unreal Engine, no C++ compiler and no GPU. The
requested UE5 project therefore exists as an **uncompiled C++ scaffold**
(`../RoadKingUE/`) and the playable game is delivered as a browser build that
implements the same design with Three.js/WebGL. Nothing in this file claims a
feature works unless it was executed in the headless Chromium test harness
(`test_smoke.js`) or by the game code paths that test drives.

## Phase 1 — Project foundation
| Item | Status |
|---|---|
| Playable project, bundle, single-command run | DONE |
| Folder architecture, modular source files | DONE |
| Game framework (loop, state machine, menus) | DONE |
| Input foundation (keyboard, mouse steering, gamepad) | DONE |
| Unreal Engine 5 project + module + build files | PARTIAL — source written, not compiled |

## Phase 2 — Vehicle foundation
| Item | Status |
|---|---|
| 5 truck models (exterior + cockpit interior) | DONE |
| Engine torque curve, gear ratios, final drive | DONE |
| Automatic and manual gearbox | DONE |
| Clutch, engine brake, retarder | DONE |
| Air brake system with pressure | DONE |
| Steering, weight transfer, suspension bob/pitch/roll | DONE |
| Traction limit, surface grip, ABS-style clamp | DONE |
| Fuel tank and consumption | DONE |
| Cameras: chase, cockpit, cinematic, passenger | DONE |
| Wheel animation, steering wheel animation, lights | DONE |
| Truck-specific handling differences | DONE (mass, power, gearing, wheelbase, steer lock) |

## Phase 3 — World foundation
| Item | Status |
|---|---|
| 30 km × 30 km terrain with height field | DONE |
| 7 settlements, city street grids, depots, fuel stations | DONE |
| Highway + country road network, markings, speed signs | DONE |
| Trees, mountains, street lighting | DONE |
| Route planner (Dijkstra over the road graph) | DONE |
| World Partition / streaming (UE5 concept) | NOT DONE in web build (whole world is loaded; UE scaffold is configured for World Partition) |
| Bridges, tunnels, toll booths, border checkpoints | NOT DONE (toll data exists in economy; no 3D geometry) |
| Water surfaces, airports, ports as 3D landmarks | NOT DONE (cities list the facilities; no dedicated meshes) |

## Phase 4 — Gameplay
| Item | Status |
|---|---|
| 8 trailer types, 10 cargo categories | DONE |
| Trailer attach/detach, articulation, jackknife | DONE |
| Cargo weight, fragility, damage | DONE |
| Job market, contracts, deadlines, distance pay | DONE |
| Multi-stop and special transport contracts | DONE |
| Delivery completion, penalties, rewards | DONE |
| Economy: money, fuel, repairs, insurance, loan | DONE |
| Career progression: XP, level, reputation | DONE |

## Phase 5 — Simulation
| Item | Status |
|---|---|
| AI traffic (5 vehicle kinds), lane following, gaps | DONE |
| Traffic lights at city intersections | DONE |
| Traffic density setting | DONE |
| Weather types + particles + fog | DONE |
| Day/night cycle, sun, night lighting | DONE |
| Wet / snow surface grip effects | DONE |
| Vehicle condition + repair + inspection | DONE |
| Collisions (buildings, traffic) with damage | DONE |

## Phase 6 — Career and content
| Item | Status |
|---|---|
| Garages (buy, daily upkeep) | DONE |
| Truck dealership, buy/sell | DONE |
| Upgrades (engine, gearbox, tyres, chassis) | DONE (stored and priced; **not yet wired into physics**) |
| Paint shop | DONE |
| Driver hiring, salaries, passive income | DONE |
| Company finances panel | DONE |
| Convoy mode | PARTIAL (2 follower trucks, simple follow logic) |
| Driving school | PARTIAL (3 marker lessons, no rule checking) |
| Parking challenge | PARTIAL (reverse into a marked zone and stop) |

## Phase 7 — Polish
| Item | Status |
|---|---|
| Synthesised engine/tyre/rain/horn audio | DONE |
| Radio (3 procedural stations) | DONE (very simple) |
| HUD polish, menus, panels | DONE |
| Graphics presets Low → Cinematic | DONE (pixel ratio, shadows, draw distance, traffic density) |
| Photoreal rendering (PBR, Nanite, Lumen, VSM, SSR, bloom) | NOT DONE — stylised low-poly materials only |
| Windshield droplets, wet-road reflections | PARTIAL (overlay + roughness change) |
| Loading/unloading animation | NOT DONE |

## Phase 8 — Testing and deployment
| Item | Status |
|---|---|
| Automated headless Chromium test (boot, drive, brake, steer, job, save, panels, modes) | DONE — see `BUGS.md` for what it covers |
| Packaged Windows .exe | NOT DONE — requires the Unreal build on a Windows machine |
| Installation instructions | DONE (README) |

## Files that must be kept
* `src/` — all game source.
* `game.js` — built bundle (regenerate with esbuild, see README).
* `DEVELOPMENT_STATUS.md`, `BUGS.md`, `MISSING_ASSETS.md` — living documents.
* `../RoadKingUE/` — Unreal Engine 5 source scaffold.

## Next steps (continuation guide)
1. **Unreal path:** install UE 5.5 + VS 2022, open `../RoadKingUE/RoadKing.uproject`,
   let it generate project files, compile, then replace the placeholder art with
   licensed/original meshes and build the world in the editor. See that folder's README.
2. **Web path:** the quickest wins are wiring truck upgrades into the physics
   (`TRUCKS` spec multiplier), adding toll-booth geometry, and improving traffic
   lane discipline at junctions.
3. Re-run the smoke test after any change: `node test_smoke.js` (needs
   `puppeteer-core` and a Chromium binary).
