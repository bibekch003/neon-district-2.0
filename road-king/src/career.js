import { CITIES, TRUCKS, TRAILERS, CARGO, CARGO_TRAILERS, ECONOMY, GAME, GRAPHICS_PRESETS } from './config.js';

export function cityById(id) {
  return CITIES.find((c) => c.id === id);
}

export function roadDistanceKm(a, b) {
  const ca = cityById(a);
  const cb = cityById(b);
  if (!ca || !cb) return 0;
  const d = Math.hypot(ca.x - cb.x, ca.z - cb.z);
  return Math.round((d * 1.32) / 100) / 10;
}

let jobSeq = 1;

export function makeJob(opts = {}) {
  const from = opts.from || CITIES[Math.floor(Math.random() * CITIES.length)].id;
  let to = opts.to;
  if (!to) {
    do {
      to = CITIES[Math.floor(Math.random() * CITIES.length)].id;
    } while (to === from);
  }
  const cargoId = opts.cargoId || CARGO[Math.floor(Math.random() * CARGO.length)].id;
  const cargo = CARGO.find((c) => c.id === cargoId) || CARGO[0];
  const allowedTrailers = CARGO_TRAILERS[cargo.id] || ['box'];
  const trailerId = opts.trailerId || allowedTrailers[Math.floor(Math.random() * allowedTrailers.length)];
  const trailer = TRAILERS.find((t) => t.id === trailerId) || TRAILERS[0];
  const weight = Math.round((opts.weight || 8000 + Math.random() * Math.min(trailer.cap, 30000) * 0.8) / 100) * 100;
  const distanceKm = roadDistanceKm(from, to);
  const stops = opts.stops || [to];
  let totalKm = distanceKm;
  for (let i = 1; i < stops.length; i++) totalKm += roadDistanceKm(stops[i - 1], stops[i]);

  const urgency = opts.urgency ?? Math.random();
  // 1 game hour = 60 real seconds = 1 km at 60 km/h, so the deadline is expressed in km-equivalent hours
  const deadlineHours = opts.deadlineHours || Math.max(2, Math.round(totalKm * (1.45 - urgency * 0.55) + 1));
  const pay = Math.round(
    totalKm * cargo.rate * (weight / 1000) * 1.55 * trailer.kw +
      totalKm * 1.1 +
      (cargo.fragile > 0.6 ? totalKm * 0.9 : 0) +
      (opts.special ? 2500 : 0)
  );
  return {
    id: 'J' + jobSeq++,
    from,
    to,
    stops,
    cargoId: cargo.id,
    cargoName: cargo.name,
    trailerId: trailer.id,
    trailerName: trailer.name,
    weight,
    distanceKm: Math.round(totalKm * 10) / 10,
    pay,
    deadlineHours,
    hoursLeft: deadlineHours,
    fragile: cargo.fragile,
    temp: cargo.temp,
    heavy: cargo.heavy,
    multiStop: stops.length > 1,
    special: !!opts.special,
    status: 'offered',
    cargoDamage: 0,
    mode: opts.mode || 'career',
    createdAt: Date.now(),
  };
}

export function generateJobMarket(cityId, count = 8) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const special = Math.random() < 0.12;
    const multi = Math.random() < 0.12;
    const j = makeJob({
      from: cityId,
      cargoId: special ? 'oversize' : undefined,
      trailerId: special ? 'lowloader' : undefined,
      special,
    });
    if (multi) {
      const third = CITIES[Math.floor(Math.random() * CITIES.length)].id;
      if (third !== j.from && third !== j.to) {
        j.stops = [j.to, third];
        j.multiStop = true;
        j.distanceKm = Math.round((roadDistanceKm(j.from, j.to) + roadDistanceKm(j.to, third)) * 10) / 10;
        j.pay = Math.round(j.pay * 1.35);
      }
    }
    out.push(j);
  }
  return out;
}

export function defaultState() {
  return {
    version: 1,
    createdAt: Date.now(),
    money: ECONOMY.startMoney,
    xp: 0,
    level: 1,
    reputation: ECONOMY.reputationStart,
    day: 1,
    hour: 8,
    trucks: [],
    currentTruck: 0,
    trailersOwned: ['box'],
    activeJob: null,
    jobMarket: [],
    jobMarketCity: null,
    completedJobs: 0,
    failedJobs: 0,
    garages: [],
    drivers: [],
    loan: { amount: 0, daysLeft: 0 },
    discovered: [],
    stats: { km: 0, revenue: 0, fuel: 0, repairs: 0, tolls: 0, deliveries: 0 },
    settings: {
      graphics: 'high',
      fov: 70,
      volume: 0.7,
      camera: 'chase',
      units: 'metric',
      mouseSteer: false,
      trafficDensity: 1,
      transmission: 'auto',
    },
    weather: 'clear',
    lastCity: 'veltora',
    tutorialDone: false,
  };
}

export function newTruck(specId, paintHex) {
  const spec = TRUCKS.find((t) => t.id === specId) || TRUCKS[0];
  return {
    uid: 'T' + Math.random().toString(36).slice(2, 8),
    specId: spec.id,
    paint: paintHex ?? spec.paint,
    fuel: spec.fuelTank,
    odometer: 0,
    condition: { engine: 100, tires: 100, brakes: 100, suspension: 100, body: 100 },
    upgrades: { engine: 0, transmission: 0, tires: 0, chassis: 0 },
    name: spec.brand + ' ' + spec.name,
  };
}

export class Career {
  constructor(state) {
    this.state = state || defaultState();
  }

  save() {
    try {
      localStorage.setItem(GAME.saveKey, JSON.stringify(this.state));
      return true;
    } catch (e) {
      console.warn('save failed', e);
      return false;
    }
  }

  static load() {
    try {
      const raw = localStorage.getItem(GAME.saveKey);
      if (!raw) return null;
      const s = JSON.parse(raw);
      const base = defaultState();
      return { ...base, ...s, settings: { ...base.settings, ...(s.settings || {}) } };
    } catch (e) {
      return null;
    }
  }

  static hasSave() {
    try {
      return !!localStorage.getItem(GAME.saveKey);
    } catch (e) {
      return false;
    }
  }

  addMoney(n) {
    this.state.money += n;
    if (n > 0) this.state.stats.revenue += n;
  }

  addXp(n) {
    this.state.xp += n;
    const need = this.xpForLevel(this.state.level);
    while (this.state.xp >= need * this.state.level) {
      this.state.level++;
      this.state.money += 1000 * this.state.level;
    }
  }

  xpForLevel(level) {
    return ECONOMY.levelXp;
  }

  levelProgress() {
    const need = this.xpForLevel(this.state.level) * this.state.level;
    return Math.min(1, this.state.xp / need);
  }

  currentTruck() {
    const s = this.state;
    if (!s.trucks.length) return null;
    return s.trucks[Math.min(s.currentTruck, s.trucks.length - 1)];
  }

  buyTruck(specId, paint) {
    const spec = TRUCKS.find((t) => t.id === specId);
    if (!spec) return { ok: false, msg: 'Unknown truck' };
    if (this.state.money < spec.price) return { ok: false, msg: 'Not enough money' };
    this.state.money -= spec.price;
    const t = newTruck(specId, paint);
    this.state.trucks.push(t);
    return { ok: true, truck: t };
  }

  sellTruck(uid) {
    const idx = this.state.trucks.findIndex((t) => t.uid === uid);
    if (idx < 0 || this.state.trucks.length <= 1) return { ok: false, msg: 'You need at least one truck' };
    const t = this.state.trucks[idx];
    const spec = TRUCKS.find((x) => x.id === t.specId);
    const value = Math.round(spec.price * 0.62);
    this.state.trucks.splice(idx, 1);
    this.state.money += value;
    if (this.state.currentTruck >= this.state.trucks.length) this.state.currentTruck = this.state.trucks.length - 1;
    return { ok: true, value };
  }

  repairCost(truck) {
    let pct = 0;
    for (const k in truck.condition) pct += 100 - truck.condition[k];
    return Math.round((pct / 500) * ECONOMY.repairPerPercent * 5);
  }

  repairTruck(truck) {
    const cost = this.repairCost(truck);
    if (this.state.money < cost) return { ok: false, msg: 'Not enough money' };
    this.state.money -= cost;
    for (const k in truck.condition) truck.condition[k] = 100;
    this.state.stats.repairs += cost;
    return { ok: true, cost };
  }

  refuel(truck, litres) {
    const spec = TRUCKS.find((x) => x.id === truck.specId);
    const need = Math.min(litres, spec.fuelTank - truck.fuel);
    const cost = Math.round(need * ECONOMY.fuelPrice * 100) / 100;
    if (this.state.money < cost) return { ok: false, msg: 'Not enough money' };
    this.state.money -= cost;
    truck.fuel += need;
    this.state.stats.fuel += cost;
    return { ok: true, cost, litres: need };
  }

  takeLoan(amount) {
    if (this.state.loan.amount > 0) return { ok: false, msg: 'You already have an active loan' };
    this.state.loan = { amount, daysLeft: 90 };
    this.state.money += amount;
    return { ok: true };
  }

  repayLoan() {
    if (this.state.loan.amount <= 0) return { ok: false, msg: 'No loan' };
    const due = Math.round(this.state.loan.amount * (1 + ECONOMY.loanRate * (this.state.loan.daysLeft / 365)));
    if (this.state.money < due) return { ok: false, msg: 'Not enough money' };
    this.state.money -= due;
    this.state.loan = { amount: 0, daysLeft: 0 };
    return { ok: true, paid: due };
  }

  hireDriver(name, salary) {
    if (this.state.drivers.length >= 6) return { ok: false, msg: 'Max 6 drivers' };
    this.state.drivers.push({ name, salary: salary || ECONOMY.driverSalaryPerDay, skill: 1 + Math.random() * 2, assignedTruck: null, hiredDay: this.state.day });
    return { ok: true };
  }

  fireDriver(index) {
    this.state.drivers.splice(index, 1);
  }

  buyGarage(cityId) {
    if (this.state.garages.includes(cityId)) return { ok: false, msg: 'Already owned' };
    if (this.state.money < ECONOMY.garagePrice) return { ok: false, msg: 'Not enough money' };
    this.state.money -= ECONOMY.garagePrice;
    this.state.garages.push(cityId);
    return { ok: true };
  }

  /** daily settlement: driver income, salaries, insurance, loan */
  endOfDay() {
    const s = this.state;
    s.day++;
    const lines = [];
    const driverIncome = s.drivers.length * Math.round(420 + Math.random() * 380);
    if (driverIncome) {
      s.money += driverIncome;
      lines.push(['Driver contracts', driverIncome]);
    }
    const salaries = s.drivers.reduce((a, d) => a + d.salary, 0);
    if (salaries) {
      s.money -= salaries;
      lines.push(['Driver salaries', -salaries]);
    }
    const insurance = ECONOMY.insurancePerDay + s.trucks.length * 22 + s.garages.length * 45;
    s.money -= insurance;
    lines.push(['Insurance', -insurance]);
    const upkeep = s.garages.length * ECONOMY.garageDailyCost;
    if (upkeep) {
      s.money -= upkeep;
      lines.push(['Garage upkeep', -upkeep]);
    }
    if (s.loan.amount > 0) {
      const interest = Math.round(s.loan.amount * ECONOMY.loanRate / 365);
      s.loan.amount += interest;
      s.loan.daysLeft--;
      lines.push(['Loan interest', -interest]);
    }
    return lines;
  }

  applyPreset(key) {
    this.state.settings.graphics = key;
    return GRAPHICS_PRESETS[key] || GRAPHICS_PRESETS.high;
  }
}

export function formatMoney(n) {
  const sign = n < 0 ? '-' : '';
  return sign + '€' + Math.abs(Math.round(n)).toLocaleString('en-US');
}
