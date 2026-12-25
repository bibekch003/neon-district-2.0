// Road King — core game data (all original content)
export const GAME = {
  title: 'ROAD KING',
  subtitle: 'Ultimate Truck Simulator',
  version: '0.9.0-web',
  saveKey: 'roadking_save_v1',
  worldSize: 30000, // metres, centred on origin
};

// ---------------------------------------------------------------------------
// TRUCKS (fictional brands, original specs)
// ---------------------------------------------------------------------------
export const TRUCKS = [
  {
    id: 'vantara_vx6',
    brand: 'Vantara',
    name: 'VX-6 Longhaul',
    cls: 'Long-haul tractor',
    price: 118000,
    mass: 8600,
    power: 460, // hp
    torque: 2300, // Nm peak
    gears: 12,
    finalDrive: 2.85,
    wheelRadius: 0.53,
    wheelbase: 3.9,
    steerLock: 0.62,
    fuelTank: 900,
    consumption: 29, // L / 100 km
    axles: '6x4',
    cab: 'High roof sleeper',
    paint: 0x1b4fa0,
    accent: 0xf0f2f5,
    engineNote: 62, // base frequency Hz
    desc: 'Balanced long-distance tractor. Comfortable sleeper cab, 900 L tanks.',
  },
  {
    id: 'halcyon_h9',
    brand: 'Halcyon',
    name: 'H9 Roadliner',
    cls: 'Flagship long-haul',
    price: 168000,
    mass: 9100,
    power: 520,
    torque: 2600,
    gears: 12,
    finalDrive: 2.71,
    wheelRadius: 0.53,
    wheelbase: 4.1,
    steerLock: 0.60,
    fuelTank: 1100,
    consumption: 31,
    axles: '6x4',
    cab: 'XXL globetrotter',
    paint: 0xb3171f,
    accent: 0x111111,
    engineNote: 58,
    desc: 'Top of the range. 520 hp, XXL cab with flat floor, premium interior.',
  },
  {
    id: 'ostberg_t8',
    brand: 'Ostberg',
    name: 'T8 Heavy Hauler',
    cls: 'Heavy-duty tractor',
    price: 214000,
    mass: 11200,
    power: 610,
    torque: 3050,
    gears: 16,
    finalDrive: 3.42,
    wheelRadius: 0.56,
    wheelbase: 4.4,
    steerLock: 0.56,
    fuelTank: 1200,
    consumption: 41,
    axles: '8x4',
    cab: 'Day cab heavy',
    paint: 0x2f6b3a,
    accent: 0xd8b23a,
    engineNote: 50,
    desc: 'Heavy-haul 8x4 with 610 hp. Built for oversized and low-loader work.',
  },
  {
    id: 'meridian_c3',
    brand: 'Meridian',
    name: 'City 3 Regional',
    cls: 'Regional delivery',
    price: 79000,
    mass: 6800,
    power: 290,
    torque: 1450,
    gears: 8,
    finalDrive: 3.08,
    wheelRadius: 0.50,
    wheelbase: 3.3,
    steerLock: 0.70,
    fuelTank: 500,
    consumption: 22,
    axles: '4x2',
    cab: 'Day cab',
    paint: 0xe2e5ea,
    accent: 0x1b4fa0,
    engineNote: 72,
    desc: 'Agile 4x2 for city and regional work. Cheap to run, easy to park.',
  },
  {
    id: 'drayton_s4',
    brand: 'Drayton',
    name: 'S4 Heavy Rig',
    cls: 'Heavy-duty tractor',
    price: 142000,
    mass: 9800,
    power: 500,
    torque: 2500,
    gears: 12,
    finalDrive: 3.15,
    wheelRadius: 0.55,
    wheelbase: 4.0,
    steerLock: 0.58,
    fuelTank: 800,
    consumption: 36,
    axles: '6x4',
    cab: 'Mid roof sleeper',
    paint: 0x6b6f76,
    accent: 0xff7a00,
    engineNote: 55,
    desc: 'Rugged 6x4 with reinforced chassis for construction and timber runs.',
  },
];

// ---------------------------------------------------------------------------
// TRAILERS
// ---------------------------------------------------------------------------
export const TRAILERS = [
  { id: 'box', name: 'Curtain-side Box', tare: 6800, cap: 26000, price: 34000, kw: 1.0, shape: 'box', desc: 'General dry freight.' },
  { id: 'reefer', name: 'Refrigerated', tare: 8200, cap: 24000, price: 52000, kw: 1.25, shape: 'box', desc: 'Temperature controlled box.' },
  { id: 'flatbed', name: 'Flatbed', tare: 6200, cap: 28000, price: 30000, kw: 0.95, shape: 'flat', desc: 'Open deck for machinery and steel.' },
  { id: 'tanker', name: 'Tanker', tare: 7400, cap: 25000, price: 48000, kw: 1.2, shape: 'tank', desc: 'Liquid cargo, high centre of gravity.' },
  { id: 'container', name: 'Container Carrier', tare: 6600, cap: 27000, price: 36000, kw: 1.0, shape: 'box', desc: 'Intermodal 40 ft container skel.' },
  { id: 'logging', name: 'Logging Trailer', tare: 6900, cap: 25000, price: 32000, kw: 1.0, shape: 'flat', desc: 'Stake trailer for timber.' },
  { id: 'heavy', name: 'Heavy Machinery', tare: 11000, cap: 38000, price: 68000, kw: 1.35, shape: 'low', desc: 'Low-loader for oversized loads.' },
  { id: 'lowloader', name: 'Low-loader', tare: 12500, cap: 42000, price: 82000, kw: 1.4, shape: 'low', desc: 'Deep drop deck, 42 t capacity.' },
];

// ---------------------------------------------------------------------------
// CARGO
// ---------------------------------------------------------------------------
export const CARGO = [
  { id: 'food', name: 'Food & Drink', rate: 2.2, fragile: 0.2, temp: false, heavy: false },
  { id: 'construction', name: 'Construction Materials', rate: 1.9, fragile: 0.0, temp: false, heavy: true },
  { id: 'vehicles', name: 'Vehicles', rate: 2.8, fragile: 0.5, temp: false, heavy: true },
  { id: 'industrial', name: 'Industrial Equipment', rate: 2.6, fragile: 0.3, temp: false, heavy: true },
  { id: 'timber', name: 'Timber', rate: 2.0, fragile: 0.0, temp: false, heavy: true },
  { id: 'agri', name: 'Agricultural Goods', rate: 1.8, fragile: 0.2, temp: false, heavy: false },
  { id: 'fragile', name: 'Fragile Goods', rate: 3.6, fragile: 1.0, temp: false, heavy: false },
  { id: 'refrigerated', name: 'Refrigerated Goods', rate: 3.2, fragile: 0.4, temp: true, heavy: false },
  { id: 'oversize', name: 'Oversized Load', rate: 4.4, fragile: 0.2, temp: false, heavy: true },
  { id: 'liquid', name: 'Liquid Bulk', rate: 2.5, fragile: 0.1, temp: false, heavy: true },
];

// Which cargo fits which trailer shape
export const CARGO_TRAILERS = {
  food: ['box', 'reefer'],
  construction: ['flatbed', 'box', 'container'],
  vehicles: ['flatbed', 'box', 'container'],
  industrial: ['flatbed', 'box', 'container', 'lowloader'],
  timber: ['logging', 'flatbed'],
  agri: ['box', 'flatbed', 'reefer'],
  fragile: ['box', 'reefer'],
  refrigerated: ['reefer'],
  oversize: ['lowloader', 'heavy'],
  liquid: ['tanker'],
};

// ---------------------------------------------------------------------------
// WORLD: fictional region "Aurelia"
// Coordinates are metres on the XZ plane (x east, z south).
// ---------------------------------------------------------------------------
export const CITIES = [
  { id: 'veltora', name: 'Veltora', x: -7200, z: -5600, size: 1500, tier: 'Metropolis', pop: '1.4 M', facilities: ['dealer', 'garage', 'service', 'fuel', 'rest', 'warehouse', 'terminal', 'toll'] },
  { id: 'nordhaven', name: 'Nordhaven', x: 4160, z: -9440, size: 1200, tier: 'City', pop: '310 K', facilities: ['garage', 'service', 'fuel', 'rest', 'warehouse', 'port', 'airport', 'toll'] },
  { id: 'corvane', name: 'Port Corvane', x: 9440, z: 1920, size: 1200, tier: 'Port City', pop: '260 K', facilities: ['dealer', 'service', 'fuel', 'rest', 'warehouse', 'port', 'terminal', 'toll'] },
  { id: 'aldenbrook', name: 'Aldenbrook', x: 1120, z: 6080, size: 900, tier: 'Town', pop: '48 K', facilities: ['fuel', 'rest', 'service', 'warehouse', 'garage'] },
  { id: 'steinbach', name: 'Steinbach', x: -7840, z: 6560, size: 850, tier: 'Mountain Town', pop: '22 K', facilities: ['fuel', 'rest', 'service', 'warehouse'] },
  { id: 'marlow', name: 'Marlow', x: 12160, z: -4160, size: 600, tier: 'Village', pop: '4 K', facilities: ['fuel', 'rest'] },
  { id: 'fennwick', name: 'Fennwick', x: -2080, z: -640, size: 700, tier: 'Village', pop: '7 K', facilities: ['fuel', 'rest', 'warehouse'] },
];

// Highway ring + spurs. Node ids are city ids.
export const HIGHWAYS = [
  ['veltora', 'nordhaven'],
  ['nordhaven', 'marlow'],
  ['marlow', 'corvane'],
  ['corvane', 'aldenbrook'],
  ['aldenbrook', 'steinbach'],
  ['steinbach', 'veltora'],
  ['veltora', 'fennwick'],
  ['fennwick', 'aldenbrook'],
  ['nordhaven', 'corvane'],
  ['veltora', 'aldenbrook'],
];

export const ECONOMY = {
  startMoney: 12500,
  loanRate: 0.06, // annual
  fuelPrice: 1.72, // per litre
  insurancePerDay: 38,
  tollPerCrossing: 12,
  repairPerPercent: 190, // cost to fully repair a 100% damaged truck
  xpPerKm: 2.2,
  xpPerDelivery: 120,
  levelXp: 1500,
  driverSalaryPerDay: 140,
  garagePrice: 145000,
  garageDailyCost: 260,
  reputationStart: 50,
  cargoValuePerTonKm: 1.0,
  latePenalty: 0.35,
  damagePenalty: 0.45,
};

export const WEATHER = ['clear', 'cloudy', 'overcast', 'rain', 'heavyrain', 'fog', 'thunderstorm', 'snow'];

export const GRAPHICS_PRESETS = {
  low: { label: 'Low', pixelRatio: 0.75, shadows: false, shadowSize: 1024, fogDensity: 0.7, drawDistance: 3500, traffic: 0.4, aa: false, bloom: false },
  medium: { label: 'Medium', pixelRatio: 1, shadows: true, shadowSize: 1024, fogDensity: 1.0, drawDistance: 5500, traffic: 0.65, aa: false, bloom: false },
  high: { label: 'High', pixelRatio: 1, shadows: true, shadowSize: 2048, fogDensity: 1.0, drawDistance: 7500, traffic: 0.85, aa: true, bloom: false },
  epic: { label: 'Epic', pixelRatio: 1.25, shadows: true, shadowSize: 2048, fogDensity: 1.0, drawDistance: 9500, traffic: 1.0, aa: true, bloom: true },
  cinematic: { label: 'Cinematic', pixelRatio: 1.5, shadows: true, shadowSize: 4096, fogDensity: 1.15, drawDistance: 12000, traffic: 1.0, aa: true, bloom: true },
};
