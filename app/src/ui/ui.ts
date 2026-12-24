import { DISTRICTS, CITY_HALF } from '../data/districts';
import { MISSIONS, SIDE_MISSIONS, nextMainMission, type MissionDef } from '../data/missions';
import { CHARACTERS, ENDINGS, JOURNAL_NOTES } from '../data/story';
import { VEHICLES, vehicleDef } from '../data/vehicles';
import type { GameState } from '../game/state';
import type { SaveMeta } from '../save/save';

export interface UIActions {
  newGame: () => void;
  continueGame: () => void;
  loadSlot: (slot: string) => void;
  saveSlot: (slot: string) => void;
  resume: () => void;
  quit: () => void;
  setQuality: (q: 'performance' | 'balanced' | 'ultra') => void;
  setSensitivity: (v: number) => void;
  setVolume: (v: number) => void;
  setMute: (m: boolean) => void;
  startMission: (id: string) => void;
  buyVehicle: (id: string) => void;
  openShop: () => void;
  exportSave: () => void;
  importSave: (text: string) => void;
  /** Called when a modal (dialogue, choice, phone) opens or closes. */
  modal: (open: boolean) => void;
}

export interface HudData {
  money: number;
  level: number;
  xpPct: number;
  district: string;
  clock: string;
  weather: string;
  objective: string;
  objectiveLabel: string;
  speedKmh: number;
  fuel: number;
  health: number;
  prompt: string;
  inVehicle: boolean;
}

const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

export class UI {
  actions!: UIActions;
  private dialogQueue: { speaker: string; text: string }[] = [];
  private dialogDone: (() => void) | null = null;
  private loadMode: 'load' | 'save' = 'load';
  private currentState: GameState | null = null;
  private activeMission: MissionDef | null = null;
  private objectiveIndex = 0;
  private toastTimer = 0;
  private phoneOpen = false;

  bind(actions: UIActions): void {
    this.actions = actions;

    el('btn-new').addEventListener('click', () => actions.newGame());
    el('btn-continue').addEventListener('click', () => actions.continueGame());
    el('btn-load').addEventListener('click', () => this.showLoad('load'));
    el('btn-settings-menu').addEventListener('click', () => this.showSettings());
    el('btn-credits').addEventListener('click', () => this.toast('NEON DISTRICT 2.0 — built with Three.js, Rapier and Vite.'));
    el('btn-resume').addEventListener('click', () => actions.resume());
    el('btn-save').addEventListener('click', () => this.showLoad('save'));
    el('btn-load-pause').addEventListener('click', () => this.showLoad('load'));
    el('btn-settings-pause').addEventListener('click', () => this.showSettings());
    el('btn-quit').addEventListener('click', () => actions.quit());
    el('btn-settings-back').addEventListener('click', () => this.showScreen('back'));
    el('btn-load-back').addEventListener('click', () => this.showScreen('back'));
    el('shop-close').addEventListener('click', () => { el('screen-shop').classList.add('hidden'); this.actions.resume(); });

    el<HTMLSelectElement>('set-quality').addEventListener('change', (e) => actions.setQuality((e.target as HTMLSelectElement).value as 'performance' | 'balanced' | 'ultra'));
    el<HTMLInputElement>('set-sensitivity').addEventListener('input', (e) => actions.setSensitivity(Number((e.target as HTMLInputElement).value) / 10000));
    el<HTMLInputElement>('set-volume').addEventListener('input', (e) => actions.setVolume(Number((e.target as HTMLInputElement).value) / 100));
    el<HTMLInputElement>('set-mute').addEventListener('change', (e) => actions.setMute((e.target as HTMLInputElement).checked));

    el('dialog-next').addEventListener('click', () => this.advanceDialog());

    el('btn-export').addEventListener('click', () => actions.exportSave());
    el('btn-import').addEventListener('click', () => el<HTMLInputElement>('import-file').click());
    el<HTMLInputElement>('import-file').addEventListener('change', async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const text = await file.text();
      (e.target as HTMLInputElement).value = '';
      actions.importSave(text);
    });

    el('phone-close').addEventListener('click', () => this.togglePhone(false));
    document.querySelectorAll<HTMLButtonElement>('.phone-tabs .tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.phone-tabs .tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        document.querySelectorAll('.panel-tab').forEach((p) => p.classList.add('hidden'));
        document.querySelector(`.panel-tab[data-panel="${tab.dataset.tab}"]`)?.classList.remove('hidden');
        if (tab.dataset.tab === 'map') this.drawMap();
      });
    });
  }

  /* ------------------------------------------------------------ screens */

  private screenStack: string[] = [];

  showScreen(target: 'menu' | 'pause' | 'settings' | 'load' | 'back' | 'none'): void {
    const ids = ['screen-menu', 'screen-pause', 'screen-settings', 'screen-load', 'screen-shop'];
    if (target === 'none') {
      ids.forEach((id) => el(id).classList.add('hidden'));
      return;
    }
    if (target === 'back') {
      const prev = this.screenStack.pop() ?? 'menu';
      ids.forEach((id) => el(id).classList.add('hidden'));
      const back = prev === 'settings' ? 'menu' : prev;
      this.showScreen(back === 'load' ? 'load' : back === 'pause' ? 'pause' : 'menu');
      return;
    }
    if (target === 'settings' || target === 'load') {
      const current = ids.find((id) => !el(id).classList.contains('hidden'));
      if (current && this.screenStack[this.screenStack.length - 1] !== current) this.screenStack.push(current);
    }
    ids.forEach((id) => el(id).classList.add('hidden'));
    el(`screen-${target}`).classList.remove('hidden');
  }

  showSettings(): void {
    if (this.currentState) {
      const s = this.currentState.settings;
      el<HTMLSelectElement>('set-quality').value = s.quality;
      el<HTMLInputElement>('set-sensitivity').value = String(Math.round(s.sensitivity * 10000));
      el<HTMLInputElement>('set-volume').value = String(Math.round(s.volume * 100));
      el<HTMLInputElement>('set-mute').checked = s.muted;
    }
    this.showScreen('settings');
  }

  async showLoad(mode: 'load' | 'save'): Promise<void> {
    this.loadMode = mode;
    el('load-title').textContent = mode === 'save' ? 'SAVE GAME' : 'LOAD GAME';
    this.showScreen('load');
    const list = el('slot-list');
    list.innerHTML = '';
    const { listSlots } = await import('../save/save');
    const slots: SaveMeta[] = await listSlots();
    for (const slot of slots) {
      if (mode === 'save' && slot.slot === 'auto') continue;
      const row = document.createElement('div');
      row.className = 'slot';
      const info = document.createElement('div');
      info.innerHTML = `<strong>${slot.slot === 'auto' ? 'Autosave' : slot.slot.replace('slot', 'Slot ')}</strong><small>${slot.savedAt ? `${new Date(slot.savedAt).toLocaleString()} · LV ${slot.level} · $${slot.money}` : 'Empty'}</small>`;
      const btn = document.createElement('button');
      btn.className = 'btn small';
      btn.textContent = mode === 'save' ? 'Save' : 'Load';
      btn.disabled = mode === 'load' && !slot.savedAt;
      btn.addEventListener('click', () => {
        if (this.loadMode === 'save') {
          this.actions.saveSlot(slot.slot);
          this.toast(`Saved to ${slot.slot}`);
          this.showLoad('save');
        } else {
          this.actions.loadSlot(slot.slot);
        }
      });
      row.append(info, btn);
      list.appendChild(row);
    }
  }

  showShop(): void {
    const list = el('shop-list');
    list.innerHTML = '';
    for (const v of VEHICLES) {
      const item = document.createElement('div');
      item.className = 'shop-item';
      const owned = this.currentState?.ownedVehicles.includes(v.id) ?? false;
      item.innerHTML = `<div><h4>${v.name}</h4><small>${v.kind.toUpperCase()} · top ${Math.round(v.maxSpeed * 3.6)} km/h · ${owned ? 'owned' : `$${v.price.toLocaleString()}`}</small></div>`;
      const btn = document.createElement('button');
      btn.className = 'btn small primary';
      btn.textContent = owned ? 'Owned' : 'Buy';
      btn.disabled = owned || (this.currentState ? this.currentState.money < v.price : true);
      btn.addEventListener('click', () => {
        this.actions.buyVehicle(v.id);
        this.showShop();
      });
      item.appendChild(btn);
      list.appendChild(item);
    }
    this.showScreen('none');
    el('screen-shop').classList.remove('hidden');
  }

  setHudVisible(v: boolean): void {
    el('hud').classList.toggle('hidden', !v);
  }

  /* ------------------------------------------------------------ HUD */

  updateHUD(d: HudData): void {
    el('hud-money').textContent = `$${Math.floor(d.money).toLocaleString()}`;
    el('hud-level').textContent = `LV ${d.level}`;
    el<HTMLElement>('hud-xp-fill').style.width = `${Math.round(d.xpPct * 100)}%`;
    el('hud-district').textContent = d.district;
    el('hud-clock').textContent = d.clock;
    el('hud-weather').textContent = d.weather;
    el('hud-objective-text').textContent = d.objective;
    el('hud-objective').querySelector('.label')!.textContent = d.objectiveLabel;
    el('hud-speed-val').textContent = String(Math.round(d.speedKmh));
    el('hud-speed').classList.toggle('hidden', !d.inVehicle);
    el<HTMLElement>('hud-fuel').style.width = `${Math.max(0, Math.min(100, d.fuel))}%`;
    el<HTMLElement>('hud-health-fill').style.width = `${Math.max(0, Math.min(100, d.health))}%`;
    const prompt = el('hud-prompt');
    if (d.prompt) {
      prompt.innerHTML = d.prompt;
      prompt.classList.remove('hidden');
    } else prompt.classList.add('hidden');
  }

  /* ------------------------------------------------------------ dialogue */

  dialogue(lines: { speaker: string; text: string }[], done?: () => void): void {
    this.dialogQueue = [...lines];
    this.dialogDone = done ?? null;
    el('dialog-choices').innerHTML = '';
    el('dialog-next').classList.remove('hidden');
    el('dialog').classList.remove('hidden');
    this.actions.modal(true);
    this.showLine();
  }

  private showLine(): void {
    const line = this.dialogQueue[0];
    if (!line) return;
    const names: Record<string, string> = { marcus: 'MARCUS REED', elena: 'ELENA CROSS', victor: 'VICTOR HALE', system: 'NEON DISTRICT', you: 'YOU' };
    el('dialog-speaker').textContent = names[line.speaker] ?? line.speaker.toUpperCase();
    el('dialog-text').textContent = line.text;
  }

  private advanceDialog(): void {
    this.dialogQueue.shift();
    if (this.dialogQueue.length > 0) {
      this.showLine();
      return;
    }
    el('dialog').classList.add('hidden');
    const done = this.dialogDone;
    this.dialogDone = null;
    if (!done) this.actions.modal(false);
    done?.();
  }

  choice(prompt: string, options: { label: string; run: () => void }[]): void {
    this.dialogQueue = [];
    el('dialog-speaker').textContent = 'DECISION';
    el('dialog-text').textContent = prompt;
    el('dialog-next').classList.add('hidden');
    const box = el('dialog-choices');
    box.innerHTML = '';
    for (const option of options) {
      const btn = document.createElement('button');
      btn.className = 'btn';
      btn.textContent = option.label;
      btn.addEventListener('click', () => {
        el('dialog').classList.add('hidden');
        this.actions.modal(false);
        option.run();
      });
      box.appendChild(btn);
    }
    el('dialog').classList.remove('hidden');
  }

  get blocking(): boolean {
    return this.dialogueOpen || !el('screen-menu').classList.contains('hidden');
  }

  /* ------------------------------------------------------------ toast */

  toast(text: string): void {
    const t = el('toast');
    t.textContent = text;
    t.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 2800);
  }

  /* ------------------------------------------------------------ phone */

  togglePhone(open?: boolean): void {
    this.phoneOpen = open ?? !this.phoneOpen;
    el('screen-phone').classList.toggle('hidden', !this.phoneOpen);
    this.actions.modal(this.phoneOpen || this.dialogueOpen);
    if (this.phoneOpen) this.renderPhone();
  }

  get dialogueOpen(): boolean {
    return !el('dialog').classList.contains('hidden');
  }

  get phoneVisible(): boolean {
    return this.phoneOpen;
  }

  renderPhone(): void {
    if (!this.currentState) return;
    const s = this.currentState;
    el('phone-time').textContent = this.clockString(s.time);

    // missions
    const missions = document.querySelector<HTMLElement>('.panel-tab[data-panel="missions"]')!;
    missions.innerHTML = '';
    const next = nextMainMission(s.completed);
    const makeItem = (m: MissionDef, tag: string, actionLabel: string, onAction: () => void) => {
      const item = document.createElement('div');
      item.className = 'mission-item';
      item.innerHTML = `<div class="tag">${tag}</div><h4>${m.title}</h4><p>${m.briefing}</p>`;
      const btn = document.createElement('button');
      btn.className = 'btn small primary';
      btn.textContent = actionLabel;
      btn.addEventListener('click', onAction);
      item.appendChild(btn);
      missions.appendChild(item);
    };
    if (next) makeItem(next, `CHAPTER ${next.chapter} · MAIN · ${next.index}/23`, s.missionId === next.id ? 'Active' : 'Track mission', () => this.actions.startMission(next.id));
    else if (s.completed.length >= MISSIONS.length) missions.innerHTML = '<div class="mission-item"><div class="tag">STORY COMPLETE</div><h4>The city remembers.</h4></div>';
    for (const side of SIDE_MISSIONS) {
      if (s.missionId === side.id) continue;
      makeItem(side, 'SIDE MISSION · REPEATABLE', 'Start', () => this.actions.startMission(side.id));
    }

    // journal
    const journal = document.querySelector<HTMLElement>('.panel-tab[data-panel="journal"]')!;
    journal.innerHTML = '';
    const chapterIndex = Math.min(4, Math.floor(s.completed.length / 5));
    journal.innerHTML += `<div class="mission-item"><div class="tag">CHAPTER ${chapterIndex + 1}</div><h4>${['A New Beginning', 'Beneath the Lights', 'The Corporate Shadow', 'City in Conflict', 'The Last Signal'][chapterIndex]}</h4><p>${s.completed.length}/23 main missions complete</p></div>`;
    for (const ch of CHARACTERS) {
      const rel = s.relationships[ch.id];
      journal.innerHTML += `<div class="journal-note"><strong>${ch.name}</strong> — ${ch.role}<br><small>${ch.bio}</small><br><small>Relationship: ${rel > 0 ? '+' : ''}${rel}</small></div>`;
    }
    for (const [flag, note] of Object.entries(JOURNAL_NOTES)) {
      if (s.flags[flag] !== undefined) journal.innerHTML += `<div class="journal-note"><small>${note}</small></div>`;
    }
    if (s.ending) {
      const ending = ENDINGS[s.ending];
      if (ending) journal.innerHTML += `<div class="journal-note"><strong>ENDING: ${ending.title}</strong><br><small>${ending.subtitle}</small></div>`;
    }

    // bank
    const bank = document.querySelector<HTMLElement>('.panel-tab[data-panel="bank"]')!;
    bank.innerHTML = `<div class="bank-row"><span>Cash</span><strong>$${s.money.toLocaleString()}</strong></div><div class="bank-row"><span>Bank</span><strong>$${s.bank.toLocaleString()}</strong></div><div class="bank-row"><span>Vehicles owned</span><strong>${s.ownedVehicles.length}</strong></div><div class="bank-row"><span>Level</span><strong>${s.level}</strong></div>`;
    const deposit = document.createElement('button');
    deposit.className = 'btn small';
    deposit.textContent = 'Move $500 to bank';
    deposit.disabled = s.money < 500;
    deposit.addEventListener('click', () => {
      if (s.money >= 500) {
        s.money -= 500;
        s.bank += 500;
        this.renderPhone();
        this.toast('$500 moved to the bank');
      }
    });
    bank.appendChild(deposit);

    // profile
    const profile = document.querySelector<HTMLElement>('.panel-tab[data-panel="profile"]')!;
    profile.innerHTML = `<div class="journal-note"><strong>${s.playerName}</strong><br><small>Level ${s.level} · ${s.xp} XP</small></div><div class="journal-note"><small>Missions completed: ${s.completed.length}</small></div><div class="journal-note"><small>Owned: ${s.ownedVehicles.map((v) => vehicleDef(v).name).join(', ') || 'no vehicles yet'}</small></div>`;
    if (s.ending) profile.innerHTML += `<div class="journal-note"><strong>${ENDINGS[s.ending]?.title ?? s.ending}</strong></div>`;
  }

  clockString(time: number): string {
    const h = Math.floor(time) % 24;
    const m = Math.floor((time % 1) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  /* ------------------------------------------------------------ maps */

  private mapPoint(x: number, z: number, size: number): [number, number] {
    return [((x + CITY_HALF) / (CITY_HALF * 2)) * size, ((z + CITY_HALF) / (CITY_HALF * 2)) * size];
  }

  drawMap(): void {
    const canvas = document.getElementById('map-canvas') as HTMLCanvasElement | null;
    const s = this.currentState;
    if (!canvas || !s) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, size, size);

    for (const d of DISTRICTS) {
      const [x, y] = this.mapPoint(d.x - d.w, d.z - d.d, size);
      const [x2, y2] = this.mapPoint(d.x + d.w, d.z + d.d, size);
      ctx.fillStyle = `rgba(${(d.palette >> 16) & 255}, ${(d.palette >> 8) & 255}, ${d.palette & 255}, 0.10)`;
      ctx.fillRect(x, y, x2 - x, y2 - y);
      ctx.strokeStyle = 'rgba(120,150,190,0.18)';
      ctx.strokeRect(x, y, x2 - x, y2 - y);
      ctx.fillStyle = 'rgba(232,241,255,0.55)';
      ctx.font = '9px Inter, sans-serif';
      ctx.fillText(d.name, x + 4, y + 12);
    }
    // roads
    ctx.strokeStyle = 'rgba(120,150,190,0.22)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      const p = this.mapPoint(-CITY_HALF + i * 60, -CITY_HALF, size)[0];
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
    // objective
    const objective = this.activeMission?.objectives[this.objectiveIndex];
    if (objective) {
      const [ox, oy] = this.mapPoint(objective.x, objective.z, size);
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(ox, oy - 7);
      ctx.lineTo(ox + 7, oy);
      ctx.lineTo(ox, oy + 7);
      ctx.lineTo(ox - 7, oy);
      ctx.fill();
    }
    // garage / dealership markers
    const [gx, gy] = this.mapPoint(-30, 100, size);
    ctx.fillStyle = '#18e0ff';
    ctx.fillRect(gx - 4, gy - 4, 8, 8);
    // player
    const [px, py] = this.mapPoint(s.position.x, s.position.z, size);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#18e0ff';
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawMinimap(player: { x: number; z: number; yaw: number }, objective: { x: number; z: number } | null): void {
    const canvas = document.getElementById('minimap') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const range = 170; // metres shown across
    const scale = size / range;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(5,7,12,0.9)';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(120,150,190,0.25)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      const wx = -CITY_HALF + i * 60;
      const sx = size / 2 + (wx - player.x) * scale;
      if (sx >= 0 && sx <= size) {
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, size);
        ctx.stroke();
      }
      const sz = size / 2 + (wx - player.z) * scale;
      if (sz >= 0 && sz <= size) {
        ctx.beginPath();
        ctx.moveTo(0, sz);
        ctx.lineTo(size, sz);
        ctx.stroke();
      }
    }
    if (objective) {
      const ox = size / 2 + (objective.x - player.x) * scale;
      const oz = size / 2 + (objective.z - player.z) * scale;
      const cx = Math.max(6, Math.min(size - 6, ox));
      const cy = Math.max(6, Math.min(size - 6, oz));
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx + 5, cy);
      ctx.lineTo(cx, cy + 5);
      ctx.lineTo(cx - 5, cy);
      ctx.fill();
    }
    // player arrow
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(-player.yaw);
    ctx.fillStyle = '#18e0ff';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  setState(state: GameState): void {
    this.currentState = state;
  }

  setActiveMission(m: MissionDef | null, index: number): void {
    this.activeMission = m;
    this.objectiveIndex = index;
  }
}
