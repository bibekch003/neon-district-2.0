import type * as THREE from 'three';
import type { MissionDef, ObjectiveDef } from '../data/missions';

export interface MissionEvents {
  onObjectiveChange?: (mission: MissionDef, objective: ObjectiveDef, index: number) => void;
  onComplete?: (mission: MissionDef) => void;
  onFail?: (mission: MissionDef, reason: string) => void;
}

/** Tracks the active mission: objective order, timers, completion and failure. */
export class MissionSystem {
  active: MissionDef | null = null;
  index = 0;
  timer = 0;
  private events: MissionEvents;

  constructor(events: MissionEvents) {
    this.events = events;
  }

  start(mission: MissionDef): void {
    this.active = mission;
    this.index = 0;
    this.timer = 0;
    this.events.onObjectiveChange?.(mission, mission.objectives[0], 0);
  }

  stop(): void {
    this.active = null;
    this.index = 0;
    this.timer = 0;
  }

  current(): ObjectiveDef | null {
    return this.active ? this.active.objectives[this.index] ?? null : null;
  }

  /** Talk objectives only complete when the interact key is pressed. */
  needsInteract(): boolean {
    const o = this.current();
    return !!o && /^talk/i.test(o.text);
  }

  update(dt: number, pos: THREE.Vector3, inVehicle: boolean, interactPressed: boolean): void {
    if (!this.active) return;
    const objective = this.active.objectives[this.index];
    if (!objective) return;

    if (objective.timeLimit) {
      this.timer += dt;
      if (this.timer > objective.timeLimit) {
        const mission = this.active;
        this.stop();
        this.events.onFail?.(mission, 'Out of time.');
        return;
      }
    }

    const dist = Math.hypot(pos.x - objective.x, pos.z - objective.z);
    const radius = objective.radius ?? 4;
    const vehicleOk = !objective.requireVehicle || inVehicle;
    const interactOk = !this.needsInteract() || interactPressed;

    if (dist <= radius && vehicleOk && interactOk) {
      this.index++;
      this.timer = 0;
      if (this.index >= this.active.objectives.length) {
        const mission = this.active;
        this.active = null;
        this.index = 0;
        this.events.onComplete?.(mission);
      } else {
        this.events.onObjectiveChange?.(this.active, this.active.objectives[this.index], this.index);
      }
    }
  }
}
