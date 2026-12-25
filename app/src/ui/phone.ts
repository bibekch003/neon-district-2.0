/**
 * In-game smartphone: world map, mission journal, profile and settings.
 */
import { CITY } from '../config';
import { MISSIONS, type MissionDef } from '../missions/missions';

export interface PhoneHost {
  getPlayer(): { x: number; z: number };
  getMissionState(): { activeId: string | null; stepIndex: number; completed: string[] };
  startMission(id: string): void;
  cancelMission(): void;
  setWeather(w: string): void;
  setPreset(p: string): void;
  setVolume(v: number): void;
  setSensitivity(v: number): void;
  getStats(): { money: number; xp: number; level: number };
  getSettings(): { preset: string; volume: number; sensitivity: number; weather: string };
  setWaypoint(x: number, z: number): void;
}

export class Phone {
  private el = document.getElementById('phone')!;
  private mapCanvas = document.getElementById('phoneMap') as HTMLCanvasElement;
  private missionsEl = document.getElementById('phone-missions')!;
  private profileEl = document.getElementById('phone-profile')!;
  private settingsEl = document.getElementById('phone-settings')!;
  private tabs: HTMLElement;
  private active = 'map';
  open = false;

  constructor(private host: PhoneHost) {
    this.tabs = document.getElementById('phoneTabs')!;

    this.tabs.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => this.showTab((b as HTMLElement).dataset.tab!));
    });

    this.mapCanvas.addEventListener('click', (e) => {
      const r = this.mapCanvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * (CITY.radius + 20) * 2 - (CITY.radius + 20);
      const y = ((e.clientY - r.top) / r.height) * (CITY.radius + 20) * 2 - (CITY.radius + 20);
      this.host.setWaypoint(x, y);
      this.refresh();
    });

    this.buildSettings();
  }

  toggle(): void {
    this.open = !this.open;
    this.el.classList.toggle('hidden', !this.open);
    if (this.open) this.refresh();
  }

  showTab(tab: string): void {
    this.active = tab;
    this.tabs.querySelectorAll('button').forEach((b) => {
      (b as HTMLElement).classList.toggle('on', (b as HTMLElement).dataset.tab === tab);
    });
    for (const t of ['map', 'missions', 'profile', 'settings']) {
      document.getElementById('phone-' + t)!.classList.toggle('hidden', t !== tab);
    }
    this.refresh();
  }

  refresh(): void {
    if (!this.open) return;
    if (this.active === 'map') this.drawMap();
    else if (this.active === 'missions') this.renderMissions();
    else if (this.active === 'profile') this.renderProfile();
  }

  private drawMap(): void {
    const c = this.mapCanvas;
    const ctx = c.getContext('2d')!;
    const w = c.width, h = c.height;
    const span = 2 * (CITY.radius + 20);
    const s = w / span;
    const w2m = (v: number) => (v + CITY.radius + 20) * s;

    ctx.fillStyle = '#0a0f16';
    ctx.fillRect(0, 0, w, h);

    const roadPx = (CITY.cell - CITY.block) * s;
    ctx.fillStyle = '#232c38';
    for (const r of CITY.roadCenters) {
      ctx.fillRect(w2m(r) - roadPx / 2, 0, roadPx, h);
      ctx.fillRect(0, w2m(r) - roadPx / 2, w, roadPx);
    }
    ctx.fillStyle = '#151d28';
    for (let bi = -CITY.grid; bi <= CITY.grid; bi++) {
      for (let bj = -CITY.grid; bj <= CITY.grid; bj++) {
        ctx.fillRect(w2m(bi * CITY.cell - CITY.block / 2), w2m(bj * CITY.cell - CITY.block / 2),
          CITY.block * s, CITY.block * s);
      }
    }

    // district labels
    ctx.fillStyle = 'rgba(159,176,194,.75)';
    ctx.font = '600 12px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('NEON DISTRICT', w / 2, 18);

    // mission markers
    const st = this.host.getMissionState();
    for (const m of MISSIONS) {
      const obj = m.objectives[0];
      if (obj.x === undefined || obj.z === undefined) continue;
      const done = st.completed.includes(m.id);
      ctx.fillStyle = done ? 'rgba(95,240,168,.35)' : (m.id === st.activeId ? '#ffb86b' : '#5ff0a8');
      ctx.beginPath();
      ctx.arc(w2m(obj.x), w2m(obj.z), m.id === st.activeId ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // player
    const p = this.host.getPlayer();
    ctx.fillStyle = '#5fe3f5';
    ctx.beginPath();
    ctx.arc(w2m(p.x), w2m(p.z), 4, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderMissions(): void {
    const st = this.host.getMissionState();
    this.missionsEl.innerHTML = '';

    const active = st.activeId ? MISSIONS.find((m) => m.id === st.activeId) : null;
    if (active) {
      const box = document.createElement('div');
      box.className = 'phone-card active';
      box.innerHTML =
        `<b>ACTIVE · CHAPTER ${active.chapter}</b>` +
        `<h4>${active.title}</h4>` +
        `<p>${active.objectives[st.stepIndex]?.text ?? ''}</p>`;
      const btn = document.createElement('button');
      btn.className = 'btn small';
      btn.textContent = 'ABANDON';
      btn.onclick = () => { this.host.cancelMission(); this.refresh(); };
      box.appendChild(btn);
      this.missionsEl.appendChild(box);
    }

    const list = MISSIONS.filter((m) => !st.completed.includes(m.id) && m.id !== st.activeId);
    if (!list.length) {
      const p = document.createElement('p');
      p.textContent = 'No other jobs available right now.';
      this.missionsEl.appendChild(p);
    }
    for (const m of list) {
      const card = document.createElement('div');
      card.className = 'phone-card';
      card.innerHTML =
        `<b>${m.side ? 'SIDE JOB' : 'CHAPTER ' + m.chapter}</b>` +
        `<h4>${m.title}</h4><p>${m.briefing}</p>` +
        `<p class="reward">Reward: $${m.reward.money} · ${m.reward.xp} XP</p>`;
      const btn = document.createElement('button');
      btn.className = 'btn small';
      btn.textContent = st.activeId ? 'BUSY' : 'START';
      btn.disabled = !!st.activeId;
      btn.onclick = () => { this.host.startMission(m.id); this.refresh(); };
      card.appendChild(btn);
      this.missionsEl.appendChild(card);
    }

    if (st.completed.length) {
      const done = document.createElement('div');
      done.className = 'phone-card';
      done.innerHTML = `<b>COMPLETED</b><p>${st.completed
        .map((id) => MISSIONS.find((m) => m.id === id)?.title ?? id)
        .join(' · ')}</p>`;
      this.missionsEl.appendChild(done);
    }
  }

  private renderProfile(): void {
    const s = this.host.getStats();
    this.profileEl.innerHTML =
      `<div class="phone-card"><b>PROFILE</b>` +
      `<h4>Level ${s.level}</h4>` +
      `<p>Cash: $${s.money}</p><p>Experience: ${s.xp} XP</p>` +
      `<p class="reward">NEON DISTRICT v2.3</p></div>`;
  }

  private buildSettings(): void {
    const s = this.host.getSettings();
    this.settingsEl.innerHTML =
      `<div class="phone-card"><b>GRAPHICS</b>` +
      `<div class="row"><button data-preset="performance" class="btn small">PERFORMANCE</button>` +
      `<button data-preset="balanced" class="btn small">BALANCED</button>` +
      `<button data-preset="ultra" class="btn small">ULTRA</button></div></div>` +
      `<div class="phone-card"><b>WEATHER</b>` +
      `<div class="row"><button data-weather="clear" class="btn small">CLEAR</button>` +
      `<button data-weather="cloudy" class="btn small">CLOUDY</button>` +
      `<button data-weather="rain" class="btn small">RAIN</button>` +
      `<button data-weather="fog" class="btn small">FOG</button></div></div>` +
      `<div class="phone-card"><b>AUDIO</b><p>Volume <input id="setVol" type="range" min="0" max="1" step="0.05" value="${s.volume}"></p></div>` +
      `<div class="phone-card"><b>MOUSE</b><p>Sensitivity <input id="setSens" type="range" min="0.4" max="2" step="0.1" value="${s.sensitivity}"></p></div>`;

    this.settingsEl.querySelectorAll('[data-preset]').forEach((b) => {
      b.addEventListener('click', () => this.host.setPreset((b as HTMLElement).dataset.preset!));
    });
    this.settingsEl.querySelectorAll('[data-weather]').forEach((b) => {
      b.addEventListener('click', () => this.host.setWeather((b as HTMLElement).dataset.weather!));
    });
    this.settingsEl.querySelector('#setVol')?.addEventListener('input', (e) => {
      this.host.setVolume(parseFloat((e.target as HTMLInputElement).value));
    });
    this.settingsEl.querySelector('#setSens')?.addEventListener('input', (e) => {
      this.host.setSensitivity(parseFloat((e.target as HTMLInputElement).value));
    });
  }
}
