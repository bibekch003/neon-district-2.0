# CHANGELOG — Road King

## 2.0.0 — 2026-12-25 (graphics, physics and world upgrade)

### Truck (Priority 1)
- Truck model rebuilt from ~25 parts to ~90 parts: cab shell, roof fairing, roof
  deflector, sun visor, marker lights, air horns, exhaust stacks, fuel tanks, air
  tank, grille with chrome bars, bumper with fog lights, number plate, door cards
  with handles, steps, mudguards, chrome rims with hub bolts.
- New cockpit: dashboard, instrument-cluster display (speed + RPM dials drawn on a
  canvas), steering wheel with rim, spokes and hub (rotates with steering), gear
  lever, seats, A-pillars.
- **Working mirrors**: two live render-target mirrors (256×128) that show what is
  actually behind the truck.
- **Indicators**: left (Z), right (X), hazards (V) — amber lamps blink at 1.4 Hz and
  auto-cancel after the turn. Reverse lamps light in reverse. Brake lamps respond to
  the brake pedal/handbrake. Headlights follow the day/night cycle or L.
- **Wipers** animate when it rains or snows.
- Trailer models: ribs, rear doors with handles and hinges, under-run bar, marker
  lights, number plate, mudflaps, chrome rims.

### Driving physics (Priority 2)
- **Fixed 60 Hz timestep with an accumulator** — simulation is now frame-rate
  independent (slow frames run multiple fixed steps, max 5).
- **Clutch simulation**: manual mode requires the clutch (hold Shift) to shift —
  shifting without it grinds the gearbox and damages the engine.
- **Brake fade**: brake temperature rises under heavy braking and reduces braking
  force until it cools.
- **ABS-style clamp** on brake force, **wheel-slip detection** (traction limit) with
  a `wheelSlip` signal.
- Trailer mass now adds understeer to the steering response.
- Steering self-centres when no input is given; speed-sensitive steering limit kept.
- **Upgrades are now wired to physics**: engine +12 % power/level, tyres +7 % grip,
  gearbox +35 % shift speed, chassis +1.5 % drive share per level.
- Transmission selector in Settings (Automatic / Manual).

### World (Priority 3)
- **Tunnel** on the Steinbach–Veltora mountain highway: terrain hill, arched tunnel
  tube, concrete portals, ceiling lamps, interior lights.
- **Bridge** on the Aldenbrook–Port Corvane highway: valley under the deck, parapets,
  girders, pillars, approach ramps.
- New drivable-surface height function (`groundHeight`) used by the road mesh, the
  truck, the camera and traffic so bridges and tunnels work physically.
- **Ports** (Nordhaven, Port Corvane): container yard with stacked containers and a
  gantry crane.
- **Airport** (Nordhaven): runway with markings, control tower, terminal.
- **Dealerships** (Veltora, Port Corvane): showroom with glass front and sign.
- **Rest stops**: city rest areas plus six highway lay-bys with parking and kiosks.
- **Village houses** around towns and villages (body + pitched roof).
- Grass texture on the terrain.

### Traffic (Priority 4)
- Lane changes on multi-lane roads (smooth lane-offset interpolation).
- Traffic slows in rain, snow and fog (weather speed factor).
- Distance-based LOD: gap checks are skipped for vehicles more than 900 m away.

### Gameplay (Priority 5)
- Paint palette (10 colours, €600 per repaint) in the garage.
- Transmission setting (auto/manual).
- All upgrades now affect the truck as described above.

### Graphics (Priority 6)
- Shader sky dome: gradient sky, sun disc, sun glow, horizon tint.
- Stars at night, 18 drifting cloud planes.
- Image-based environment map (PMREM) refreshed as the sun moves — PBR reflections
  on paint, chrome and glass.
- Headlights (spot lights), brake/tail/indicator/reverse lamps, tunnel lighting.
- Wet-road surface response (grip), rain and snow particles, fog, lightning.

### Audio (Priority 7)
- Exhaust rumble layer added to the engine synth.
- Wind noise that scales with speed (muffled in the cockpit).
- Ambient traffic bed noise.
- Indicator tick on every blink.

### Optimization (Priority 8)
- Fixed-step simulation caps work on slow frames.
- Traffic LOD for distant vehicles.
- Existing instancing kept: buildings, trees, street lights, signs, road mesh merge.

### Compatibility
- Save format unchanged (`roadking_save_v1`); new fields have defaults so existing
  saves load without migration.
- Still a static site: `index.html` + `game.js`, no server, works on GitHub Pages.

---

## 0.9.0 — 2026-12-25 (initial release)
- First playable build: 30 km world, 7 settlements, 5 trucks, 8 trailers, 10 cargo
  types, AI traffic, weather and day/night, career/economy, 8 game modes, WebAudio
  synth, save/load, Unreal Engine 5 source scaffold.
