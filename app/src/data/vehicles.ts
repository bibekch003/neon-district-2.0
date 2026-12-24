export interface VehicleDef {
  id: string;
  name: string;
  kind: 'sport' | 'sedan' | 'truck' | 'bike';
  price: number;
  /** physics */
  mass: number;
  engineForce: number;
  brakeForce: number;
  maxSpeed: number; // m/s
  steerAngle: number;
  grip: number;
  /** body dimensions */
  length: number;
  width: number;
  height: number;
  wheelRadius: number;
  /** look */
  color: number;
  accent: number;
}

export const VEHICLES: VehicleDef[] = [
  {
    id: 'vortex', name: 'Vortex GT', kind: 'sport', price: 0,
    mass: 1200, engineForce: 9000, brakeForce: 9000, maxSpeed: 52, steerAngle: 0.55, grip: 2.1,
    length: 4.4, width: 1.95, height: 1.1, wheelRadius: 0.36, color: 0xff2d6f, accent: 0x18e0ff,
  },
  {
    id: 'meridian', name: 'Meridian Sedan', kind: 'sedan', price: 12000,
    mass: 1550, engineForce: 7500, brakeForce: 8500, maxSpeed: 40, steerAngle: 0.6, grip: 1.7,
    length: 4.7, width: 1.9, height: 1.4, wheelRadius: 0.34, color: 0x2a7fff, accent: 0xffc46b,
  },
  {
    id: 'hauler', name: 'Hauler 4x4', kind: 'truck', price: 26000,
    mass: 2600, engineForce: 12000, brakeForce: 11000, maxSpeed: 30, steerAngle: 0.5, grip: 1.5,
    length: 5.6, width: 2.2, height: 2.2, wheelRadius: 0.46, color: 0x3ddc84, accent: 0xffe066,
  },
];

export function vehicleDef(id: string): VehicleDef {
  return VEHICLES.find((v) => v.id === id) ?? VEHICLES[0];
}
