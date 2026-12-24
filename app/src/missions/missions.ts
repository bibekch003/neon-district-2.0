/**
 * Data-driven mission framework. Missions are plain data: objectives of kind
 * 'go' (walk to a point), 'drive' (be in a car at a point) or 'car' (get into
 * a specific vehicle). Adding a mission = adding an entry.
 */

export type ObjectiveKind = 'go' | 'drive' | 'car';

export interface MissionObjective {
  text: string;
  kind: ObjectiveKind;
  x?: number;
  z?: number;
  r?: number;
}

export interface MissionDef {
  id: string;
  chapter: number;
  title: string;
  briefing: string;
  objectives: MissionObjective[];
  reward: { money: number; xp: number };
  requires?: string[];
  side?: boolean;
}

export const MISSIONS: MissionDef[] = [
  {
    id: 'm01_first_day', chapter: 1, title: 'First Day',
    briefing: 'Marcus is waiting on the corner of 5th. Walk over and introduce yourself.',
    objectives: [
      { text: 'Walk to the green marker to meet Marcus', kind: 'go', x: 29, z: -58, r: 4 },
    ],
    reward: { money: 150, xp: 40 },
  },
  {
    id: 'm02_place_to_stay', chapter: 1, title: 'A Place to Stay',
    briefing: 'Marcus knows a landlord who rents cheap. Take the yellow car to the building.',
    objectives: [
      { text: 'Get into the yellow car', kind: 'car' },
      { text: 'Drive it to the apartment block', kind: 'drive', x: -87, z: 87, r: 6 },
      { text: 'Step out and go inside', kind: 'go', x: -87, z: 87, r: 3.5 },
    ],
    reward: { money: 200, xp: 60 },
  },
  {
    id: 'm03_first_delivery', chapter: 1, title: 'The First Delivery',
    briefing: 'A package needs to go across town. Take any car and drive it to the drop.',
    objectives: [
      { text: 'Drive to the drop point', kind: 'drive', x: 87, z: -29, r: 6 },
      { text: 'Leave the car and hand over the package', kind: 'go', x: 87, z: -29, r: 3.5 },
    ],
    reward: { money: 300, xp: 80 },
  },
  {
    id: 'm04_unexpected_trouble', chapter: 1, title: 'Unexpected Trouble',
    briefing: 'Someone is following you. Lose them and get to the safe house.',
    objectives: [
      { text: 'Get into a car and drive to the safe house', kind: 'drive', x: -29, z: -87, r: 6 },
    ],
    reward: { money: 350, xp: 90 },
  },
  {
    id: 'm05_strange_package', chapter: 1, title: 'A Strange Package',
    briefing: 'The package hums. Elena wants to see it — meet her by the docks.',
    objectives: [
      { text: 'Walk to the waterfront and meet Elena', kind: 'go', x: 87, z: 87, r: 4 },
    ],
    reward: { money: 500, xp: 120 },
  },

  /* ---- repeatable side jobs ---- */
  {
    id: 's_taxi', chapter: 0, side: true, title: 'Taxi Run',
    briefing: 'Pick up a fare and drive them across the district.',
    objectives: [
      { text: 'Pick up the passenger', kind: 'go', x: -29, z: 29, r: 4 },
      { text: 'Drive them to the drop-off', kind: 'drive', x: 87, z: -87, r: 6 },
    ],
    reward: { money: 180, xp: 30 },
  },
  {
    id: 's_courier', chapter: 0, side: true, title: 'Courier Run',
    briefing: 'A quick delivery. Time is money.',
    objectives: [
      { text: 'Collect the parcel', kind: 'go', x: 29, z: 29, r: 4 },
      { text: 'Deliver it to the tower', kind: 'go', x: -87, z: -29, r: 4 },
    ],
    reward: { money: 120, xp: 25 },
  },
  {
    id: 's_explore', chapter: 0, side: true, title: 'City Explorer',
    briefing: 'Visit the four corners of Neon District.',
    objectives: [
      { text: 'Visit the north gate', kind: 'go', x: 0, z: -145, r: 6 },
      { text: 'Visit the east docks', kind: 'go', x: 145, z: 0, r: 6 },
      { text: 'Visit the south plaza', kind: 'go', x: 0, z: 145, r: 6 },
      { text: 'Visit the west yard', kind: 'go', x: -145, z: 0, r: 6 },
    ],
    reward: { money: 400, xp: 100 },
  },
];

export const MISSIONS_BY_ID: Record<string, MissionDef> = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

export interface MissionState {
  activeId: string | null;
  stepIndex: number;
  completed: string[];
}

export class MissionManager {
  state: MissionState = { activeId: null, stepIndex: 0, completed: [] };
  onComplete: ((m: MissionDef) => void) | null = null;
  onStep: ((m: MissionDef, step: MissionObjective) => void) | null = null;
  onStart: ((m: MissionDef) => void) | null = null;

  get active(): MissionDef | null {
    return this.state.activeId ? MISSIONS_BY_ID[this.state.activeId] ?? null : null;
  }

  get objective(): MissionObjective | null {
    const m = this.active;
    return m ? m.objectives[this.state.stepIndex] ?? null : null;
  }

  isAvailable(m: MissionDef): boolean {
    if (this.state.completed.includes(m.id)) return false;
    if (this.state.activeId) return false;
    if (m.requires && !m.requires.every((r) => this.state.completed.includes(r))) return false;
    return true;
  }

  start(id: string): boolean {
    const m = MISSIONS_BY_ID[id];
    if (!m || this.state.activeId) return false;
    this.state.activeId = id;
    this.state.stepIndex = 0;
    this.onStart?.(m);
    return true;
  }

  cancel(): void { this.state.activeId = null; this.state.stepIndex = 0; }

  /** Called every frame. */
  update(playerPos: { x: number; z: number }, inCar: boolean): void {
    const m = this.active;
    if (!m) return;
    const step = m.objectives[this.state.stepIndex];
    if (!step) return;

    let done = false;
    if (step.kind === 'go') {
      if (!inCar && Math.hypot(playerPos.x - (step.x ?? 0), playerPos.z - (step.z ?? 0)) < (step.r ?? 3)) done = true;
    } else if (step.kind === 'drive') {
      if (inCar && Math.hypot(playerPos.x - (step.x ?? 0), playerPos.z - (step.z ?? 0)) < (step.r ?? 5)) done = true;
    } else if (step.kind === 'car') {
      done = inCar;
    }
    if (!done) return;

    this.state.stepIndex++;
    if (this.state.stepIndex >= m.objectives.length) {
      this.state.completed.push(m.id);
      this.state.activeId = null;
      this.state.stepIndex = 0;
      this.onComplete?.(m);
    } else {
      this.onStep?.(m, m.objectives[this.state.stepIndex]);
    }
  }
}
