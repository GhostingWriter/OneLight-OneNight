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
  /** Normalized screen coordinate, x/y in 0..1 from top-left. */
  screen: [number, number];
  /** World Z plane. Camera sits at z=6. */
  z: number;
  /** Multiplier over the object's normalized runtime scale. */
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

/**
 * V3 rebuild source of truth.
 *
 * These numbers are intentionally authored in screen space instead of raw
 * world coordinates. The six approved preview frames are portrait layouts,
 * so every device should keep the action at the same visual location even
 * when camera aspect changes.
 *
 * Rules:
 * - the center belongs to the current action;
 * - one hero + one target at most;
 * - props leave frame when their part is over;
 * - LIGHT keeps the cigarette foreshortened and the flame centered;
 * - SMOKE is deliberately sparse.
 */
export const RITUAL_V3_SHOTS: Record<RitualVisualShot, RitualShotSpec> = {
  OPENING: {
    stiffness: 4.0,
    // Tip sits lower-left/center; body continues out through the left edge.
    cig: { anchor: 'ember', screen: [.43, .72], z: 3.46, scale: .56, rotX: .08, rotZ: -1.16 },
    lighter: { anchor: 'center', screen: [.72, .70], z: 3.18, scale: .82 },
  },
  PICK: {
    stiffness: 5.0,
    // Only a quiet trace remains at the left edge while the lighter becomes hero.
    cig: { anchor: 'ember', screen: [.08, .47], z: 3.70, scale: .45, rotX: .08, rotZ: -1.18 },
    lighter: { anchor: 'center', screen: [.56, .67], z: 3.14, scale: 1.00 },
  },
  STRIKE: {
    stiffness: 6.2,
    cig: { anchor: 'ember', screen: [-.08, .38], z: 3.92, scale: .36, rotX: .08, rotZ: -1.18 },
    // The wheel is the composition center. The body is allowed to crop below.
    lighter: { anchor: 'wheel', screen: [.53, .62], z: 3.30, scale: 1.52 },
  },
  LIGHT: {
    stiffness: 5.4,
    // -3.92rad is the same visible direction as +2.36rad, but it continues
    // naturally from STRIKE instead of forcing a 200° clockwise spin.
    cig: { anchor: 'ember', screen: [.61, .49], z: 3.38, scale: .78, rotX: .98, rotZ: -3.923 },
    lighter: { anchor: 'wick', screen: [.50, .58], z: 3.20, scale: .92 },
  },
  LIGHT_CONTACT: {
    stiffness: 9.0,
    cig: { anchor: 'ember', screen: [.505, .555], z: 3.30, scale: .78, rotX: .94, rotZ: -3.963 },
    lighter: { anchor: 'wick', screen: [.50, .58], z: 3.20, scale: .92 },
  },
  SMOKE: {
    stiffness: 4.1,
    // Hero close-up: filter/body enters from upper-right, glowing tip sits left of center.
    cig: { anchor: 'ember', screen: [.43, .62], z: 3.62, scale: 1.00, rotX: .08, rotZ: -4.163 },
    lighter: { anchor: 'center', screen: [1.26, .92], z: 4.20, scale: .38 },
  },
  STUB: {
    stiffness: 5.8,
    cig: { anchor: 'ember', screen: [.55, .70], z: 3.46, scale: .88, rotX: .06, rotZ: -3.763 },
    lighter: { anchor: 'center', screen: [1.30, .96], z: 4.30, scale: .30 },
    ashtray: { anchor: 'stub', screen: [.50, .79], z: 3.55, scale: 1.00 },
  },
  ARCHIVE: {
    stiffness: 3.6,
    cig: { anchor: 'ember', screen: [.52, .73], z: 3.52, scale: .82, rotX: .06, rotZ: -3.763 },
    lighter: { anchor: 'center', screen: [1.32, .98], z: 4.35, scale: .26 },
    ashtray: { anchor: 'stub', screen: [.50, .79], z: 3.55, scale: 1.00 },
  },
};
