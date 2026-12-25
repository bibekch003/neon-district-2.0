# NEON DISTRICT 2.0 — THE CITY NEVER SLEEPS

An open-world city sandbox built with Three.js, Rapier physics, TypeScript and Vite.

**Play:** https://bibekch003.github.io/neon-district-2.0/

**Single-file version (no build step, Three.js from CDN):** https://bibekch003.github.io/neon-district-2.0/standalone.html

The repository root is the **built game** (served by GitHub Pages). The full source lives in [`app/`](app/).

## Controls

| Key | Action |
| --- | --- |
| `W A S D` | Move on foot · throttle and steer in a vehicle |
| Mouse | Look — click the canvas to capture the pointer, `Esc` to release |
| `Shift` | Sprint |
| `Space` | Jump |
| `F` | Enter / exit the nearest car |
| Click | Walk to a spot · click a car to walk over and get in |
| `Tab` / toolbar | Phone — map, jobs, profile, settings |
| Toolbar (bottom-left) | PHONE · MAP · SOUND · MENU — clickable without the keyboard |
| `M` | Mute audio |
| `Esc` | Pause / release mouse |

## Rebuild from source

```bash
cd app
npm install
npm run build      # type-check + Vite build into app/dist
cp -r dist/. ../   # publish the new build to the repo root
```

## What's in this build

- 17 x 17 block city (~11x the old area) with visual + physics chunk streaming
- 26 vehicle types: land (cars, bikes, buses, trucks, emergency, tractor, rickshaw), water (boats, ferry, yacht, cargo ship, submarine), air (helicopter, plane, balloon)
- Walk, sprint, jump, third-person camera, click-to-walk
- Cars (sedan / sports / SUV), traffic, pedestrians, crates
- Data-driven missions (8 playable), phone with map and job list, save/load
- Weather (clear / cloudy / rain / fog), day/night, audio, graphics presets
- Street detail: crosswalks, cycling traffic lights, benches, bins, hydrants, neon signs; HUD clock
- ACES tone mapping, soft shadows, sky gradient, stars at night
- Click pedestrians to talk, click cars to walk to them and get in, click ground to walk there

See [`app/docs/FEATURE-STATUS.md`](app/docs/FEATURE-STATUS.md) for the honest checklist of what is and isn't implemented.
