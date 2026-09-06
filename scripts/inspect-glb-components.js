// Inspect connected triangle components in a single-primitive GLB mesh.
// Usage: node scripts/inspect-glb-components.js glb/lighter2.glb
const fs = require('fs');

const file = process.argv[2];
if (!file) throw new Error('usage: node scripts/inspect-glb-components.js <file.glb>');

const bytes = fs.readFileSync(file);
if (bytes.toString('ascii', 0, 4) !== 'glTF') throw new Error('not a binary glTF file');
const jsonLength = bytes.readUInt32LE(12);
const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8'));
const binHeader = 20 + jsonLength;
const binStart = binHeader + 8;
const primitive = json.meshes[0].primitives[0];
const positionAccessor = json.accessors[primitive.attributes.POSITION];
const indexAccessor = json.accessors[primitive.indices];
const positionView = json.bufferViews[positionAccessor.bufferView];
const indexView = json.bufferViews[indexAccessor.bufferView];
const positionBase = binStart + (positionView.byteOffset || 0) + (positionAccessor.byteOffset || 0);
const indexBase = binStart + (indexView.byteOffset || 0) + (indexAccessor.byteOffset || 0);
const positionStride = positionView.byteStride || 12;
const indexSize = indexAccessor.componentType === 5125 ? 4 : indexAccessor.componentType === 5123 ? 2 : 1;
const readIndex = indexSize === 4
  ? (i) => bytes.readUInt32LE(indexBase + i * 4)
  : indexSize === 2
    ? (i) => bytes.readUInt16LE(indexBase + i * 2)
    : (i) => bytes.readUInt8(indexBase + i);

const parent = new Int32Array(positionAccessor.count);
const rank = new Uint8Array(positionAccessor.count);
for (let i = 0; i < parent.length; i++) parent[i] = i;
function find(x) {
  let root = x;
  while (parent[root] !== root) root = parent[root];
  while (parent[x] !== x) { const next = parent[x]; parent[x] = root; x = next; }
  return root;
}
function union(a, b) {
  a = find(a); b = find(b);
  if (a === b) return;
  if (rank[a] < rank[b]) { const tmp = a; a = b; b = tmp; }
  parent[b] = a;
  if (rank[a] === rank[b]) rank[a]++;
}

for (let i = 0; i < indexAccessor.count; i += 3) {
  const a = readIndex(i), b = readIndex(i + 1), c = readIndex(i + 2);
  union(a, b); union(a, c);
}

const components = new Map();
for (let i = 0; i < indexAccessor.count; i += 3) {
  const ids = [readIndex(i), readIndex(i + 1), readIndex(i + 2)];
  const root = find(ids[0]);
  let component = components.get(root);
  if (!component) {
    component = { root, triangles: 0, vertices: new Set(), min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    components.set(root, component);
  }
  component.triangles++;
  for (const id of ids) component.vertices.add(id);
}

for (const component of components.values()) {
  for (const id of component.vertices) {
    const base = positionBase + id * positionStride;
    for (let axis = 0; axis < 3; axis++) {
      const value = bytes.readFloatLE(base + axis * 4);
      component.min[axis] = Math.min(component.min[axis], value);
      component.max[axis] = Math.max(component.max[axis], value);
    }
  }
}

const sorted = [...components.values()].sort((a, b) => b.triangles - a.triangles);
const compact = (component) => ({
  root: component.root,
  triangles: component.triangles,
  vertices: component.vertices.size,
  min: component.min.map((value) => +value.toFixed(6)),
  max: component.max.map((value) => +value.toFixed(6)),
});
console.log(JSON.stringify({
  file,
  components: sorted.length,
  positionCount: positionAccessor.count,
  triangleCount: indexAccessor.count / 3,
  largest: sorted.slice(0, 50).map(compact),
  // lighter2's scanned flame is expected near the positive-X, negative-Z top.
  // Listing every component in that region makes the eventual removal rule auditable.
  positiveXTop: sorted.filter((component) => component.max[0] > 0.1 && component.min[2] < -0.72).map(compact),
}, null, 2));
