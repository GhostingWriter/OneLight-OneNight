const POSTERS: Record<string, string> = {
  baiqiao: '/assets/ui/pack-baiqiao.png',
  yehang: '/assets/ui/pack-yehang.png',
  yuanshan: '/assets/ui/pack-yuanshan.png',
};

export function posterForCigarette(id: string): string {
  return POSTERS[id] || POSTERS.baiqiao;
}
