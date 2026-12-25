# MISSING ASSETS / INCOMPLETE FEATURES — Road King (web build)

Everything in the web build is generated in code (no image, audio or model files).
Where a premium asset was requested but could not be produced here, a functional
substitute was used. This file lists every substitution and every gap.

## Substitutes used instead of premium assets

| Requested | Substitute delivered | Where |
|---|---|---|
| Detailed 3D truck models with PBR paint | Procedural low-poly truck built from primitives (cab, sleeper, grille, bumper, mirrors, stacks, tanks, wheels, interior) | `src/truck.js` |
| Detailed 3D trailer models | Procedural trailer meshes per type (box/reefer, flat, tank, low-loader) | `src/truck.js` |
| Photoreal road / terrain textures | Canvas-generated asphalt + lane markings, vertex-coloured terrain | `src/world.js` |
| City buildings with windows | Box buildings with roof trims; skyline by height | `src/world.js` |
| Engine, tyre, wind, rain audio samples | WebAudio synthesis (oscillators + filtered noise) | `src/audio.js` |
| Licensed music / radio | 3 procedural arpeggio "stations" | `src/audio.js` |
| Nanite / Lumen / Virtual Shadow Maps | Standard Three.js materials, shadow maps, exponential fog, ACES tone mapping | `src/main.js`, `src/weather.js` |
| World Partition streaming | Whole world loaded at once (30 km, ~9 000 instanced trees) | `src/world.js` |

## Features not implemented in the web build

* **Multiplayer / Convoy networking** — not implemented (single player only; the
  convoy mode uses AI followers).
* **Native Windows executable** — not built. The web build runs in the browser;
  packaging to .exe needs Electron/Tauri or the Unreal build.
* **Force-feedback steering wheel support** — gamepad and keyboard only.
* **Bridges, tunnels, toll-booth geometry, border checkpoints** — not modelled
  (toll data exists in the economy but there is no toll gate you drive through).
* **Ports, airports, dealership and garage interiors as 3D places** — facilities are
  data (menu access), not walkable locations.
* **Animated cargo loading/unloading** — instant attach/detach.
* **Truck upgrades affecting physics** — stored and priced, not applied.
* **Cabin customisation, accessories, company branding** — not implemented.
* **Trailer ownership / buying trailers** — trailer comes with the contract.
* **AI drivers driving visible trucks** — drivers earn passive daily income only.
* **Injury/fatigue/rest system** — not implemented (rest areas exist as data only).
* **Save slots / cloud save** — one localStorage slot, autosave every 30 s.
* **Localisation** — English only.
* **Photo mode, replay, telemetry export** — not implemented.

## Unreal Engine 5 deliverable (see ../RoadKingUE)

The UE5 project is a **source scaffold**: project file, configs, module, and C++
classes for the truck pawn, game mode, save game, job types, traffic manager,
weather manager and HUD widget. It has **not been compiled** (no engine in this
environment) and contains **no art assets** (no meshes, materials, maps, sounds).
Building it requires Unreal Engine 5.5 + Visual Studio 2022 on a Windows machine;
the README in that folder explains exactly what to do.
