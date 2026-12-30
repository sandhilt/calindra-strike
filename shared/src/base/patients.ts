import type { Vec3 } from '../math.ts';

export interface PatientBed {
  readonly at: Vec3;
  readonly ward: 'infirmary' | 'morgue';
}

/** Each ward draws an independent uniform count. A partial shuffle gives each bed the same chance. */
export function dealPatients(beds: readonly PatientBed[], random: () => number): number {
  let occupied = 0;
  for (const ward of ['infirmary', 'morgue'] as const) {
    const indices = beds.flatMap((bed, i) => bed.ward === ward ? [i] : []);
    const count = Math.floor(random() * (indices.length + 1));
    for (let i = 0; i < count; i++) {
      const j = i + Math.floor(random() * (indices.length - i));
      [indices[i], indices[j]] = [indices[j], indices[i]];
      occupied |= 1 << indices[i];
    }
  }
  return occupied;
}
