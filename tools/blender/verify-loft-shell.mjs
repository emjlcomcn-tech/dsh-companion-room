#!/usr/bin/env node
/**
 * Verify the Cozy Loft shell GLB produced by tools/blender/build-loft-shell.py.
 *
 *   node tools/blender/verify-loft-shell.mjs [file.glb] [--dump]
 *
 * Parses the GLB JSON chunk directly (no three.js dependency) and asserts the
 * node / material / bounds contract, then prints a per-node bounding box and
 * the triangle count.
 */
import fs from 'node:fs';

const EXPECTED_NODES = ['Cozy_N', 'Cozy_S', 'Cozy_E', 'Cozy_W', 'Cozy_Roof'];
const EXPECTED_MATERIALS = ['Plaster', 'WoodSlat', 'WoodWarm', 'Stone', 'BeamDark', 'White', 'Glass', 'DoorWalnut'];
const BOUNDS_MIN = [-0.1, 0, -0.1];
const BOUNDS_MAX = [15.7, 5.65, 10.1];
const CORNER = { x: 11.9, z: 6.3 };
const MAX_TRIS = 4000;
const FINISH = ['Plaster', 'Stone', 'WoodSlat', 'WoodWarm'];

function readGlb(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 12 || buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB: ' + file);
  const total = buf.readUInt32LE(8);
  let off = 12, json = null, bin = null;
  while (off + 8 <= total) {
    const len = buf.readUInt32LE(off);
    const type = buf.readUInt32LE(off + 4);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8').replace(/\0+$/, ''));
    else if (type === 0x004e4942) bin = data;
    off += 8 + len + ((4 - (len % 4)) % 4);
  }
  if (!json) throw new Error('no JSON chunk in ' + file);
  return { json, bin: bin || Buffer.alloc(0) };
}

function readAccessor(json, bin, index) {
  const acc = json.accessors[index];
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type];
  const ctype = acc.componentType;
  const size = ctype === 5126 || ctype === 5125 ? 4 : (ctype === 5123 || ctype === 5122 ? 2 : 1);
  const bv = json.bufferViews[acc.bufferView];
  const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = bv.byteStride || size * n;
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const out = new Float64Array(acc.count * n);
  for (let i = 0; i < acc.count; i++) {
    for (let c = 0; c < n; c++) {
      const o = base + i * stride + c * size;
      if (ctype === 5126) out[i * n + c] = dv.getFloat32(o, true);
      else if (ctype === 5125) out[i * n + c] = dv.getUint32(o, true);
      else if (ctype === 5123) out[i * n + c] = dv.getUint16(o, true);
      else if (ctype === 5122) out[i * n + c] = dv.getInt16(o, true);
      else if (ctype === 5121) out[i * n + c] = dv.getUint8(o);
      else out[i * n + c] = dv.getInt8(o);
    }
  }
  return out;
}

function nodeMatrix(node) {
  const t = node.translation || [0, 0, 0];
  const r = node.rotation || [0, 0, 0, 1];
  const s = node.scale || [1, 1, 1];
  const x = r[0], y = r[1], z = r[2], w = r[3];
  const m = [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0,
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0,
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0,
    t[0], t[1], t[2], 1
  ];
  for (let c = 0; c < 3; c++) { m[c * 4] *= s[c]; m[c * 4 + 1] *= s[c]; m[c * 4 + 2] *= s[c]; }
  return m;
}

function xform(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
  ];
}

function isIdentity(node) {
  const t = node.translation || [0, 0, 0];
  const r = node.rotation || [0, 0, 0, 1];
  const s = node.scale || [1, 1, 1];
  return t.every(v => Math.abs(v) < 1e-6) &&
    Math.abs(r[0]) < 1e-6 && Math.abs(r[1]) < 1e-6 && Math.abs(r[2]) < 1e-6 && Math.abs(r[3] - 1) < 1e-6 &&
    s.every(v => Math.abs(v - 1) < 1e-6);
}

function collect(json, bin) {
  const nodes = [];
  const scene = json.scenes[json.scene || 0];
  for (const ni of scene.nodes) {
    const node = json.nodes[ni];
    const m = nodeMatrix(node);
    const tris = [];
    if (node.mesh !== undefined) {
      for (const prim of json.meshes[node.mesh].primitives) {
        const pos = readAccessor(json, bin, prim.attributes.POSITION);
        const idx = prim.indices === undefined ? null : readAccessor(json, bin, prim.indices);
        const mat = json.materials[prim.material] ? json.materials[prim.material].name : '?';
        const count = idx ? idx.length : pos.length / 3;
        for (let i = 0; i < count; i += 3) {
          const pt = k => {
            const o = idx ? idx[i + k] : i + k;
            return xform(m, [pos[o * 3], pos[o * 3 + 1], pos[o * 3 + 2]]);
          };
          tris.push({ a: pt(0), b: pt(1), c: pt(2), mat });
        }
      }
    }
    nodes.push({ name: node.name, node, tris });
  }
  return nodes;
}

function triBox(t) {
  const xs = [t.a[0], t.b[0], t.c[0]], ys = [t.a[1], t.b[1], t.c[1]], zs = [t.a[2], t.b[2], t.c[2]];
  return { min: [Math.min(...xs), Math.min(...ys), Math.min(...zs)], max: [Math.max(...xs), Math.max(...ys), Math.max(...zs)] };
}

const EPS = 1e-3;   // glTF stores float32, so faces that touch an opening edge
                    // are a hair off; only real coverage must be reported

function overlaps(t, rect) {
  const b = triBox(t);
  return b.max[0] > rect.x0 + EPS && b.min[0] < rect.x1 - EPS &&
    b.max[1] > rect.y0 + EPS && b.min[1] < rect.y1 - EPS &&
    b.max[2] > rect.z0 + EPS && b.min[2] < rect.z1 - EPS;
}

const args = process.argv.slice(2);
const dump = args.includes('--dump');
const file = args.find(a => !a.startsWith('--')) || 'lib/r3d/loft-shell.glb';

const { json, bin } = readGlb(file);
const nodes = collect(json, bin);
const mats = (json.materials || []).map(m => m.name);
let tris = 0;
for (const n of nodes) tris += n.tris.length;

console.log('file      : ' + file);
console.log('nodes     : ' + nodes.map(n => n.name).join(', '));
console.log('materials : ' + mats.join(', '));
console.log('triangles : ' + tris);
for (const n of nodes) {
  if (!n.tris.length) { console.log('  ' + n.name.padEnd(10) + ' (empty)'); continue; }
  const bb = n.tris.map(triBox);
  const min = [0, 1, 2].map(i => Math.min(...bb.map(b => b.min[i])));
  const max = [0, 1, 2].map(i => Math.max(...bb.map(b => b.max[i])));
  const used = [...new Set(n.tris.map(t => t.mat))].join(',');
  console.log('  ' + n.name.padEnd(10) + ' x[' + min[0].toFixed(3) + ',' + max[0].toFixed(3) + ']' +
    ' y[' + min[1].toFixed(3) + ',' + max[1].toFixed(3) + ']' +
    ' z[' + min[2].toFixed(3) + ',' + max[2].toFixed(3) + ']' +
    '  tris=' + n.tris.length + '  ' + used);
}

const errors = [];
const seen = new Set();

console.log('materials per node:');
for (const n of nodes) {
  const byMat = new Map();
  for (const t of n.tris) {
    if (!byMat.has(t.mat)) byMat.set(t.mat, []);
    byMat.get(t.mat).push(t);
  }
  for (const [mat, list] of byMat) {
    const bb = list.map(triBox);
    const min = [0, 1, 2].map(i => Math.min(...bb.map(b => b.min[i])));
    const max = [0, 1, 2].map(i => Math.max(...bb.map(b => b.max[i])));
    console.log('  ' + n.name.padEnd(10) + ' ' + mat.padEnd(10) +
      ' tris=' + String(list.length).padStart(4) +
      ' x[' + min[0].toFixed(3) + ',' + max[0].toFixed(3) + ']' +
      ' y[' + min[1].toFixed(3) + ',' + max[1].toFixed(3) + ']' +
      ' z[' + min[2].toFixed(3) + ',' + max[2].toFixed(3) + ']');
  }
}
const ok = (cond, msg) => { if (!cond) errors.push(msg); };

const names = nodes.map(n => n.name);
for (const want of EXPECTED_NODES) ok(names.includes(want), 'missing node ' + want);
ok(names.length === EXPECTED_NODES.length, 'expected exactly 5 root nodes, got ' + names.length);
for (const n of nodes) ok(isIdentity(n.node), 'node ' + n.name + ' is not identity transform');
for (const want of EXPECTED_MATERIALS) ok(mats.includes(want), 'missing material ' + want);
ok(mats.length === EXPECTED_MATERIALS.length, 'expected exactly ' + EXPECTED_MATERIALS.length + ' materials, got ' + mats.length);
const glass = (json.materials || []).find(m => m.name === 'Glass');
ok(glass && glass.alphaMode === 'BLEND', 'Glass material is not alphaMode BLEND');
ok(tris <= MAX_TRIS, 'triangle budget exceeded: ' + tris + ' > ' + MAX_TRIS);

const all = nodes.flatMap(n => n.tris);
if (all.length) {
  const bb = all.map(triBox);
  const min = [0, 1, 2].map(i => Math.min(...bb.map(b => b.min[i])));
  const max = [0, 1, 2].map(i => Math.max(...bb.map(b => b.max[i])));
  console.log('bbox      : x[' + min[0].toFixed(3) + ',' + max[0].toFixed(3) + ']' +
    ' y[' + min[1].toFixed(3) + ',' + max[1].toFixed(3) + ']' +
    ' z[' + min[2].toFixed(3) + ',' + max[2].toFixed(3) + ']');
  for (let i = 0; i < 3; i++) {
    ok(min[i] >= BOUNDS_MIN[i] - 1e-4, 'bbox min ' + ['x', 'y', 'z'][i] + ' ' + min[i].toFixed(3) + ' < ' + BOUNDS_MIN[i]);
    ok(max[i] <= BOUNDS_MAX[i] + 1e-4, 'bbox max ' + ['x', 'y', 'z'][i] + ' ' + max[i].toFixed(3) + ' > ' + BOUNDS_MAX[i]);
  }
}

for (const n of nodes) {
  for (const t of n.tris) {
    const b = triBox(t);
    if (b.max[0] > CORNER.x && b.max[2] > CORNER.z) {
      errors.push('geometry in terrace corner (x>' + CORNER.x + ' && z>' + CORNER.z + ') in node ' + n.name);
      break;
    }
  }
}

const OPENINGS = {
  Cozy_N: [{ x0: 1.4, x1: 5.4, y0: 3.0, y1: 4.7 }, { x0: 6.15, x1: 15.55, y0: 0.04, y1: 5.51 }],
  Cozy_W: [{ x0: 1.15, x1: 2.35, y0: 0.45, y1: 4.6 }, { x0: 3.3, x1: 9.3, y0: 3.0, y1: 4.7 }, { x0: 6.35, x1: 7.15, y0: 1.45, y1: 2.25 }],
  Cozy_E: [{ x0: 0.02, x1: 5.99, y0: 0.04, y1: 5.51 }],
  Cozy_S: [{ x0: 7.15, x1: 8.55, y0: 0.0, y1: 2.75 }, { x0: 8.95, x1: 11.25, y0: 0.95, y1: 2.75 }]
};
for (const n of nodes) {
  const list = OPENINGS[n.name];
  if (!list) continue;
  for (const t of n.tris) {
    if (!FINISH.includes(t.mat)) continue;
    for (const o of list) {
      const b = triBox(t);
      const rect = n.name === 'Cozy_N' ? { x0: o.x0, x1: o.x1, y0: o.y0, y1: o.y1, z0: -0.15, z1: 0.15 }
        : n.name === 'Cozy_W' ? { x0: -0.15, x1: 0.15, y0: o.y0, y1: o.y1, z0: o.x0, z1: o.x1 }
        : n.name === 'Cozy_E' ? { x0: 15.45, x1: 15.75, y0: o.y0, y1: o.y1, z0: o.x0, z1: o.x1 }
        : { x0: o.x0, x1: o.x1, y0: o.y0, y1: o.y1, z0: 9.85, z1: 10.15 };
      if (overlaps(t, rect)) {
        const bb = triBox(t);
        const key = n.name + '|' + t.mat + '|' + bb.min.map(v => v.toFixed(3)) + '|' + bb.max.map(v => v.toFixed(3));
        if (!seen.has(key)) {
          seen.add(key);
          errors.push('finish ' + t.mat + ' covers a window opening in ' + n.name + ' (' + JSON.stringify(o) +
            ') box x[' + bb.min[0].toFixed(3) + ',' + bb.max[0].toFixed(3) + '] y[' + bb.min[1].toFixed(3) + ',' + bb.max[1].toFixed(3) +
            '] z[' + bb.min[2].toFixed(3) + ',' + bb.max[2].toFixed(3) + ']');
        }
        break;
      }
    }
  }
}

function materialBox(nodeName, matName) {
  const n = nodes.find(node => node.name === nodeName);
  const list = n ? n.tris.filter(t => t.mat === matName) : [];
  ok(list.length > 0, nodeName + ' missing material ' + matName);
  if (!list.length) return null;
  const bb = list.map(triBox);
  return {
    min: [0, 1, 2].map(i => Math.min(...bb.map(b => b.min[i]))),
    max: [0, 1, 2].map(i => Math.max(...bb.map(b => b.max[i]))),
  };
}

function assertMaterialBox(nodeName, matName, box) {
  const got = materialBox(nodeName, matName);
  if (!got) return;
  const axes = ['x', 'y', 'z'];
  for (let i = 0; i < 3; i++) {
    ok(Math.abs(got.min[i] - box[i][0]) <= 1e-3,
      nodeName + ' ' + matName + ' min ' + axes[i] + ' ' + got.min[i].toFixed(4) + ' != ' + box[i][0]);
    ok(Math.abs(got.max[i] - box[i][1]) <= 1e-3,
      nodeName + ' ' + matName + ' max ' + axes[i] + ' ' + got.max[i].toFixed(4) + ' != ' + box[i][1]);
  }
}

assertMaterialBox('Cozy_S', 'DoorWalnut', [[7.21, 8.15], [0.03, 2.32], [9.97, 10.03]]);
assertMaterialBox('Cozy_S', 'Glass', [[7.21, 11.19], [0.03, 2.69], [9.99, 10.01]]);
assertMaterialBox('Cozy_S', 'Stone', [[1.25, 9.75], [2.95, 5.60], [9.84, 9.90]]);

if (dump) console.log('(dump mode: assertions still checked)');
if (errors.length) {
  console.log('');
  console.log('FAIL (' + errors.length + ')');
  for (const e of errors) console.log('  - ' + e);
  process.exit(1);
}
console.log('');
console.log('OK: all assertions passed');
