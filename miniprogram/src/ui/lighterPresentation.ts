const POSTERS: Record<string, string> = {
  brass: '/assets/ui/lighter-brass.png',
  lighter1: '/assets/ui/lighter1.png',
  lighter2: '/assets/ui/lighter2.png',
  lighter3: '/assets/ui/lighter3.png',
  lighter4: '/assets/ui/lighter4.png',
  engraved: '/assets/ui/lighter-engraved.png',
};

export function posterForLighter(id: string): string {
  return POSTERS[id] || POSTERS.lighter1;
}

/**
 * A model package must be entered as a page before its GLB is readable on a
 * physical device. DevTools exposes wx.loadSubpackage, but real clients do not
 * reliably provide that non-public shortcut.
 */
export function modelBootstrapRoute(lighterId: string, cigId: string): string {
  const id = POSTERS[lighterId] ? lighterId : 'lighter1';
  return '/pkg-model-' + id + '/asset/asset?cigId=' + encodeURIComponent(cigId);
}
