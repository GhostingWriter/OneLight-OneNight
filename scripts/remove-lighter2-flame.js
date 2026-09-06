// Remove the seven disconnected baked-flame components from the supplied lighter2 scan.
// The guards intentionally bind this operation to the exact audited source asset.
// Usage: node scripts/remove-lighter2-flame.js <source.glb> <stripped.glb>
const crypto = require('crypto');
const fs = require('fs');

const input = process.argv[2];
const output = process.argv[3];
if (!input || !output) throw new Error('usage: node scripts/remove-lighter2-flame.js <source.glb> <stripped.glb>');

const EXPECTED_SHA256 = 'b1a2f5b1faeea85bb682ff3d44d9513ee6e68ee4b67d88312927614419908994';
const FLAME_ROOTS = new Set([215781, 214413, 213243, 214757, 212462, 212021, 211997]);
const EXPECTED_FLAME_TRIANGLES = 8238;
const EXPECTED_FLAME_BOUNDS = {
  min: [0.150452, -0.032489, -1.022021],
  max: [0.219085, 0.034530, -0.808952],
};

const source = fs.readFileSync(input);
const sha256 = crypto.createHash('sha256').update(source).digest('hex');
if (sha256 !== EXPECTED_SHA256) {
  throw new Error(`unexpected lighter2 source SHA-256: ${sha256}`);
}
if (source.toString('ascii', 0, 4) !== 'glTF' || source.readUInt32LE(4) !== 2) {
  throw new Error('expected a GLB 2.0 file');
}

const jsonLength = source.readUInt32LE(12);
const json = JSON.parse(source.subarray(20, 20 + jsonLength).toString('utf8'));
if (!json.meshes || json.meshes.length !== 1 || json.meshes[0].primitives.length !== 1) {
  throw new Error('expected lighter2 to contain exactly one mesh primitive');
}
const binHeader = 20 + jsonLength;
const binLength = source.readUInt32LE(binHeader);
const binStart = binHeader + 8;
const bin = Buffer.from(source.subarray(binStart, binStart + binLength));
const primitive = json.meshes[0].primitives[0];
const positionAccessor = json.accessors[primitive.attributes.POSITION];
const indexAccessor = json.accessors[primitive.indices];
const positionView = json.bufferViews[positionAccessor.bufferView];
const indexView = json.bufferViews[indexAccessor.bufferView];
if (positionAccessor.componentType !== 5126 || positionAccessor.type !== 'VEC3') {
  throw new Error('expected float32 VEC3 positions');
}
if (indexAccessor.componentType !== 5125 || indexAccessor.type !== 'SCALAR') {
  throw new Error('expected uint32 triangle indices');
}

const positionBase = (positionView.byteOffset || 0) + (positionAccessor.byteOffset || 0);
const positionStride = positionView.byteStride || 12;
const indexBase = (indexView.byteOffset || 0) + (indexAccessor.byteOffset || 0);
const indexCount = indexAccessor.count;
const parent = new Int32Array(positionAccessor.count);
const rank = new Uint8Array(positionAccessor.count);
for (let i = 0; i < parent.length; i++) parent[i] = i;
function find(value) {
  let root = value;
  while (parent[root] !== root) root = parent[root];
  while (parent[value] !== value) { const next = parent[value]; parent[value] = root; value = next; }
  return root;
}
function union(a, b) {
  a = find(a); b = find(b);
  if (a === b) return;
  if (rank[a] < rank[b]) { const tmp = a; a = b; b = tmp; }
  parent[b] = a;
  if (rank[a] === rank[b]) rank[a]++;
}
function readIndex(i) { return bin.readUInt32LE(indexBase + i * 4); }
for (let i = 0; i < indexCount; i += 3) {
  const a = readIndex(i), b = readIndex(i + 1), c = readIndex(i + 2);
  union(a, b); union(a, c);
}

const kept = [];
const removedVertices = new Set();
let removedTriangles = 0;
const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
for (let i = 0; i < indexCount; i += 3) {
  const ids = [readIndex(i), readIndex(i + 1), readIndex(i + 2)];
  if (!FLAME_ROOTS.has(find(ids[0]))) {
    kept.push(ids[0], ids[1], ids[2]);
    continue;
  }
  removedTriangles++;
  for (const id of ids) removedVertices.add(id);
}
for (const id of removedVertices) {
  const base = positionBase + id * positionStride;
  for (let axis = 0; axis < 3; axis++) {
    const value = bin.readFloatLE(base + axis * 4);
    bounds.min[axis] = Math.min(bounds.min[axis], value);
    bounds.max[axis] = Math.max(bounds.max[axis], value);
  }
}
function closeEnough(a, b) { return Math.abs(a - b) < 0.000002; }
if (removedTriangles !== EXPECTED_FLAME_TRIANGLES || removedVertices.size !== 4487 ||
    !bounds.min.every((value, axis) => closeEnough(value, EXPECTED_FLAME_BOUNDS.min[axis])) ||
    !bounds.max.every((value, axis) => closeEnough(value, EXPECTED_FLAME_BOUNDS.max[axis]))) {
  throw new Error(`flame audit mismatch: triangles=${removedTriangles}, vertices=${removedVertices.size}, bounds=${JSON.stringify(bounds)}`);
}

for (let i = 0; i < kept.length; i++) bin.writeUInt32LE(kept[i], indexBase + i * 4);
bin.fill(0, indexBase + kept.length * 4, indexBase + indexCount * 4);
indexAccessor.count = kept.length;

let jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
const jsonPadding = (4 - (jsonBytes.length % 4)) % 4;
if (jsonPadding) jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(jsonPadding, 0x20)]);
const binPadding = (4 - (bin.length % 4)) % 4;
const paddedBin = binPadding ? Buffer.concat([bin, Buffer.alloc(binPadding)]) : bin;
const totalLength = 12 + 8 + jsonBytes.length + 8 + paddedBin.length;
const result = Buffer.alloc(totalLength);
result.write('glTF', 0, 'ascii');
result.writeUInt32LE(2, 4);
result.writeUInt32LE(totalLength, 8);
result.writeUInt32LE(jsonBytes.length, 12);
result.writeUInt32LE(0x4e4f534a, 16);
jsonBytes.copy(result, 20);
const outputBinHeader = 20 + jsonBytes.length;
result.writeUInt32LE(paddedBin.length, outputBinHeader);
result.writeUInt32LE(0x004e4942, outputBinHeader + 4);
paddedBin.copy(result, outputBinHeader + 8);
fs.writeFileSync(output, result);
console.log(JSON.stringify({ input, output, sha256, removedComponents: FLAME_ROOTS.size,
  removedTriangles, removedVertices: removedVertices.size, remainingTriangles: kept.length / 3, bounds }, null, 2));
