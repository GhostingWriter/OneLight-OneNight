export type RitualVisualShot =
  | 'OPENING'
  | 'PICK'
  | 'STRIKE'
  | 'LIGHT'
  | 'LIGHT_CONTACT'
  | 'SMOKE'
  | 'STUB'
  | 'ARCHIVE';

export type ShotAnchor = 'center' | 'wheel' | 'wick' | 'ember' | 'stub';

export interface ShotObjectPose {
  anchor: ShotAnchor;
  screen: [number, number];
  z: number;
  scale: number;
  rotX?: number;
  rotZ?: number;
}

export interface RitualShotSpec {
  stiffness: number;
  cig?: ShotObjectPose;
  lighter?: ShotObjectPose;
  ashtray?: ShotObjectPose;
}

/** Real-device calibrated V3 composition. */
export const RITUAL_V3_SHOTS: Record<RitualVisualShot, RitualShotSpec> = {
  OPENING: {
    stiffness: 3.8,
    cig: { anchor: 'ember', screen: [.39, .72], z: 3.58, scale: .38, rotX: .10, rotZ: -1.10 },
    lighter: { anchor: 'center', screen: [.69, .72], z: 3.36, scale: .62 },
  },
  PICK: {
    stiffness: 4.7,
    cig: { anchor: 'ember', screen: [.055, .48], z: 3.88, scale: .28, rotX: .10, rotZ: -1.14 },
    lighter: { anchor: 'center', screen: [.57, .66], z: 3.34, scale: .76 },
  },
  STRIKE: {
    stiffness: 5.8,
    cig: { anchor: 'ember', screen: [-.12, .35], z: 4.10, scale: .22, rotX: .10, rotZ: -1.16 },
    lighter: { anchor: 'wheel', screen: [.54, .60], z: 3.48, scale: 1.10 },
  },
  LIGHT: {
    stiffness: 5.0,
    // 68° into depth: visible length is intentionally much shorter than the real stick.
    cig: { anchor: 'ember', screen: [.61, .50], z: 3.46, scale: .60, rotX: 1.18, rotZ: -3.943 },
    lighter: { anchor: 'wick', screen: [.50, .60], z: 3.36, scale: .70 },
  },
  LIGHT_CONTACT: {
    stiffness: 8.8,
    cig: { anchor: 'ember', screen: [.505, .568], z: 3.38, scale: .60, rotX: 1.15, rotZ: -3.973 },
    lighter: { anchor: 'wick', screen: [.50, .60], z: 3.36, scale: .70 },
  },
  SMOKE: {
    stiffness: 3.9,
    cig: { anchor: 'ember', screen: [.42, .60], z: 3.62, scale: .72, rotX: .08, rotZ: -4.153 },
    lighter: { anchor: 'center', screen: [1.30, .94], z: 4.30, scale: .26 },
  },
  STUB: {
    stiffness: 5.4,
    cig: { anchor: 'ember', screen: [.54, .70], z: 3.55, scale: .66, rotX: .06, rotZ: -3.803 },
    lighter: { anchor: 'center', screen: [1.32, .96], z: 4.36, scale: .22 },
    ashtray: { anchor: 'stub', screen: [.50, .80], z: 3.62, scale: .84 },
  },
  ARCHIVE: {
    stiffness: 3.4,
    cig: { anchor: 'ember', screen: [.52, .73], z: 3.60, scale: .62, rotX: .06, rotZ: -3.803 },
    lighter: { anchor: 'center', screen: [1.34, .98], z: 4.40, scale: .18 },
    ashtray: { anchor: 'stub', screen: [.50, .80], z: 3.62, scale: .84 },
  },
};
