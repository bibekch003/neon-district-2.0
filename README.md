# NEON DISTRICT 2.0 — THE CITY NEVER SLEEPS

A single-player, open-world city sandbox built with Three.js, Rapier physics, TypeScript and Vite.

**Play:** https://bibekch003.github.io/neon-district-2.0/

The repository root is the **built game** (served by GitHub Pages). The full source lives in [`app/`](app/).

## Controls

| Key | Action |
| --- | --- |
| `W A S D` / arrows | Move on foot · throttle & steer in a vehicle |
| `Shift` | Sprint |
| `Space` | Jump · brake |
| `C` / `Ctrl` | Crouch |
| `V` | First-person / third-person |
| Mouse | Look (click the canvas to capture the pointer) |
| `F` | Interact — enter/exit vehicle, talk, garage, dealership, apartment |
| `P` | Smartphone — missions, map, journal, bank, profile |
| `Esc` | Pause |

## Rebuild from source

```bash
cd app
npm install
npm run build      # type-check + Vite build into app/dist
cp -r dist/. ../   # publish the new build to the repo root
```

See [`app/README.md`](app/README.md) and [`app/docs/FEATURE_REPORT.md`](app/docs/FEATURE_REPORT.md) for the architecture,
the feature-by-feature status and the known limitations.
