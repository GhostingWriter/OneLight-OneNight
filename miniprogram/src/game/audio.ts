// 音效池：预加载 InnerAudioContext；全局静音开关持久化在 settings.soundOn
let soundOn = true;
export function setSoundOn(v: boolean) { soundOn = v; }

const pool: Record<string, WechatMiniprogram.InnerAudioContext> = {};
const FILES: Record<string, string> = {
  wheel: '/assets/sfx/wheel.mp3', 'lighter-open': '/assets/sfx/lighter-open.mp3',
  inhale: '/assets/sfx/inhale.mp3', exhale: '/assets/sfx/exhale.mp3',
  'exhale-soft': '/assets/sfx/exhale-soft.mp3', 'ash-fall': '/assets/sfx/ash-fall.mp3',
  stub: '/assets/sfx/stub.mp3', 'car-rain': '/assets/sfx/car-rain.mp3',
};

export function preloadSfx() {
  if (Object.keys(pool).length) return;   // 幂等：重复进入页面不重复创建
  for (const [k, src] of Object.entries(FILES)) {
    const a = wx.createInnerAudioContext();
    a.src = src; a.obeyMuteSwitch = false;
    pool[k] = a;
  }
}

function play(k: string, loop = false) {
  if (!soundOn || !pool[k]) return;
  pool[k].stop(); pool[k].loop = loop; pool[k].play();
}
function stop(k: string) { pool[k] && pool[k].stop(); }

export const sfx = {
  wheel: () => { play('wheel'); wx.vibrateShort({ type: 'light' }); },
  lighterOpen: () => { play('lighter-open'); wx.vibrateShort({ type: 'light' }); },
  inhale: () => play('inhale'),
  exhale: () => play('exhale'),
  exhaleSoft: () => play('exhale-soft'),
  ashFall: () => { play('ash-fall'); wx.vibrateShort({ type: 'light' }); },
  stub: () => { play('stub'); wx.vibrateShort({ type: 'heavy' }); },
  phase: (p: string) => { if (p === 'PICK') play('car-rain', true); if (p === 'ARCHIVE') stop('car-rain'); },
};

/** 释放音效池（页面卸载时调用，避免多次仪式间 InnerAudioContext 泄漏） */
export function unloadSfx() {
  for (const k of Object.keys(pool)) { pool[k].stop(); pool[k].destroy(); delete pool[k]; }
}
