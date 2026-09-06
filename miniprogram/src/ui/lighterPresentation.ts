const POSTERS: Record<string, string> = {
  brass: '/assets/ui/lighter-brass.webp',
  lighter1: '/assets/ui/lighter1.webp',
  lighter2: '/assets/ui/lighter2.webp',
  lighter3: '/assets/ui/lighter3.webp',
  lighter4: '/assets/ui/lighter4.webp',
};

// UI poster framing is independent from the 3D ritual scale in render/stage.ts.
export const LIGHTER_POSTER_SCALE_BY_ID: Record<string, number> = {
  brass: 1,
  lighter1: .96,
  lighter2: .92,
  lighter3: .92,
  lighter4: .98,
};

export function posterForLighter(id: string): string {
  return POSTERS[id] || POSTERS.lighter1;
}

export function posterScaleForLighter(id: string): number {
  return LIGHTER_POSTER_SCALE_BY_ID[id] || 1;
}
