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
    // 金属读感=亮暗对比：窄亮带（棚拍灯管）+ 深暗部，面钢才会出"铬"的反光层次
    g.addColorStop(0.00, '#7C8CA6');   // 顶极（机身顶面等朝上面反射它——太暗会让开盖露出的顶面发棕）
    g.addColorStop(0.30, '#3A4456');   // 过渡暗带
    g.addColorStop(0.42, '#141821');   // 深暗带（压出对比）
    g.addColorStop(0.50, '#B8CCE8');   // 窄亮带（主灯管高光）
    g.addColorStop(0.56, '#4E5A6E');   // 次亮带
    g.addColorStop(0.78, '#10131A');
    g.addColorStop(1.00, '#07080C');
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
  if (neutral) {
    // 棚拍灯箱：亮带只在竖向，所有立面反射一样亮=平。按方位角补两块局部亮斑
    // （equirect 采样约定：u=0.25↔-Z 前、u=0.5↔+X 侧），立面才会分裂出"这面亮那面暗"的铬感
    const box = (cx: number, cy: number, rx: number, ry: number, a: number) => {
      const s = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
      s.addColorStop(0, `rgba(235,244,255,${a})`);
      s.addColorStop(0.7, `rgba(220,235,255,${a * 0.45})`);
      s.addColorStop(1, 'rgba(220,235,255,0)');
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(1, ry / rx); ctx.translate(-cx, -cy);
      ctx.fillStyle = s;
      ctx.beginPath(); ctx.arc(cx, cy, rx, 0, 6.283); ctx.fill();
      ctx.restore();
    };
    box(64, 50, 30, 20, 0.95);    // -Z 面主灯（仪式页打火机正面反射）
    box(128, 56, 40, 24, 0.55);   // +X 侧副灯
    box(190, 54, 26, 18, 0.35);   // 背侧弱灯（转面时也有内容）
  }
  const tex = new THREE.CanvasTexture(c as any);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}
