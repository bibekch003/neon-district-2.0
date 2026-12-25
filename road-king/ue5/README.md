# Road King — Unreal Engine 5 project scaffold

This folder is the Unreal Engine 5 side of the delivery. It contains a real UE 5.5
project (module, build files, configs) and C++ classes for the core systems, mirroring
the design of the playable web build in `../RoadKing/`.

> **Honest status: NOT COMPILED.**
> The build environment had no Unreal Engine installation, no C++ compiler and no GPU,
> so this project could not be compiled, opened in the editor, or packaged here.
> Treat it as a starting codebase: expect to fix compile errors and to build all
> content (maps, meshes, materials, animations, sounds) in the editor.

## What is included

```
RoadKingUE/
├── RoadKing.uproject              UE 5.5 project (ChaosVehicles, EnhancedInput, UMG)
├── Config/
│   ├── DefaultEngine.ini          Lumen, Nanite, Virtual Shadow Maps, World Partition
│   ├── DefaultGame.ini
│   └── DefaultInput.ini
├── Source/
│   ├── RoadKing.Target.cs
│   ├── RoadKingEditor.Target.cs
│   └── RoadKing/
│       ├── RoadKing.Build.cs
│       ├── RoadKing.h / .cpp                 module
│       ├── Vehicles/RKTruckTypes.h           truck spec, condition, input structs
│       ├── Vehicles/RKTruckPawn.h / .cpp     heavy-truck physics pawn + cameras + lights
│       ├── Game/RKJobTypes.h                 job struct
│       ├── Game/RKSaveGame.h / .cpp          save/load profile
│       ├── Game/RKGameMode.h / .cpp          game modes, job market, economy hooks
│       ├── Traffic/RKTrafficManager.h / .cpp lane-following AI vehicles
│       ├── World/RKWeatherManager.h / .cpp   weather, day/night, grip
│       └── UI/RKHudWidget.h / .cpp           UMG HUD binding
├── Content/                       (empty — build maps/assets in the editor)
└── Tools/                         notes for asset import and packaging
```

## How to continue (Windows, UE 5.5)

1. Install **Unreal Engine 5.5** (Epic Games Launcher) and **Visual Studio 2022**
   with *Desktop development with C++* and the *Game development with C++* workload.
2. Right-click `RoadKing.uproject` → **Generate Visual Studio project files**.
3. Open the `.sln`, build the **Development Editor** configuration, and fix any
   compile errors reported (this code has never been through a compiler).
4. Open the project in the editor. Create the map `/Game/Maps/Aurelia` (it is the
   `GameDefaultMap` in `Config/DefaultEngine.ini`) and enable **World Partition** on it.
5. Set the project's default GameMode to `RKGameMode` (already in the config).
6. Build the world content in the editor:
   * a 30 km × 30 km landscape with a road spline network for 7 cities
     (see `../RoadKing/src/config.js` → `CITIES`, `HIGHWAYS` for the layout),
   * truck and trailer meshes (skeletal or static + wheels), materials, cockpit interior,
   * BP_Truck: a Blueprint child of `ARKTruckPawn` that assigns meshes, lights and sounds,
   * BP_TrafficManager: a Blueprint child of `ARKTrafficManager` that spawns vehicle meshes,
   * weather FX (Niagara rain/snow) and a sky/atmosphere setup for `ARKWeatherManager`,
   * UMG widget deriving from `URKHudWidget` for the HUD, and menus/menus panels.
7. Enable the **Chaos Vehicles** plugin (already enabled in the uproject) and, if you
   want UE's own vehicle solver instead of the C++ model in `RKTruckPawn::StepPhysics`,
   attach a `UChaosWheeledVehicleMovementComponent` and move the same parameters
   (mass, torque curve, gear ratios, brake torque) into its data asset.
8. **Package:** *File → Package Project → Windows*. Output goes to `Build/Windows`.

## Design parity with the web build

| System | Web build (playable now) | UE scaffold |
|---|---|---|
| Truck physics | `src/truck.js` → `TruckPhysics` | `RKTruckPawn::StepPhysics` (same maths) |
| Truck data | `TRUCKS` in `src/config.js` | `FRKTruckSpec` |
| Jobs / economy | `src/career.js` | `FRKJob`, `ARKGameMode`, `URKSaveGame` |
| Traffic | `src/traffic.js` | `ARKTrafficManager` |
| Weather / time | `src/weather.js` | `ARKWeatherManager` |
| HUD | `src/ui.js` | `URKHudWidget` |
| World layout | `src/world.js` + `CITIES`/`HIGHWAYS` | build in editor from the same tables |

## Not included in this scaffold

* Any art, audio or map content (no `.uasset` files at all).
* Blueprints (they are binary assets — create them in the editor).
* Chaos Vehicles tuning assets.
* A packaged Windows build.
