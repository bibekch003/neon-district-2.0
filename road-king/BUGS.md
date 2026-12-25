# BUGS — Road King (web build)

Log of bugs found and fixed during development, plus open issues.

## Fixed during development

| # | Symptom | Cause | Fix |
|---|---|---|---|
| 1 | "New Game" did nothing; console error `Cannot read properties of undefined (reading 'id')` | `makeJob` picked a random cargo id *inside* the `Array.find` callback, so each comparison used a different random id and `find` returned `undefined` | Pick the id first, then look it up; added fallbacks |
| 2 | Job distances were 2–3 km and payouts €20–200 | World was 4.2 km across (city spacing 1–3 km) | World rescaled to 30 km, city coords ×8, pay multiplier raised |
| 3 | Camera started underground after New Game (blue screen for a second) | Chase camera lerped from the world origin | Camera snaps to the truck on spawn |
| 4 | Truck spawned facing its own depot building and crashed immediately | Spawn yaw was π | Spawn yaw is 0 (facing away from the depot) |
| 5 | Cockpit camera showed a flat washed-out panel | Windshield used a transmissive material and there was no interior | Windshield changed to thin transparent standard material; dashboard, steering wheel, seats and instrument cluster added |
| 6 | Main menu overflowed at 720p | Fixed pixel sizes | Sizes are viewport-relative (`clamp()`), menu scrolls |
| 7 | Off-road penalty could trigger while on a road | `nearestEdge` sampled every 4th road point | Samples every point |
| 8 | Truck only reached 21 km/h: it was spawned off-road next to its depot and the off-road drag was extreme | Depot sat 75 m outside the street grid, spawn was off-road, drag 0.9/s | Depots/fuel stations now sit on a street-grid node, the truck spawns on the road, off-road drag is 0.35/s |
| 9 | Air pressure warning after 10 s of braking | Brakes consumed 0.55 bar/s | Consumption 0.28 bar/s, recharge 0.9 bar/s |
| 10 | Game day advanced twice per midnight; 1 day lasted 24 s | Double `day++`; clock timeScale 60 | Single increment; timeScale 1 (1 game hour = 60 s, 1 day = 24 min) and job deadlines rescaled to match |
| 11 | ~2000 draw calls (slow on integrated GPUs) | Every building, road edge, sign and traffic part was its own mesh | Buildings/signs instanced, roads merged into 2 meshes, vehicles merged into one vertex-coloured mesh → 130–200 draw calls |
| 12 | Truck upgrades had no effect | Not wired | Still open (see below) |

## Fixed in 2.0.0
| # | Symptom | Fix |
|---|---|---|
| 13 | Truck upgrades had no effect on physics | `applyUpgrades()` now scales power, grip, shift speed and drive share |
| 14 | Simulation depended on frame rate | Fixed 60 Hz accumulator loop in `main.js` |
| 15 | Manual gearbox had no clutch | Clutch now required to shift; grinding damages the engine |
| 16 | Brakes never faded, no ABS | Brake temperature model + brake force clamp to traction limit |
| 17 | Traffic never changed lanes | Lane offset interpolation + random lane changes on multi-lane roads |
| 18 | No sky, no reflections | Shader sky dome, clouds, stars, PMREM environment map |
| 19 | Tunnel/bridge needed terrain support | Terrain hill/valley modifiers + `groundHeight()` used by road, truck, camera, traffic |
| 20 | Indicator tick sound existed but was never called | Wired to the indicator blink |

## Open issues / known limitations

| # | Issue | Severity | Notes |
|---|---|---|---|
| 1 | ~~Truck upgrades not wired~~ | Fixed in 2.0 | `TruckPhysics.applyUpgrades` |
| 2 | Traffic vehicles do not use turn signals and may overlap at intersections | Low | Gap check only considers vehicles on the same edge and direction |
| 3 | Speed-limit sign texture always shows "100" | Low | The HUD limit is correct per road class; the sign texture is static |
| 4 | Traffic vehicles are not simulated far from the player (they run everywhere) | Low | Perf only matters on very large counts |
| 5 | No collision with trees / street lights / fuel-station buildings | Low | Only city buildings and the depot boxes are collidable |
| 6 | Driving school does not check road rules (only marker reach) | Medium | The three lessons are reach-marker based |
| 7 | Convoy followers can clip through terrain in tight turns | Low | Follow uses a straight-line offset, not path following |
| 8 | Radio is a simple 3-note arpeggio, not real music | Low | Original procedural audio |
| 9 | No sound for indicator tick trigger (function exists, not called) | Low | `audio.indicatorTick()` is wired but no indicator system uses it |
| 10 | Software-rendered (SwiftShader) frame rate in the test VM is very low | N/A | Expected: no GPU in the build VM. Real GPUs render the scene at interactive rates |

## Automated test coverage (`test_smoke.js`)

Executed in headless Chromium:
* boot → main menu renders → screenshot
* New Game → world builds, truck spawns, HUD visible
* 20 s throttle (gear changes, rpm, fuel, odometer), 10 s brake, steering, handbrake
* job market renders → accept contract → trailer attached → teleport to destination →
  stop → delivery completes → money and completed-jobs counter increase → result dialog
* panels: garage (fleet + dealer cards), company, settings, map
* all 8 game modes start without throwing
* cockpit camera screenshot, night + rain screenshot
* save → localStorage round-trip
* no console errors during the run
