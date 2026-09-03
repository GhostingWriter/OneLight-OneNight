// 程序化 equirect 环境贴图：深夜车内——上冷蓝、水平暖橙灯带、下近黑。
// 金属质感 90% 来自环境贴图（设计文档 §5.3）；P0 用 canvas 生成，P1 换 HDR 同名替换。
// neutral=true 输出无暖色的冷调环境（首页道具展示用），默认暖橙车内（仪式页场景）。
import * as THREE from 'three-platformize';

export function makeEnvTexture(neutral?: boolean): THREE.Texture {
  const ENV_W = 256, ENV_H = 128;
  const c = wx.createOffscreenCanvas({ type: '2d', width: ENV_W, height: ENV_H } as any);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, ENV_H);
  if (neutral) {
    g.addColorStop(0.00, '#3E4A5E');   // 冷灰蓝顶
    g.addColorStop(0.45, '#262A33');
    g.addColorStop(0.62, '#4E5A6E');   // 冷白水平高光带
    g.addColorStop(0.80, '#1B1E25');
    g.addColorStop(1.00, '#0A0B0E');
  } else {
    g.addColorStop(0.00, '#2A3648');   // 车窗冷蓝顶
    g.addColorStop(0.45, '#241408');   // 暗部
    g.addColorStop(0.62, '#7A3D12');   // 仪表盘暖橙水平带（金属高光带）
    g.addColorStop(0.80, '#1A0D06');
    g.addColorStop(1.00, '#060403');
  }
  ctx.fillStyle = g; ctx.fillRect(0, 0, ENV_W, ENV_H);
  // 灯带亮斑：给金属一条可反射的高光
  const glow = ctx.createLinearGradient(0, 70, 0, 92);
  const bandColor = neutral ? '220,235,255' : '255,170,96';
  glow.addColorStop(0, `rgba(${bandColor},0)`);
  glow.addColorStop(0.5, `rgba(${bandColor},0.95)`);
  glow.addColorStop(1, `rgba(${bandColor},0)`);
  ctx.fillStyle = glow; ctx.fillRect(0, 70, ENV_W, 22);
  const tex = new THREE.CanvasTexture(c as any);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}
