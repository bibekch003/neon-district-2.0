# ROAD KING — Ultimate Truck Simulator (Web build)

A complete, playable open-world heavy-truck driving simulator that runs in any modern
browser with WebGL. All content is original: fictional brands, a fictional region
("Aurelia"), procedurally generated roads, cities, traffic, weather and audio.
No copyrighted assets, no external downloads, no server required.

> **Why a web build?** The requested target was Unreal Engine 5 on Windows. This build
> environment has no Unreal Engine installation, no C++ toolchain and no GPU, so a UE5
> binary cannot be compiled or packaged here. This build implements the *game* — the
> same systems, data and design — in a form that runs and can be tested today. The
> matching Unreal Engine 5 C++ project scaffold is delivered alongside it
> (`../RoadKingUE/`) and is documented in its own README.

---

## 1. Run it

**Option A — double-click:** open `index.html` in Chrome, Edge or Firefox.
The game is one self-contained bundle (`game.js`, Three.js included) and needs no
network connection.

**Option B — local server** (recommended if the browser restricts local files):

```bash
cd RoadKing
python -m http.server 8080
# then open http://localhost:8080
```

Click once anywhere in the page to unlock audio (browsers require a user gesture).

**System requirements:** any GPU with WebGL 2, 4 GB RAM, 1280×720 or better.
Use *Settings → Graphics preset → Low* on weak laptops.

---

## 2. Controls

**New in 2.0:** Z = left indicator · X = right indicator · V = hazard lights · B = retarder (hold) · Shift = clutch (manual gearbox). Mirrors, wipers and brake lights work automatically.

| Action | Keyboard | Gamepad |
|---|---|---|
| Throttle | W / ↑ | Right trigger |
| Brake | S / ↓ | Left trigger |
| Steer | A / D / ← / → | Left stick |
| Handbrake | Space | A |
| Shift up / down (manual) | R / Q | — |
| Reverse gear | T (when nearly stopped) | — |
| Engine on/off | E | — |
| Retarder (engine brake) | hold B | — |
| Horn | H | — |
| Lights | L | — |
| Camera cycle (chase → cockpit → cinematic → passenger) | C | — |
| World map | M | — |
| Job market | J | — |
| Pause | Esc | — |
| Clutch (manual shifts) | Shift | — |

Settings → *Mouse steering* lets you steer with the mouse position.

---

## 3. What is in the game

### World — region of Aurelia (~30 km × 30 km)
* 7 settlements: Veltora (metropolis), Nordhaven (city + port/airport), Port Corvane
  (port city), Aldenbrook (town), Steinbach (mountain town), Marlow and Fennwick (villages).
* 2.0 additions: a tunnel through a mountain on the Steinbach–Veltora highway, a bridge
  across a valley on the Aldenbrook–Port Corvane highway, ports with container yards and
  gantry cranes, an airport with runway and tower, dealership showrooms, rest stops
  (city and highway), village houses.
* 10 highway/country links plus a 4×4 street grid inside each city: multi-lane
  highways, country roads, intersections, city streets, painted lane markings,
  speed-limit signs, street lighting.
* Rolling terrain (height field), ~9 000 trees, mountain ring, city skylines,
  logistics depots with loading bays, fuel stations, roadside street lights.
* Procedural road graph used for routing (Dijkstra) and for traffic.

### Trucks — 5 original models (2.0: detailed bodies, live mirrors, indicators, wipers, cockpit)
| Model | Class | Power | Gearbox | Price |
|---|---|---|---|---|
| Meridian City 3 Regional | 4x2 regional | 290 hp | 8-speed | €79 000 |
| Vantara VX-6 Longhaul | 6x4 long-haul | 460 hp | 12-speed | €118 000 |
| Drayton S4 Heavy Rig | 6x4 heavy | 500 hp | 12-speed | €142 000 |
| Halcyon H9 Roadliner | 6x4 flagship | 520 hp | 12-speed | €168 000 |
| Ostberg T8 Heavy Hauler | 8x4 heavy-haul | 610 hp | 16-speed | €214 000 |

Each truck: torque curve, gearbox with automatic mode, air-brake system, retarder,
engine brake, fuel tank/consumption, condition (engine / tyres / brakes / suspension /
body), cockpit interior with dashboard, steering wheel and instrument cluster,
headlights, brake and tail lights, mirrors, exhaust stacks.

### Trailers and cargo
8 trailer types (box, reefer, flatbed, tanker, container, logging, heavy machinery,
low-loader) and 10 cargo categories with rate, fragility, refrigeration and heavy
flags. Trailers are articulated (jackknife physics), add mass and change braking.

### Driving physics (custom heavy-vehicle model, fixed 60 Hz timestep)
Torque curve + gear ratios + final drive + wheel radius, traction limit from tyre
grip and axle load, aero drag, rolling resistance, road gradient from the terrain
height field, air-pressure-limited brakes, ABS-style clamping, retarder, engine
brake, weight transfer (pitch/roll/bob), speed-sensitive steering, trailer
articulation, surface-dependent grip (dry / wet / snow), fuel burn, cargo damage
from harsh braking. 2.0 adds: clutch simulation for the manual gearbox, brake fade,
ABS clamp, wheel-slip detection, trailer-induced understeer, self-centring steering,
and truck upgrades (engine / gearbox / tyres / chassis) that actually change the
physics.

### AI traffic
90 vehicles (cars, vans, buses, trucks, motorcycles) driving the road graph: lane
offsets, speed limits per road class, safe-distance car following, traffic lights at
city intersections, braking for the player, density slider.

### Weather and time (2.0: shader sky dome, clouds, stars, PMREM reflections)
Clear / cloudy / overcast / rain / heavy rain / fog / thunderstorm (lightning) / snow.
Dynamic day-night cycle with sun position, sunrise/sunset colour, night lighting.
Rain and snow particles, windshield droplet overlay, wetness that lowers grip,
fog density per weather type.

### Economy and career
Money, XP and levels, reputation, job market with 8 generated contracts per city
(standard, long-distance, time-sensitive, fragile, heavy, refrigerated, multi-stop,
special transport), delivery deadlines, late and damage penalties, fuel, repairs,
insurance, garage upkeep, bank loan (€50 000), truck dealership, truck upgrades
(engine, gearbox, tyres, chassis — 3 levels each), paint shop, garages, driver
hiring (passive daily income), daily settlement at midnight, autosave every 30 s
and on pause/exit (localStorage).

### Game modes
Career · Free Roam · Quick Delivery · Time Challenge · Heavy Cargo · Parking
Challenge · Convoy Mode · Driving School.

### Cameras and HUD
Chase, cockpit (first person), cinematic orbit, passenger seat; adjustable FOV.
HUD: speed, gear, RPM, fuel, air pressure, condition, speed limit, job route and
progress, ETA, cargo damage, warnings, minimap, clock, weather.

### Audio (all synthesised at runtime with WebAudio)
Per-truck engine tone following RPM and throttle, turbo whine, road/tyre noise,
rain, air-brake hiss, horn, gear-shift click, indicator tick, crash, procedural radio.

---

## 4. Project layout

```
RoadKing/
├── index.html            UI shell, HUD, menus, panels, CSS
├── game.js               bundled game (three.js included, ~1 MB)
├── src/
│   ├── config.js         trucks, trailers, cargo, cities, economy, graphics presets
│   ├── world.js          terrain, road graph, cities, props, routing
│   ├── truck.js          truck physics + truck/trailer model builders
│   ├── traffic.js        AI traffic and traffic lights
│   ├── weather.js        day/night, weather, particles, fog
│   ├── audio.js          WebAudio engine and effects
│   ├── career.js         save state, economy, jobs, company
│   ├── ui.js             menus, HUD, map, panels
│   └── main.js           game loop, camera, modes, collisions
├── vendor/three.module.min.js
├── README.md
├── DEVELOPMENT_STATUS.md
├── BUGS.md
└── MISSING_ASSETS.md
```

### Rebuilding after editing `src/`

```bash
npm install three@0.170.0 esbuild@0.24.0
npx esbuild src/main.js --bundle --format=iife --outfile=game.js
```

---

## 5. Changelog

See `CHANGELOG.md` for the full 2.0.0 list.

## 6. Known limitations

See `DEVELOPMENT_STATUS.md` and `MISSING_ASSETS.md` for the full, honest list.
The headline items: no multiplayer, no native Windows executable (browser build
only), no steering-wheel hardware force feedback, no animated cargo loading, and
visuals are stylised low-poly rather than photoreal (no Nanite/Lumen — that is the
Unreal build's job).
