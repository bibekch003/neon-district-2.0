# Asset and content notes for the Unreal build

No art assets are included (no .uasset files). This file lists what to create in
the editor and where the data lives.

## World layout (from ../RoadKing/src/config.js)

| City | x (m) | z (m) | Size (m) | Tier | Facilities |
|---|---|---|---|---|---|
| Veltora | -7200 | -5600 | 1500 | Metropolis | dealer, garage, service, fuel, rest, warehouse, terminal, toll |
| Nordhaven | 4160 | -9440 | 1200 | City | garage, service, fuel, rest, warehouse, port, airport, toll |
| Port Corvane | 9440 | 1920 | 1200 | Port City | dealer, service, fuel, rest, warehouse, port, terminal, toll |
| Aldenbrook | 1120 | 6080 | 900 | Town | fuel, rest, service, warehouse, garage |
| Steinbach | -7840 | 6560 | 850 | Mountain Town | fuel, rest, service, warehouse |
| Marlow | 12160 | -4160 | 600 | Village | fuel, rest |
| Fennwick | -2080 | -640 | 700 | Village | fuel, rest, warehouse |

Highway links: veltora-nordhaven, nordhaven-marlow, marlow-corvane,
corvane-aldenbrook, aldenbrook-steinbach, steinbach-veltora, veltora-fennwick,
fennwick-aldenbrook, nordhaven-corvane, veltora-aldenbrook.

Terrain: 30 km x 30 km, gentle rolling hills (height range roughly 0-50 m),
mountains ring at ~12 km radius. Speed limits: highway 100 km/h, country 80, city 50.

## Truck specs (FRKTruckSpec defaults are in the web build's TRUCKS table)

| Model | Mass kg | Power hp | Torque Nm | Gears | Final drive | Wheel r | Wheelbase | Steer lock | Tank L | L/100km | Price |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Meridian City 3 | 6800 | 290 | 1450 | 8 | 3.08 | 0.50 | 3.3 | 0.70 | 500 | 22 | 79000 |
| Vantara VX-6 | 8600 | 460 | 2300 | 12 | 2.85 | 0.53 | 3.9 | 0.62 | 900 | 29 | 118000 |
| Drayton S4 | 9800 | 500 | 2500 | 12 | 3.15 | 0.55 | 4.0 | 0.58 | 800 | 36 | 142000 |
| Halcyon H9 | 9100 | 520 | 2600 | 12 | 2.71 | 0.53 | 4.1 | 0.60 | 1100 | 31 | 168000 |
| Ostberg T8 | 11200 | 610 | 3050 | 16 | 3.42 | 0.56 | 4.4 | 0.56 | 1200 | 41 | 214000 |

## Sounds to source (original or licensed)

Engine idle/load loops per truck class, turbo, air-brake release, horn, tyre/road,
wind, rain, UI clicks, radio music.

## Maps

Create `/Game/Maps/Aurelia` with World Partition enabled (the config already points
GameDefaultMap at it).
