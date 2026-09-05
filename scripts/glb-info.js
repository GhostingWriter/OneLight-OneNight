// 诊断脚本：dump 指定 GLB 的节点变换/材质/顶点包围盒（默认检查源文件 lighter.glb）
const fs = require('fs');
const file = process.argv[2] || 'lighter.glb';
const b = fs.readFileSync(file);
console.log('file:', file);
const jsonLen = b.readUInt32LE(12);
const json = JSON.parse(b.slice(20, 20 + jsonLen).toString());
console.log('asset:', JSON.stringify(json.asset));
console.log('scene:', json.scene, 'nodes:', json.nodes.length);
for (const n of json.nodes) {
  console.log(n.name, 'T', JSON.stringify(n.translation), 'R', JSON.stringify(n.rotation), 'S', JSON.stringify(n.scale), 'M', n.matrix ? JSON.stringify(n.matrix) : '-', 'mesh', n.mesh);
}
console.log('materials:', JSON.stringify((json.materials || []).map(m => ({
  name: m.name,
  pbr: !!m.pbrMetallicRoughness,
  baseTex: !!(m.pbrMetallicRoughness && m.pbrMetallicRoughness.baseColorTexture),
  metal: m.pbrMetallicRoughness && m.pbrMetallicRoughness.metallicFactor,
  rough: m.pbrMetallicRoughness && m.pbrMetallicRoughness.roughnessFactor,
  normal: !!m.normalTexture,
  mode: m.alphaMode,
  doubleSide: m.doubleSide
})), null, 1));
console.log('extensionsUsed:', json.extensionsUsed, 'extensionsRequired:', json.extensionsRequired);
console.log('images:', (json.images || []).map(i => i.uri ? String(i.uri).slice(0, 40) : 'bufferView' + i.bufferView + ' mime ' + (i.mimeType || '')));
const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
let off = 20 + jsonLen;
const binLen = b.readUInt32LE(off);
const binStart = off + 8;
for (const [mi, m] of (json.meshes || []).entries()) {
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], total = 0;
  for (const p of m.primitives) {
    const posAcc = json.accessors[p.attributes.POSITION];
    total += posAcc.count;
    const bv = json.bufferViews[posAcc.bufferView];
    const base = binStart + (bv.byteOffset || 0) + (posAcc.byteOffset || 0);
    for (let i = 0; i < posAcc.count; i++) {
      for (let k = 0; k < 3; k++) {
        const v = dv.getFloat32(base + i * 12 + k * 4, true);
        if (v < mn[k]) mn[k] = v;
        if (v > mx[k]) mx[k] = v;
      }
    }
  }
  console.log('mesh', mi, m.name, 'verts', total, 'min', mn.map(v => v.toFixed(3)).join(','), 'max', mx.map(v => v.toFixed(3)).join(','));
}
console.log('bin chunk bytes:', binLen);
