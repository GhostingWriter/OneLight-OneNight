// Ritual V3 visual choreography. Gameplay phases stay in Director; shots only
// describe how the current action should be framed.
export type RitualShot =
  | 'OPENING'
  | 'PICK_OBJECT'
  | 'STRIKE_CLOSEUP'
  | 'LIGHT_COMPOSE'
  | 'LIGHT_CONTACT'
  | 'SMOKE_HERO'
  | 'STUB_REVEAL'
  | 'STUB_CONTACT'
  | 'ARCHIVE';

export type CigAnchor = 'ember';
export type LighterAnchor = 'center' | 'wheel' | 'wick';

export interface CigShotPose {
  anchor: CigAnchor;
  /** Screen position in 0..1 coordinates. */
  screen: [number, number];
  /** Distance from the camera along Z. */
  depth: number;
  scale: number;
  rotX: number;
  rotZ: number;
}

export interface LighterShotPose {
  anchor: LighterAnchor;
  screen: [number, number];
  depth: number;
  /** Multiplier over the per-model ritual base scale. */
  scale: number;
}

export interface AshtrayShotPose {
  screen: [number, number];
  depth: number;
  /** Multiplier over RITUAL_ASHTRAY_SCALE. */
  scale: number;
}

export interface RitualShotSpec {
  /** Per-second interpolation weight used by RitualStage. */
  stiffness: number;
  cig?: CigShotPose;
  lighter?: LighterShotPose;
  ashtray?: AshtrayShotPose;
}

// Design rules:
// 1. Center belongs to the action, not a permanently assigned object.
// 2. One hero + one interaction target at most.
// 3. Props that are not needed leave the frame instead of sharing a tableau.
export const RITUAL_SHOTS: Record<RitualShot, RitualShotSpec> = {
  OPENING: {
    stiffness: 3.8,
    cig: { anchor: 'ember', screen: [.38, .34], depth: 3.35, scale: .94, rotX: .18, rotZ: -.88 },
    lighter: { anchor: 'center', screen: [.70, .70], depth: 3.40, scale: .88 },
  },
  PICK_OBJECT: {
    stiffness: 4.4,
    // Keep only a quiet trace of the cigarette at the edge; the lighter owns the action.
    cig: { anchor: 'ember', screen: [.24, .24], depth: 3.48, scale: .78, rotX: .22, rotZ: -.90 },
    lighter: { anchor: 'center', screen: [.56, .65], depth: 3.28, scale: 1.00 },
  },
  STRIKE_CLOSEUP: {
    stiffness: 5.4,
    cig: { anchor: 'ember', screen: [.14, .18], depth: 3.72, scale: .62, rotX: .28, rotZ: -.94 },
    // The wheel, not the full lighter silhouette, is the center of this shot.
    lighter: { anchor: 'wheel', screen: [.52, .46], depth: 2.72, scale: 1.18 },
  },
  LIGHT_COMPOSE: {
    stiffness: 4.5,
    // Strong X rotation foreshortens the cigarette so it can coexist with a centered flame.
    cig: { anchor: 'ember', screen: [.67, .34], depth: 3.16, scale: 1.00, rotX: 1.02, rotZ: -.42 },
    lighter: { anchor: 'wick', screen: [.50, .47], depth: 3.02, scale: 1.02 },
  },
  LIGHT_CONTACT: {
    stiffness: 7.2,
    cig: { anchor: 'ember', screen: [.52, .44], depth: 3.12, scale: 1.00, rotX: .96, rotZ: -.36 },
    lighter: { anchor: 'wick', screen: [.50, .47], depth: 3.02, scale: 1.02 },
  },
  SMOKE_HERO: {
    stiffness: 3.8,
    cig: { anchor: 'ember', screen: [.66, .41], depth: 2.82, scale: 1.26, rotX: .12, rotZ: -.93 },
    // Retreat fully: the lighter should read as having left, not as a smaller co-star.
    lighter: { anchor: 'center', screen: [1.08, .96], depth: 4.10, scale: .34 },
  },
  STUB_REVEAL: {
    stiffness: 4.2,
    cig: { anchor: 'ember', screen: [.62, .46], depth: 2.94, scale: 1.12, rotX: .10, rotZ: -.76 },
    lighter: { anchor: 'center', screen: [1.08, .96], depth: 4.10, scale: .30 },
    ashtray: { screen: [.50, .80], depth: 3.72, scale: .82 },
  },
  STUB_CONTACT: {
    stiffness: 6.4,
    cig: { anchor: 'ember', screen: [.50, .70], depth: 3.25, scale: .98, rotX: .10, rotZ: -.34 },
    lighter: { anchor: 'center', screen: [1.10, .98], depth: 4.20, scale: .26 },
    ashtray: { screen: [.50, .74], depth: 3.66, scale: 1.00 },
  },
  ARCHIVE: {
    stiffness: 3.4,
    cig: { anchor: 'ember', screen: [.50, .71], depth: 3.28, scale: .94, rotX: .08, rotZ: -.34 },
    lighter: { anchor: 'center', screen: [1.12, 1.00], depth: 4.25, scale: .22 },
    ashtray: { screen: [.50, .75], depth: 3.68, scale: 1.00 },
  },
};
