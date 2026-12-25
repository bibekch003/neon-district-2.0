import { CITIES, TRUCKS, TRAILERS, CARGO, GRAPHICS_PRESETS, ECONOMY, WEATHER } from './config.js';
import { generateJobMarket, cityById, formatMoney, newTruck } from './career.js';

const PAINTS = [0x1b4fa0, 0xb3171f, 0x2f6b3a, 0x6b6f76, 0xe2e5ea, 0x111111, 0xff7a00, 0x7d3fa0, 0xd8b23a, 0x2f7fd0];

export class UI {
  constructor(game) {
    this.game = game;
    this.panel = null;
    this.minimapCtx = document.getElementById('minimap').getContext('2d');
    this._bind();
  }

  _bind() {
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      this._action(el.dataset.action, el);
    });
    window.addEventListener('mousemove', (e) => {
      this.game.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
    });
  }

  _action(action, el) {
    const g = this.game;
    const s = g.career.state;
    switch (action) {
      case 'continue':
        g.continueGame();
        break;
      case 'newgame':
        g.newGame();
        break;
      case 'career':
        g.startMode('career');
        break;
      case 'quick':
        g.startMode('quick');
        break;
      case 'freeroam':
        g.startMode('freeroam');
        break;
      case 'garage':
        this.openPanel('garage');
        break;
      case 'company':
        this.openPanel('company');
        break;
      case 'settings':
        this.openPanel('settings');
        break;
      case 'exit':
        this.toast('Close the browser tab to exit (or Alt+F4 in fullscreen)');
        break;
      case 'resume':
        g.togglePause();
        break;
      case 'open-map':
        this.openPanel('map');
        break;
      case 'open-jobs':
        this.openPanel('jobs');
        break;
      case 'open-garage':
        this.openPanel('garage');
        break;
      case 'open-company':
        this.openPanel('company');
        break;
      case 'open-settings':
        this.openPanel('settings');
        break;
      case 'save-game':
        g._syncTruckRecord();
        g.career.save();
        this.toast('Game saved');
        break;
      case 'to-menu':
        g.toMenu();
        break;
      case 'close-panel':
        this.closeAllPanels();
        if (g.state === 'playing' && g.paused) {
          document.getElementById('panel-pause').classList.remove('hidden');
        }
        break;
      case 'refresh-jobs':
        this._refreshJobs();
        break;
      case 'accept-job':
        this._acceptJob(el.dataset.job);
        break;
      case 'cancel-job':
        g.cancelJob();
        this._renderJobs();
        break;
      case 'mode':
        g.startMode(el.dataset.mode);
        break;
      case 'result-continue':
        document.getElementById('panel-result').classList.add('hidden');
        if (g.paused) g.togglePause();
        break;
      case 'result-menu':
        document.getElementById('panel-result').classList.add('hidden');
        g.toMenu();
        break;
      case 'select-truck':
        s.currentTruck = Number(el.dataset.idx);
        g._spawnPlayerTruck();
        this._renderGarage();
        this.toast('Active truck changed');
        break;
      case 'repair-truck': {
        const r = g.career.repairTruck(s.trucks[Number(el.dataset.idx)]);
        this.toast(r.ok ? 'Repaired for ' + formatMoney(r.cost) : r.msg);
        this._renderGarage();
        break;
      }
      case 'refuel-truck': {
        const rec = s.trucks[Number(el.dataset.idx)];
        const r = g.career.refuel(rec, 999);
        this.toast(r.ok ? `Refuelled ${Math.round(r.litres)} L for ${formatMoney(r.cost)}` : r.msg);
        this._renderGarage();
        break;
      }
      case 'sell-truck': {
        const r = g.career.sellTruck(s.trucks[Number(el.dataset.idx)].uid);
        this.toast(r.ok ? 'Sold for ' + formatMoney(r.value) : r.msg);
        this._renderGarage();
        break;
      }
      case 'paint-truck': {
        const idx = Number(el.dataset.idx);
        const rec = s.trucks[idx];
        if (s.money < 600) { this.toast('Paint job costs €600'); break; }
        s.money -= 600;
        rec.paint = el.dataset.color !== undefined ? Number(el.dataset.color) : PAINTS[Math.floor(Math.random() * PAINTS.length)];
        if (idx === s.currentTruck) g._spawnPlayerTruck();
        this._renderGarage();
        this.toast('New paint applied');
        break;
      }
      case 'buy-truck': {
        const specId = el.dataset.spec;
        const paint = PAINTS[Math.floor(Math.random() * PAINTS.length)];
        const r = g.career.buyTruck(specId, paint);
        this.toast(r.ok ? 'Purchased ' + TRUCKS.find((t) => t.id === specId).brand + ' ' + TRUCKS.find((t) => t.id === specId).name : r.msg);
        this._renderGarage();
        break;
      }
      case 'upgrade-truck': {
        const idx = Number(el.dataset.idx);
        const kind = el.dataset.kind;
        const rec = s.trucks[idx];
        const cost = { engine: 14000, transmission: 11000, tires: 6500, chassis: 9000 }[kind];
        if (rec.upgrades[kind] >= 3) { this.toast('Already at max level'); break; }
        if (s.money < cost) { this.toast('Not enough money'); break; }
        s.money -= cost;
        rec.upgrades[kind]++;
        if (idx === s.currentTruck) g._spawnPlayerTruck();
        this._renderGarage();
        this.toast(kind + ' upgraded to level ' + rec.upgrades[kind]);
        break;
      }
      case 'hire-driver': {
        const names = ['A. Kovac', 'M. Lindqvist', 'R. Duarte', 'S. Petrov', 'L. Moreau', 'J. Bauer'];
        const r = g.career.hireDriver(names[s.drivers.length % names.length]);
        this.toast(r.ok ? 'Driver hired' : r.msg);
        this._renderCompany();
        break;
      }
      case 'fire-driver':
        g.career.fireDriver(Number(el.dataset.idx));
        this._renderCompany();
        break;
      case 'buy-garage':
        {
          const r = g.career.buyGarage(el.dataset.city);
          this.toast(r.ok ? 'Garage purchased in ' + cityById(el.dataset.city).name : r.msg);
          this._renderCompany();
        }
        break;
      case 'take-loan':
        {
          const r = g.career.takeLoan(50000);
          this.toast(r.ok ? 'Loan of €50,000 received' : r.msg);
          this._renderCompany();
        }
        break;
      case 'repay-loan':
        {
          const r = g.career.repayLoan();
          this.toast(r.ok ? 'Loan repaid: ' + formatMoney(r.paid) : r.msg);
          this._renderCompany();
        }
        break;
    }
    if (el.dataset.gfx) {
      s.settings.graphics = el.dataset.gfx;
      g.ui.applyGraphics(s.settings.graphics);
      this._renderSettings();
    }
  }

  // -----------------------------------------------------------------------
  refreshMenu() {
    const s = this.game.career.state;
    const hasSave = localStorage.getItem('roadking_save_v1');
    const info = document.getElementById('menu-info');
    info.innerHTML = `
      <div style="margin-bottom:12px"><b>PROFILE</b></div>
      <div>Money: <b>${formatMoney(s.money)}</b></div>
      <div>Level ${s.level} · ${s.xp} XP · Reputation ${Math.round(s.reputation)}</div>
      <div>Deliveries: ${s.completedJobs} · Fleet: ${s.trucks.length} truck(s)</div>
      <div>Day ${s.day} · ${String(Math.floor(s.hour)).padStart(2, '0')}:00</div>
      <div style="margin:18px 0 8px"><b>GAME MODES</b></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">
        <button class="btn small ghost" data-action="mode" data-mode="timechallenge">Time Challenge</button>
        <button class="btn small ghost" data-action="mode" data-mode="heavycargo">Heavy Cargo</button>
        <button class="btn small ghost" data-action="mode" data-mode="parking">Parking Challenge</button>
        <button class="btn small ghost" data-action="mode" data-mode="convoy">Convoy Mode</button>
        <button class="btn small ghost" data-action="mode" data-mode="school">Driving School</button>
      </div>
      <div style="margin-top:14px"><b>NEW IN 2.0</b></div>
      <div style="font-size:12px;line-height:1.5">Bridges &amp; tunnels · ports, airport, dealerships, rest stops · detailed trucks with working mirrors, indicators (Z/X), wipers, brake lights · fixed-timestep physics with clutch, brake fade, ABS and wheel slip · lane-changing traffic · sky dome, clouds, stars and reflections · richer engine audio</div>
      <div style="margin-top:12px;color:#5b6b80">${hasSave ? 'Save file detected.' : 'No save yet.'}</div>
    `;
  }

  // -----------------------------------------------------------------------
  applyGraphics(key) {
    const p = GRAPHICS_PRESETS[key] || GRAPHICS_PRESETS.high;
    const g = this.game;
    if (!g.renderer) return;
    g.renderer.setPixelRatio(Math.min(window.devicePixelRatio, p.pixelRatio));
    g.renderer.shadowMap.enabled = p.shadows;
    g.weather.sun.shadow.mapSize.set(p.shadowSize, p.shadowSize);
    if (g.weather.sun.shadow.map) {
      g.weather.sun.shadow.map.dispose();
      g.weather.sun.shadow.map = null;
    }
    g.camera.far = p.drawDistance;
    g.camera.updateProjectionMatrix();
    g.traffic.setDensity(p.traffic * (g.career.state.settings.trafficDensity ?? 1));
  }

  // -----------------------------------------------------------------------
  updateHud(dt) {
    const g = this.game;
    const p = g.physics;
    const s = g.career.state;
    if (!p) return;
    document.getElementById('speed').textContent = Math.round(p.kmh);
    document.getElementById('gear').textContent = p.gear === -1 ? 'R' : p.gear === 0 ? 'N' : p.gear;
    document.getElementById('rpm-gauge').style.height = Math.min(100, (p.rpm / 2500) * 100) + '%';
    const spec = p.spec;
    document.getElementById('fuel-gauge').style.height = Math.min(100, (p.fuel / spec.fuelTank) * 100) + '%';
    document.getElementById('air-gauge').style.height = Math.min(100, (p.airPressure / 8.5) * 100) + '%';
    let cond = 0;
    for (const k in p.condition) cond += p.condition[k];
    document.getElementById('dmg-gauge').style.height = (cond / 5) + '%';
    document.getElementById('hud-money').textContent = formatMoney(s.money);
    document.getElementById('hud-level').textContent = `Lv ${s.level} · ${Math.round(s.xp)} XP · Rep ${Math.round(s.reputation)}`;
    const hh = String(Math.floor(g.weather.hour)).padStart(2, '0');
    const mm = String(Math.floor((g.weather.hour % 1) * 60)).padStart(2, '0');
    document.getElementById('hud-time').textContent = `Day ${s.day} · ${hh}:${mm}`;
    document.getElementById('hud-weather').textContent =
      (g.weather.type || 'clear').toUpperCase() + ' · ' + (g.weather.isNight ? 'NIGHT' : 'DAY');

    // speed limit
    const near = g.world.nearestEdge(p.x, p.z, 40);
    const limit = near ? near.edge.limit : 30;
    document.getElementById('limit').textContent = limit;

    // job HUD
    const job = s.activeJob;
    const routeEl = document.getElementById('job-route');
    const detailEl = document.getElementById('job-detail');
    const etaEl = document.getElementById('job-eta');
    const bar = document.getElementById('job-progress');
    if (job) {
      const target = job.stops[g.jobProgress.stopIndex];
      const tc = cityById(target);
      routeEl.textContent = `${cityById(job.from).name} → ${tc.name}`;
      detailEl.textContent = `${job.cargoName} · ${job.weight} kg · ${job.distanceKm} km · ${formatMoney(job.pay)}`;
      const d = g.distToTarget ?? 0;
      const totalM = Math.max(1, job.distanceKm * 1000);
      bar.style.width = Math.max(0, Math.min(100, 100 - (d / totalM) * 100)) + '%';
      const hrs = job.hoursLeft;
      etaEl.textContent = `Distance to stop: ${(d / 1000).toFixed(1)} km · Time left: ${hrs > 0 ? hrs.toFixed(1) + ' h' : 'LATE'} · Cargo damage: ${Math.round(p.cargoDamage)}%`;
    } else if (g.objective) {
      routeEl.textContent = 'OBJECTIVE';
      detailEl.textContent = g.objective.label || '';
      const d = g.distToTarget ?? 0;
      bar.style.width = Math.max(0, Math.min(100, 100 - d / 4)) + '%';
      etaEl.textContent = `Distance: ${d.toFixed(0)} m · Stop inside the marker`;
    } else {
      routeEl.textContent = 'FREE ROAM';
      detailEl.textContent = 'Press J for the job market';
      bar.style.width = '0%';
      etaEl.textContent = '';
    }

    // warnings
    const warns = [];
    if (p.kmh > limit + 5) warns.push('SPEED LIMIT ' + limit);
    if (p.fuel < spec.fuelTank * 0.1) warns.push('LOW FUEL');
    if (p.airPressure < 5) warns.push('LOW AIR PRESSURE');
    if (p.condition.engine < 25) warns.push('ENGINE DAMAGE');
    if (p.jackknifed) warns.push('JACKKNIFE — EASE OFF');
    if (p.cargoDamage > 25) warns.push('CARGO DAMAGED');
    if (job && job.hoursLeft < 0) warns.push('DELIVERY LATE');
    const wEl = document.getElementById('hud-warnings');
    const sig = warns.join('|');
    if (sig !== this._warnSig) {
      this._warnSig = sig;
      wEl.innerHTML = warns.map((w) => `<div class="warn">${w}</div>`).join('');
    }

    // minimap (draw every other frame for performance)
    this._mmFrame = (this._mmFrame || 0) + 1;
    if (this._mmFrame % 2 === 0) this._drawMinimap();
  }

  _drawMinimap() {
    const g = this.game;
    const ctx = this.minimapCtx;
    const W = 200;
    const worldSize = 30000;
    const scale = W / worldSize;
    const cx = W / 2;
    const cy = W / 2;
    ctx.clearRect(0, 0, W, W);
    ctx.fillStyle = '#0b131d';
    ctx.fillRect(0, 0, W, W);

    // roads
    ctx.strokeStyle = '#31465f';
    ctx.lineWidth = 1;
    for (const e of g.world.edges) {
      ctx.beginPath();
      for (let i = 0; i < e.pts.length; i++) {
        const p = e.pts[i];
        const x = cx + p.x * scale;
        const y = cy + p.z * scale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // cities
    for (const c of CITIES) {
      const x = cx + c.x * scale;
      const y = cy + c.z * scale;
      ctx.fillStyle = c.tier === 'Metropolis' ? '#f5b942' : c.tier === 'City' || c.tier === 'Port City' ? '#8fa0b5' : '#5f7188';
      ctx.beginPath();
      ctx.arc(x, y, c.tier === 'Metropolis' ? 4 : 2.6, 0, Math.PI * 2);
      ctx.fill();
      if (c.tier === 'Metropolis' || c.tier === 'City' || c.tier === 'Port City') {
        ctx.fillStyle = '#8fa0b5';
        ctx.font = '8px sans-serif';
        ctx.fillText(c.name, x + 5, y + 3);
      }
    }
    // destination
    if (g.dest) {
      const x = cx + g.dest.x * scale;
      const y = cy + g.dest.z * scale;
      ctx.strokeStyle = '#35e0ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // player
    if (g.physics) {
      const x = cx + g.physics.x * scale;
      const y = cy + g.physics.z * scale;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-g.physics.yaw);
      ctx.fillStyle = '#39d98a';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4, 5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // view border
    ctx.strokeStyle = '#26344a';
    ctx.strokeRect(0.5, 0.5, W - 1, W - 1);
  }

  _drawBigMap() {
    const g = this.game;
    const canvas = document.getElementById('bigmap');
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const scale = Math.min(W, H) / 30000;
    const cx = W / 2;
    const cy = H / 2;
    ctx.fillStyle = '#0b131d';
    ctx.fillRect(0, 0, W, H);
    for (const e of g.world.edges) {
      ctx.strokeStyle = e.kind === 'highway' ? '#3f5d80' : e.kind === 'country' ? '#31465f' : '#22303f';
      ctx.lineWidth = e.kind === 'highway' ? 2 : 1;
      ctx.beginPath();
      for (let i = 0; i < e.pts.length; i++) {
        const p = e.pts[i];
        const x = cx + p.x * scale;
        const y = cy + p.z * scale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (const c of CITIES) {
      const x = cx + c.x * scale;
      const y = cy + c.z * scale;
      ctx.fillStyle = c.tier === 'Metropolis' ? '#f5b942' : '#c9d6e4';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '12px sans-serif';
      ctx.fillText(c.name, x + 8, y + 4);
    }
    if (g.physics) {
      const x = cx + g.physics.x * scale;
      const y = cy + g.physics.z * scale;
      ctx.fillStyle = '#39d98a';
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (g.currentRoute) {
      ctx.strokeStyle = '#35e0ff';
      ctx.lineWidth = 3;
      for (const step of g.currentRoute.path) {
        ctx.beginPath();
        step.edge.pts.forEach((p, i) => {
          const x = cx + p.x * scale;
          const y = cy + p.z * scale;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
    }
    canvas.onclick = (ev) => {
      const r = canvas.getBoundingClientRect();
      const mx = ev.clientX - r.left - cx;
      const my = ev.clientY - r.top - cy;
      let best = null;
      let bd = 1e9;
      for (const c of CITIES) {
        const d = Math.hypot(c.x * scale - mx, c.z * scale - my);
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      if (best && bd < 60) {
        const fromNode = g.world.nearestNode(g.physics.x, g.physics.z);
        const toNode = g.world.nearestNode(best.x, best.z);
        if (fromNode && toNode) {
          const r2 = g.world.route(fromNode.id, toNode.id);
          g.currentRoute = r2;
          g.world.showRoute(r2);
          this.toast(`Route planned to ${best.name}: ${(r2 ? r2.length / 1000 : 0).toFixed(0)} km`);
          this._drawBigMap();
        }
      }
    };
  }

  // -----------------------------------------------------------------------
  openPanel(name) {
    if (this.game.state !== 'playing') {
      // from main menu, allow garage/company/settings as read-only views
    }
    this.closeAllPanels();
    const el = document.getElementById('panel-' + name);
    if (!el) return;
    el.classList.remove('hidden');
    this.panel = name;
    document.getElementById('panel-pause').classList.add('hidden');
    if (name === 'map') this._drawBigMap();
    if (name === 'jobs') this._renderJobs();
    if (name === 'garage') this._renderGarage();
    if (name === 'company') this._renderCompany();
    if (name === 'settings') this._renderSettings();
    if (this.game.state === 'playing') this.game.paused = true;
  }

  closeAllPanels() {
    for (const id of ['panel-map', 'panel-jobs', 'panel-garage', 'panel-company', 'panel-settings', 'panel-pause', 'panel-result']) {
      document.getElementById(id).classList.add('hidden');
    }
    this.panel = null;
    if (this.game.state === 'playing' && this.game.paused) {
      // caller decides whether to resume
    }
  }

  _refreshJobs() {
    const s = this.game.career.state;
    const sel = document.getElementById('jobs-origin');
    s.jobMarketCity = sel.value;
    s.jobMarket = generateJobMarket(sel.value, 8);
    this._renderJobs();
    this.toast('New offers generated for ' + cityById(sel.value).name);
  }

  _renderJobs() {
    const g = this.game;
    const s = g.career.state;
    const sel = document.getElementById('jobs-origin');
    if (!sel.options.length) {
      for (const c of CITIES) {
        const o = document.createElement('option');
        o.value = c.id;
        o.textContent = c.name;
        sel.appendChild(o);
      }
    }
    sel.value = s.jobMarketCity || s.lastCity || 'veltora';
    if (!s.jobMarket || !s.jobMarket.length || s.jobMarketCity !== sel.value) {
      s.jobMarketCity = sel.value;
      s.jobMarket = generateJobMarket(sel.value, 8);
    }
    document.getElementById('jobs-hint').textContent = 'Accept a contract, then drive to the destination marker and stop inside it.';
    const cur = document.getElementById('jobs-current');
    if (s.activeJob) {
      cur.innerHTML = `Active: ${s.activeJob.cargoName} → ${cityById(s.activeJob.stops[s.activeJob.stops.length - 1]).name} <button class="btn small ghost" data-action="cancel-job">Cancel job</button>`;
    } else cur.textContent = '';

    const list = document.getElementById('jobs-list');
    list.innerHTML = s.jobMarket
      .map((j) => {
        const canTake = !s.activeJob;
        const cargo = CARGO.find((c) => c.id === j.cargoId);
        const trailer = TRAILERS.find((t) => t.id === j.trailerId);
        const tags = [
          `<span class="pill">${j.distanceKm} km</span>`,
          `<span class="pill">${j.weight} kg</span>`,
          `<span class="pill">${j.deadlineHours} h</span>`,
          j.fragile > 0.6 ? '<span class="pill" style="color:#ff9a5a">FRAGILE</span>' : '',
          j.temp ? '<span class="pill" style="color:#7fd8ff">REEFER</span>' : '',
          j.heavy ? '<span class="pill" style="color:#ffd45a">HEAVY</span>' : '',
          j.multiStop ? `<span class="pill">MULTI-STOP: ${j.stops.map((x) => cityById(x).name).join(' → ')}</span>` : '',
          j.special ? '<span class="pill" style="color:#ff7a7a">SPECIAL TRANSPORT</span>' : '',
        ].join('');
        return `<div class="card">
          <h3>${cityById(j.from).name} → ${cityById(j.stops[j.stops.length - 1]).name}</h3>
          <div class="meta">${j.cargoName} · ${trailer.name}<br>${cargo ? 'Rate €' + cargo.rate + '/t·km' : ''}</div>
          <div class="price">${formatMoney(j.pay)}</div>
          <div>${tags}</div>
          <div class="row">
            <button class="btn small" data-action="accept-job" data-job="${j.id}" ${canTake ? '' : 'disabled'}>Accept contract</button>
          </div>
        </div>`;
      })
      .join('');
  }

  _acceptJob(id) {
    const g = this.game;
    const s = g.career.state;
    const job = s.jobMarket.find((j) => j.id === id);
    if (!job) return;
    g.startJob(job);
    s.jobMarket = s.jobMarket.filter((j) => j.id !== id);
  }

  _renderGarage() {
    const g = this.game;
    const s = g.career.state;
    const list = document.getElementById('garage-list');
    list.innerHTML = s.trucks
      .map((t, i) => {
        const spec = TRUCKS.find((x) => x.id === t.specId);
        const cond = Object.values(t.condition).reduce((a, b) => a + b, 0) / 5;
        return `<div class="card" style="${i === s.currentTruck ? 'border-color:var(--accent)' : ''}">
          <h3>${spec.brand} ${spec.name} ${i === s.currentTruck ? '<span class="pill" style="color:var(--accent)">ACTIVE</span>' : ''}</h3>
          <div class="meta">${spec.cls} · ${spec.axles} · ${spec.power} hp · ${spec.gears}-speed<br>
          Fuel ${Math.round(t.fuel)}/${spec.fuelTank} L · Odo ${Math.round(t.odometer)} km · Condition ${Math.round(cond)}%<br>
          Upgrades — engine ${t.upgrades.engine}/3 · gearbox ${t.upgrades.transmission}/3 · tyres ${t.upgrades.tires}/3 · chassis ${t.upgrades.chassis}/3</div>
          <div class="row">
            <button class="btn small" data-action="select-truck" data-idx="${i}">Drive</button>
            <button class="btn small ghost" data-action="repair-truck" data-idx="${i}">Repair (${formatMoney(g.career.repairCost(t))})</button>
            <button class="btn small ghost" data-action="refuel-truck" data-idx="${i}">Refuel</button>
            <button class="btn small ghost" data-action="paint-truck" data-idx="${i}">Repaint (€600)</button>
            ${PAINTS.map((p) => `<button class="btn small ghost" title="Paint #${p.toString(16)}" data-action="paint-truck" data-idx="${i}" data-color="${p}" style="width:22px;height:22px;padding:0;background:#${p.toString(16).padStart(6, '0')}"></button>`).join('')}
            <button class="btn small ghost" data-action="upgrade-truck" data-idx="${i}" data-kind="engine">Engine + (€14k)</button>
            <button class="btn small ghost" data-action="upgrade-truck" data-idx="${i}" data-kind="transmission">Gearbox + (€11k)</button>
            <button class="btn small ghost" data-action="upgrade-truck" data-idx="${i}" data-kind="tires">Tyres + (€6.5k)</button>
            <button class="btn small ghost" data-action="upgrade-truck" data-idx="${i}" data-kind="chassis">Chassis + (€9k)</button>
            <button class="btn small ghost" data-action="sell-truck" data-idx="${i}">Sell</button>
          </div>
        </div>`;
      })
      .join('');

    const dealer = document.getElementById('dealer-list');
    dealer.innerHTML = TRUCKS.map(
      (spec) => `<div class="card">
        <h3>${spec.brand} ${spec.name}</h3>
        <div class="meta">${spec.cls} · ${spec.axles} · ${spec.cab}<br>${spec.power} hp · ${spec.torque} Nm · ${spec.gears}-speed · ${spec.fuelTank} L · ${spec.consumption} L/100 km<br>${spec.desc}</div>
        <div class="price">${formatMoney(spec.price)}</div>
        <div class="row"><button class="btn small" data-action="buy-truck" data-spec="${spec.id}" ${s.money < spec.price ? 'disabled' : ''}>Buy</button></div>
      </div>`
    ).join('');
  }

  _renderCompany() {
    const g = this.game;
    const s = g.career.state;
    const body = document.getElementById('company-body');
    body.innerHTML = `
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr))">
        <div class="card">
          <h3>FINANCES</h3>
          <div class="kv"><span>Cash</span><span>${formatMoney(s.money)}</span></div>
          <div class="kv"><span>Daily costs</span><span>${formatMoney(ECONOMY.insurancePerDay + s.trucks.length * 22 + s.garages.length * 45 + s.drivers.reduce((a, d) => a + d.salary, 0))}</span></div>
          <div class="kv"><span>Loan</span><span>${s.loan.amount > 0 ? formatMoney(s.loan.amount) + ' · ' + s.loan.daysLeft + ' days' : 'None'}</span></div>
          <div class="kv"><span>Total revenue</span><span>${formatMoney(s.stats.revenue)}</span></div>
          <div class="kv"><span>Fuel spent</span><span>${formatMoney(s.stats.fuel)}</span></div>
          <div class="kv"><span>Repairs spent</span><span>${formatMoney(s.stats.repairs)}</span></div>
          <div class="row">
            <button class="btn small" data-action="take-loan">Take €50,000 loan</button>
            <button class="btn small ghost" data-action="repay-loan">Repay loan</button>
          </div>
        </div>
        <div class="card">
          <h3>DRIVERS (${s.drivers.length}/6)</h3>
          ${s.drivers.length ? s.drivers.map((d, i) => `<div class="kv"><span>${d.name} · skill ${d.skill.toFixed(1)}</span><span>${formatMoney(d.salary)}/day <button class="btn small ghost" data-action="fire-driver" data-idx="${i}">Fire</button></span></div>`).join('') : '<div class="meta">No drivers yet. Each driver earns ~€420–800/day and costs their salary.</div>'}
          <div class="row"><button class="btn small" data-action="hire-driver">Hire driver</button></div>
        </div>
        <div class="card">
          <h3>GARAGES (${s.garages.length})</h3>
          ${CITIES.map((c) => `<div class="kv"><span>${c.name}</span><span>${s.garages.includes(c.id) ? 'OWNED' : `<button class="btn small ghost" data-action="buy-garage" data-city="${c.id}" ${s.money < ECONOMY.garagePrice ? 'disabled' : ''}>Buy ${formatMoney(ECONOMY.garagePrice)}</button>`}</span></div>`).join('')}
        </div>
        <div class="card">
          <h3>STATISTICS</h3>
          <div class="kv"><span>Deliveries</span><span>${s.stats.deliveries}</span></div>
          <div class="kv"><span>Distance driven</span><span>${Math.round(s.stats.km)} km</span></div>
          <div class="kv"><span>Level</span><span>${s.level} (${s.xp} XP)</span></div>
          <div class="kv"><span>Reputation</span><span>${Math.round(s.reputation)}</span></div>
        </div>
      </div>`;
  }

  _renderSettings() {
    const g = this.game;
    const st = g.career.state.settings;
    const body = document.getElementById('settings-body');
    body.innerHTML = `
      <div class="settings-row"><span>Graphics preset</span>
        <span>${Object.keys(GRAPHICS_PRESETS).map((k) => `<button class="btn small ${st.graphics === k ? '' : 'ghost'}" data-gfx="${k}">${GRAPHICS_PRESETS[k].label}</button>`).join(' ')}</span>
      </div>
      <div class="settings-row"><span>Field of view <b id="fov-val">${st.fov}</b>°</span>
        <input type="range" id="set-fov" min="50" max="95" value="${st.fov}" />
      </div>
      <div class="settings-row"><span>Volume</span>
        <input type="range" id="set-vol" min="0" max="100" value="${Math.round(st.volume * 100)}" />
      </div>
      <div class="settings-row"><span>Traffic density</span>
        <input type="range" id="set-traffic" min="0" max="100" value="${Math.round(st.trafficDensity * 100)}" />
      </div>
      <div class="settings-row"><span>Transmission</span>
        <select id="set-trans">
          <option value="auto" ${st.transmission !== 'manual' ? 'selected' : ''}>Automatic</option>
          <option value="manual" ${st.transmission === 'manual' ? 'selected' : ''}>Manual (R / Q to shift, hold Shift = clutch)</option>
        </select>
      </div>
      <div class="settings-row"><span>Camera</span>
        <select id="set-cam">
          ${['chase', 'cockpit', 'cinematic', 'passenger'].map((c) => `<option ${st.camera === c ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
      </div>
      <div class="settings-row"><span>Mouse steering</span>
        <input type="checkbox" id="set-mouse" ${st.mouseSteer ? 'checked' : ''} />
      </div>
      <div class="settings-row"><span>Weather (demo override)</span>
        <select id="set-weather">${WEATHER.map((w) => `<option ${g.weather.type === w ? 'selected' : ''}>${w}</option>`).join('')}</select>
      </div>
      <div class="settings-row"><span>Time of day</span>
        <input type="range" id="set-hour" min="0" max="23" value="${Math.floor(g.weather.hour)}" />
      </div>`;

    const bind = (id, ev, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(ev, fn);
    };
    bind('set-fov', 'input', (e) => {
      st.fov = Number(e.target.value);
      document.getElementById('fov-val').textContent = st.fov;
      g.camera.fov = st.fov;
      g.camera.updateProjectionMatrix();
    });
    bind('set-vol', 'input', (e) => {
      st.volume = Number(e.target.value) / 100;
      if (g.audio.master) g.audio.master.gain.value = st.volume;
      g.audio.setMuted(st.volume === 0);
    });
    bind('set-traffic', 'input', (e) => {
      st.trafficDensity = Number(e.target.value) / 100;
      g.traffic.setDensity(st.trafficDensity * (GRAPHICS_PRESETS[st.graphics]?.traffic ?? 1));
    });
    bind('set-trans', 'change', (e) => {
      st.transmission = e.target.value;
      if (g.physics) g.physics.transmission = st.transmission;
      this.toast('Transmission: ' + st.transmission.toUpperCase());
    });
    bind('set-cam', 'change', (e) => {
      st.camera = e.target.value;
      g.camMode = st.camera;
    });
    bind('set-mouse', 'change', (e) => {
      st.mouseSteer = e.target.checked;
    });
    bind('set-weather', 'change', (e) => {
      g.weather.setWeather(e.target.value);
      g.career.state.weather = e.target.value;
    });
    bind('set-hour', 'input', (e) => {
      g.weather.setTime(Number(e.target.value));
    });
  }

  // -----------------------------------------------------------------------
  toast(msg) {
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  showResult(title, lines, job) {
    document.getElementById('result-title').textContent = title;
    const body = document.getElementById('result-body');
    body.innerHTML =
      (job ? `<div style="color:var(--muted);margin-bottom:8px">${job.cargoName} · ${job.distanceKm} km · ${cityById(job.from).name} → ${cityById(job.stops[job.stops.length - 1]).name}</div>` : '') +
      lines.map(([k, v]) => `<div class="kv"><span>${k}</span><span>${typeof v === 'number' ? formatMoney(v) : v}</span></div>`).join('');
    document.getElementById('panel-result').classList.remove('hidden');
    this.game.paused = true;
  }
}
