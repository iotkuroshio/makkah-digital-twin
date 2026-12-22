import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EQUIPMENT, Sim } from './equipment.js';
import * as X from './extras.js';

// ---------- renderer / scene ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 3000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.495; controls.minDistance = 3; controls.maxDistance = 160;
controls.screenSpacePanning = true;

const sun = new THREE.DirectionalLight(0xfff3e2, 3.0);
sun.position.set(-40, 60, 35); sun.castShadow = true;
const sc = sun.shadow.camera; sc.left = -55; sc.right = 55; sc.top = 55; sc.bottom = -55; sc.near = 1; sc.far = 260; sc.updateProjectionMatrix();
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
sun.target.position.set(0, 0, -2); sun.position.set(46, 58, 36); // right-front sun: shadows fall towards the default (left-front) camera
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xdfeaff, 0xb8a58c, 0.35);
scene.add(hemi);

// clipping plane shared by all "cut-away" materials (building + interiors)
const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e5);
const CLIP = [clipPlane];

// ---------- quality ----------
const qsel = document.getElementById('quality');
let quality = 'high';
try { quality = localStorage.getItem('mt_quality') || 'high'; } catch (e) {}
qsel.value = quality;
function applyQuality() {
  const dpr = window.devicePixelRatio || 1;
  renderer.setPixelRatio(quality === 'high' ? Math.min(dpr, 1.75) : 1);
  const s = quality === 'high' ? 4096 : 2048;
  if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  resize();
}
qsel.onchange = () => { quality = qsel.value; try { localStorage.setItem('mt_quality', quality); } catch (e) {} applyQuality(); };
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
applyQuality();

// ---------- loading ----------
const lbar = document.getElementById('lbar'), lpct = document.getElementById('lpct');
const manager = new THREE.LoadingManager();
let modelFrac = 0, envDone = 0;
function progress() { const p = Math.round((modelFrac * 0.92 + envDone * 0.08) * 100); lbar.style.width = p + '%'; lpct.textContent = p + '%'; }

new RGBELoader(manager).load('/assets/sky.hdr', (tex) => {
  tex.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = tex; scene.background = tex;
  scene.environmentRotation.y = THREE.MathUtils.degToRad(200);
  scene.backgroundRotation.y = THREE.MathUtils.degToRad(200);
  scene.environmentIntensity = 0.6;
  envDone = 1; progress();
});

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const PARTS = [
  { name: 'ext', label: 'Outside' },
  { name: 'gf', label: 'Ground floor', view: 'gf' },
  { name: 'ff', label: 'First floor', view: 'ff' },
];
const partReady = { ext: false, gf: false, ff: false };
let manifest = null;
// each model is stored in pieces of up to 4 MB (assets/<name>.glb.p0, .p1 ...); download them in parallel and join
async function fetchPieces(name, onFrac) {
  if (!manifest) manifest = await (await fetch('/assets/parts.json', { cache: 'no-cache' })).json();
  const m = manifest[name + '.glb'];
  const pieces = new Array(m.n); let got = 0;
  await Promise.all(Array.from({ length: m.n }, (_, i) => i).map(async (i) => {
    const r = await fetch(`/assets/${name}.glb.p${i}`);
    if (!r.ok) throw new Error('HTTP ' + r.status + ' for piece ' + i);
    const rd = r.body.getReader(); const bufs = []; let len = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; bufs.push(value); len += value.length; got += value.length; onFrac(got / m.size); }
    const out = new Uint8Array(len); let o = 0; for (const b of bufs) { out.set(b, o); o += b.length; }
    pieces[i] = out;
  }));
  const all = new Uint8Array(m.size); let o = 0; for (const p of pieces) { all.set(p, o); o += p.length; }
  return all.buffer;
}
async function loadPart(i) {
  const P = PARTS[i];
  const buf = await fetchPieces(P.name, (f) => {
    if (i === 0) { modelFrac = Math.min(1, f); progress(); }
    else setFloorProgress(P.view, Math.min(99, Math.round(f * 100)));
  });
  return new Promise((res, rej) => loader.parse(buf, '', (g) => res(g.scene), rej));
}
function setFloorProgress(v, pct) {
  const b = document.querySelector(`.views button[data-view="${v}"]`);
  if (!b) return;
  if (pct === null) { b.textContent = b.dataset.label; b.disabled = false; return; }
  b.dataset.label = b.dataset.label || b.textContent; b.disabled = true; b.textContent = `${b.dataset.label} ${pct}%`;
}
setFloorProgress('gf', 0); setFloorProgress('ff', 0);
(async () => {
  try {
    const ext = await loadPart(0);
    addPart(ext); X.relocateSplitACs(equip); X.addFans(buckets, equip); finalize(); setView('ext', true);
    document.getElementById('loader').style.opacity = 0;
    setTimeout(() => document.getElementById('loader').remove(), 700);
    setTimeout(() => { const h = document.getElementById('hint'); if (h) h.style.opacity = 0; }, 9000);
    ready = true;
    for (const i of [1, 2]) {
      const r = await loadPart(i); addPart(r);
      try {
        if (PARTS[i].view === 'gf') { X.setupEscalators(equip); X.setupDoors(equip); X.addElectricalRoom(buckets, equip); X.fillFreezers(buckets, equip); X.fillColdRooms(buckets); }
        if (PARTS[i].view === 'ff') { X.setupEscalators(equip); X.addFFPanel(buckets, equip); }
      } catch (err) { console.error('extras', err); }
      finalize();
      partReady[PARTS[i].view] = true; setFloorProgress(PARTS[i].view, null); setView(view, true, true);
    }
  } catch (err) { lpct.textContent = 'Could not load the model. Please refresh the page.'; console.error(err); }
})();

// ---------- build scene from glTF ----------
const NOCLIP_GROUPS = new Set(['Site', 'Plant', 'Parked_Cars']);
const EXT_GROUPS = new Set(['Building', 'Signage', 'Site', 'Plant', 'Parked_Cars']);
const buckets = {}; // name -> Group
for (const b of ['ext', 'roof', 'gf', 'ff', 'span', 'atrium']) { buckets[b] = new THREE.Group(); buckets[b].name = 'bucket_' + b; scene.add(buckets[b]); }
const equip = []; // {def, id, nodes, meshes, bucket, box, center, top}
const SPECIAL = new Set(['CR_Roof', 'MDB_Door']); const specials = {}; X.setSpecials(specials);
const tmpBox = new THREE.Box3();

function groupOf(o) { let n = o; while (n) { if (n.userData && n.userData.grp) return n.userData.grp; n = n.parent; } return null; }

function classify(grp, box, name) {
  if (EXT_GROUPS.has(grp)) {
    if (grp === 'Plant' && box.min.y > 6.6) return 'roof';
    return 'ext';
  }
  if (name && name.startsWith('Utility_Meter')) return 'ext';
  const minY = box.min.y, maxY = box.max.y;
  if (minY >= 3.4) return 'ff';
  if (maxY > 4.2) return 'span';
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  if (cx > -6.5 && cx < 6.5 && cz > -14.5 && cz < -5.5) return 'atrium';
  return 'gf';
}

const clipped = new Set(), matClone = new Map();
// Blender-only panel/tile patterns, redrawn in world space (sizes in metres, colours linear)
const GRID = {
  ACP_Grey: { w: 1.2, h: 1.0, m: 0.012, c1: [0.34, 0.3605, 0.3708], c2: [0.3201, 0.3395, 0.3492], mc: [0.1155, 0.1225, 0.126] },
  ACP_Teal: { w: 1.2, h: 1.0, m: 0.012, c1: [0.01545, 0.3399, 0.2884], c2: [0.01455, 0.3201, 0.2716], mc: [0.00525, 0.1155, 0.098] },
  Annex_Panel: { w: 1.2, h: 0.6, m: 0.012, c1: [0.8, 0.81, 0.82], c2: [0.76, 0.77, 0.79], mc: [0.45, 0.46, 0.48] },
  Floor_Tile: { w: 0.6, h: 0.6, m: 0.004, c1: [0.82, 0.81, 0.78], c2: [0.7954, 0.7857, 0.7566], mc: [0.55, 0.53, 0.5] },
  Ceiling_Tile: { w: 0.6, h: 0.6, m: 0.006, c1: [0.85, 0.85, 0.84], c2: [0.8245, 0.8245, 0.8148], mc: [0.6, 0.6, 0.6] },
  Coldroom_Panel: { w: 1.1, h: 40, m: 0.006, c1: [0.86, 0.87, 0.88], c2: [0.84, 0.85, 0.86], mc: [0.55, 0.56, 0.58] },
};
const FLAT = { Sky_Ceiling: [0.49, 0.59, 0.81] };
function applyGrid(m) {
  const base = (m.name || '').replace(/\.\d+$/, '');
  if (FLAT[base]) { m.color.setRGB(...FLAT[base]); m.map = null; return; }
  const g = GRID[base]; if (!g) return;
  m.map = null; m.color.setRGB(1, 1, 1);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gW = { value: new THREE.Vector2(g.w, g.h) }; sh.uniforms.gM = { value: g.m };
    sh.uniforms.gC1 = { value: new THREE.Vector3(...g.c1) }; sh.uniforms.gC2 = { value: new THREE.Vector3(...g.c2) }; sh.uniforms.gMC = { value: new THREE.Vector3(...g.mc) };
    sh.vertexShader = 'varying vec3 vGW; varying vec3 vGN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 gwp = vec4(transformed, 1.0); vec3 gwn = objectNormal;
      #ifdef USE_INSTANCING
        gwp = instanceMatrix * gwp; gwn = mat3(instanceMatrix) * gwn;
      #endif
      vGW = (modelMatrix * gwp).xyz; vGN = mat3(modelMatrix) * gwn;`);
    sh.fragmentShader = 'varying vec3 vGW; varying vec3 vGN; uniform vec2 gW; uniform float gM; uniform vec3 gC1; uniform vec3 gC2; uniform vec3 gMC;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 an = abs(normalize(vGN));
        vec2 gp = an.y > 0.5 ? vGW.xz : (an.x > 0.5 ? vGW.zy : vGW.xy);
        vec2 c = gp / gW; vec2 f = fract(c); vec2 id = floor(c);
        vec2 lw = vec2(gM) / gW; vec2 fw = fwidth(c) * 0.75;
        vec2 inside = smoothstep(lw - fw, lw + fw, f) * (1.0 - smoothstep(1.0 - lw - fw, 1.0 - lw + fw, f));
        float mort = 1.0 - inside.x * inside.y;
        float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 baseC = mix(gC1, gC2, step(0.5, h));
        diffuseColor.rgb = mix(baseC, gMC, mort); }`);
  };
  m.customProgramCacheKey = () => 'grid_' + base;
  m.needsUpdate = true;
}
function fixMaterial(m, clip) {
  applyGrid(m);
  if (m.transmission && m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = Math.min(m.opacity, 0.28); m.depthWrite = false; m.roughness = 0.05; m.metalness = 0; }
  if (m.map) m.map.anisotropy = 8;
  if (clip) { m.clippingPlanes = CLIP; m.clipShadows = true; }
  return m;
}

function addPart(root) {
  root.updateMatrixWorld(true);
  const tops = [...root.children];
  const batches = new Map();
  const equipNodes = new Set();
  const fresh = new Map(); // equipment -> new nodes from this part
  root.traverse((n) => {
    if (!n.name) return;
    for (const def of EQUIPMENT) {
      const id = def.match(n.name);
      if (!id) continue;
      let p = n.parent, inside = false;
      while (p) { if (equipNodes.has(p)) { inside = true; break; } p = p.parent; }
      if (inside) break;
      let e = equip.find((q) => q.id === id);
      if (!e) { e = { def, id, nodes: [], meshes: [], box: new THREE.Box3() }; equip.push(e); }
      e.nodes.push(n); equipNodes.add(n);
      if (!fresh.has(e)) fresh.set(e, []); fresh.get(e).push(n);
      break;
    }
  });

  for (const top of tops) {
    const grp = top.userData.grp || groupOf(top) || 'Building';
    tmpBox.setFromObject(top);
    if (tmpBox.isEmpty()) continue;
    const bucket = classify(grp, tmpBox, top.name);
    const clip = !NOCLIP_GROUPS.has(grp);
    top.traverse((o) => {
      if (!o.isMesh) return;
      if (o.geometry.morphAttributes && Object.keys(o.geometry.morphAttributes).length) { o.geometry.morphAttributes = {}; o.geometry.morphTargetsRelative = false; }
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const fixed = mats.map((m) => {
        if (clip) { if (!clipped.has(m)) { fixMaterial(m, true); clipped.add(m); } return m; }
        if (!matClone.has(m)) matClone.set(m, fixMaterial(m.clone(), false));
        return matClone.get(m);
      });
      o.material = Array.isArray(o.material) ? fixed : fixed[0];
      let p = o; while (p) { if (equipNodes.has(p)) return; p = p.parent; }
      if (SPECIAL.has(top.name)) {
        if (!specials[top.name]) { specials[top.name] = new THREE.Group(); buckets[bucket].add(specials[top.name]); }
        const sm = new THREE.Mesh(o.geometry, o.material); sm.matrixAutoUpdate = false; sm.matrix.copy(o.matrixWorld); sm.receiveShadow = true; sm.castShadow = true;
        specials[top.name].add(sm); return;
      }
      const key = o.geometry.uuid + '|' + fixed.map((m) => m.uuid).join(',') + '|' + bucket;
      let b = batches.get(key);
      if (!b) { b = { geo: o.geometry, mat: o.material, bucket, list: [], noCast: grp === 'Site' }; batches.set(key, b); }
      b.list.push(o.matrixWorld.clone());
    });
  }

  for (const b of batches.values()) {
    let mesh;
    if (b.list.length === 1) { mesh = new THREE.Mesh(b.geo, b.mat); mesh.matrixAutoUpdate = false; mesh.matrix.copy(b.list[0]); }
    else {
      mesh = new THREE.InstancedMesh(b.geo, b.mat, b.list.length);
      b.list.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
    }
    const transparent = Array.isArray(b.mat) ? b.mat.some((m) => m.transparent) : b.mat.transparent;
    mesh.castShadow = !transparent && !b.noCast; mesh.receiveShadow = true;
    buckets[b.bucket].add(mesh);
  }

  for (const [e, nodes] of fresh) {
    for (const n of nodes) e.box.expandByObject(n);
    const grp = groupOf(e.nodes[0]) || 'Building';
    e.bucket = e.def.bucket || classify(grp, e.box, e.nodes[0].name);
    e.center = e.box.getCenter(new THREE.Vector3());
    e.top = new THREE.Vector3(e.center.x, e.box.max.y + 0.35, e.center.z);
    if (!e.group) { e.group = new THREE.Group(); e.group.name = 'EQ_' + e.id; }
    for (const n of nodes) n.traverse((o) => {
      if (!o.isMesh) return;
      const m2 = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => { const c = m.clone(); c.clippingPlanes = m.clippingPlanes; return c; });
      const mesh = new THREE.Mesh(o.geometry, m2.length === 1 ? m2[0] : m2);
      mesh.matrixAutoUpdate = false; mesh.matrix.copy(o.matrixWorld);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.eq = e; mesh.userData.node = o.name || n.name;
      e.meshes.push(mesh); e.group.add(mesh);
    });
    if (e.group.parent) e.group.parent.remove(e.group);
    buckets[e.bucket].add(e.group);
  }
}

function finalize() {
  equip.sort((a, b) => EQUIPMENT.indexOf(a.def) - EQUIPMENT.indexOf(b.def) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  sim = new Sim(equip);
  buildList(); buildPins(); updateStatus();
}

// ---------- views ----------
const VIEWS = {
  ext: { show: ['ext', 'roof'], clip: 1e5, cam: [-34, 22, 26], tgt: [1, 3, -9], sun: 3.0, bg: true },
  gf: { show: ['ext', 'gf', 'span', 'atrium'], clip: 3.45, cam: [10, 30, 15], tgt: [0, 0, -10], sun: 2.0, bg: true },
  ff: { show: ['ext', 'ff', 'span', 'atrium'], clip: 6.75, cam: [10, 33, 15], tgt: [0, 3.9, -10], sun: 2.0, bg: true },
};
let view = 'ext';
const tween = { t: 1, fromP: new THREE.Vector3(), toP: new THREE.Vector3(), fromT: new THREE.Vector3(), toT: new THREE.Vector3() };
function flyTo(p, t, instant) {
  tween.fromP.copy(camera.position); tween.fromT.copy(controls.target);
  tween.toP.copy(p); tween.toT.copy(t); tween.t = instant ? 1 : 0;
  if (instant) { camera.position.copy(p); controls.target.copy(t); }
}
function setView(v, instant, keepCam) {
  if ((v === 'gf' || v === 'ff') && !partReady[v]) return;
  view = v; const V = VIEWS[v];
  for (const [k, g] of Object.entries(buckets)) g.visible = V.show.includes(k);
  clipPlane.constant = V.clip; sun.intensity = V.sun;
  document.querySelectorAll('.views button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
  if (!keepCam) flyTo(new THREE.Vector3(...V.cam), new THREE.Vector3(...V.tgt), instant);
  refreshListDim();
}
document.querySelectorAll('.views button').forEach((b) => (b.onclick = () => setView(b.dataset.view)));

const VIEWS_OF = { chiller: ['ext', 'gf', 'ff'], condenser: ['ext', 'gf', 'ff'], util: ['ext', 'gf', 'ff'], rtu: ['ext'], tank: ['ext'], split: ['ext', 'gf'],
  smdbf: ['ff'], escu: ['gf', 'ff'], escd: ['gf', 'ff'] };
function viewsOf(e) { return VIEWS_OF[e.def.key] || ['gf']; }
function visibleIn(e, v) { return viewsOf(e).includes(v); }
function viewFor(e) {
  if (visibleIn(e, view)) return view;
  return viewsOf(e)[0];
  if (e.bucket === 'gf' || e.bucket === 'atrium') return 'gf';
  if (e.bucket === 'ff') return 'ff';
  if (e.bucket === 'span' || e.bucket === 'both') return view === 'ext' ? 'gf' : view;
  return 'ext';
}

// ---------- equipment list / pins / card ----------
let sim = null, ready = false, selected = null, hovered = null;
const listEl = document.getElementById('eqlist');
function buildList() {
  listEl.innerHTML = '';
  let lastGroup = '';
  for (const e of equip) {
    if (e.def.group !== lastGroup) { const h = document.createElement('div'); h.className = 'eqgrp'; h.textContent = e.def.group; listEl.appendChild(h); lastGroup = e.def.group; }
    const b = document.createElement('button'); b.className = 'eq';
    b.innerHTML = `<span class="d"></span><span class="n"></span><span class="v"></span>`;
    b.querySelector('.n').textContent = e.label;
    b.onclick = () => select(e, true);
    e.listEl = b; listEl.appendChild(b);
  }
  document.getElementById('eqcount').textContent = `· ${equip.length}`;
}
function refreshListDim() { for (const e of equip) if (e.listEl) e.listEl.classList.toggle('dim', !visibleIn(e, view)); }

const pinsEl = document.getElementById('pins');
function buildPins() {
  pinsEl.innerHTML = '';
  for (const e of equip) {
    const p = document.createElement('div'); p.className = 'pin';
    const tip = document.createElement('span'); tip.className = 'tip'; tip.textContent = e.label; p.appendChild(tip);
    p.onclick = (ev) => { ev.stopPropagation(); select(e, true); };
    e.pin = p; pinsEl.appendChild(p);
  }
}
const v3 = new THREE.Vector3();
function updatePins() {
  const w = window.innerWidth, h = window.innerHeight;
  for (const e of equip) {
    const vis = visibleIn(e, view) && buckets[e.bucket === 'both' ? 'span' : e.bucket].visible;
    if (!vis) { e.pin.style.display = 'none'; continue; }
    v3.copy(e.top).project(camera);
    if (v3.z > 1 || v3.x < -1.05 || v3.x > 1.05 || v3.y < -1.05 || v3.y > 1.05) { e.pin.style.display = 'none'; continue; }
    if (view !== 'ext' && e.top.y > VIEWS[view].clip + 0.6 && e.bucket !== 'ext' && e.bucket !== 'roof') { /* still show */ }
    e.pin.style.display = '';
    e.pin.style.left = ((v3.x + 1) / 2) * w + 'px'; e.pin.style.top = ((1 - v3.y) / 2) * h + 'px';
  }
}

const card = document.getElementById('card');
document.getElementById('cardx').onclick = () => select(null);
function select(e, fly) {
  if (selected) setGlow(selected, false);
  selected = e;
  for (const q of equip) { q.listEl && q.listEl.classList.toggle('sel', q === e); q.pin && q.pin.classList.toggle('sel', q === e); }
  if (!e) { card.hidden = true; X.onSelect(null, equip); return; }
  setGlow(e, true);
  card.hidden = false;
  document.getElementById('ctype').textContent = e.def.type;
  document.getElementById('ctitle').textContent = e.label;
  document.getElementById('cloc').textContent = e.def.location(e);
  renderCard();
  X.onSelect(e, equip);
  if (fly) {
    const v = viewFor(e); if (v !== view) setView(v, false, true);
    const [p, t] = framing(e);
    flyTo(p, t);
  }
}
const CAMS = {
  CR_Chiller: [[12.3, 8.2, -10.0], [12.85, 0.5, -16.6]],
  CR_Freezer: [[15.6, 8.2, -10.0], [15.85, 0.5, -16.6]],
  MDB: [[-15.3, 8.6, -13.9], [-15.8, 0.6, -18.3]],
  SMDB_GF: [[-10.6, 3.1, -15.6], [-14.05, 1.5, -17.8]],
  SMDB_FF: [[-15.3, 6.5, -14.8], [-16.1, 5.2, -19.0]],
  Utility_Meter_Cabinet: [[-10.2, 3.4, -33.5], [-11.5, 1.3, -27.2]],
  Escalator_Up: [[3.5, 7.5, -6.5], [-3.7, 2.0, -10.0]],
  Escalator_Down: [[4.0, 7.5, -6.0], [-2.4, 2.0, -10.0]],
};
const BCENTER = new THREE.Vector3(0, 0, -9.7);
function framing(e) {
  if (CAMS[e.id]) return [new THREE.Vector3(...CAMS[e.id][0]), new THREE.Vector3(...CAMS[e.id][1])];
  const size = e.box.getSize(new THREE.Vector3()).length();
  const dist = THREE.MathUtils.clamp(size * 2.4, 5, 30);
  const outside = e.bucket === 'ext' || e.bucket === 'roof';
  const h = new THREE.Vector3(e.center.x - BCENTER.x, 0, e.center.z - BCENTER.z);
  if (!outside) h.negate();                 // inside the store: look at it from the middle of the floor
  if (h.lengthSq() < 4) h.set(1, 0, 0.7);
  h.normalize();
  const p = e.center.clone().addScaledVector(h, dist * 0.8); p.y = e.center.y + dist * 0.6;
  if (!outside && view === 'gf') p.y = Math.max(p.y, 4.6);
  if (!outside && view === 'ff') p.y = Math.max(p.y, 7.6);
  return [p, e.center.clone()];
}
function setGlow(e, on) {
  for (const m of e.meshes) for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
    if (!('emissive' in mat)) continue;
    if (on) { mat.userData._em = mat.emissive.clone(); mat.userData._ei = mat.emissiveIntensity; mat.emissive.set(0x1f7aff); mat.emissiveIntensity = 0.55; }
    else if (mat.userData._em) { mat.emissive.copy(mat.userData._em); mat.emissiveIntensity = mat.userData._ei; }
  }
}

const sparkCv = document.getElementById('spark'), sctx = sparkCv.getContext('2d');
function renderCard() {
  if (!selected || !sim) return;
  const st = sim.state(selected);
  const pill = document.getElementById('cstatus'); pill.className = 'pill ' + st.status; pill.textContent = st.statusText;
  const box = document.getElementById('cmetrics'); box.innerHTML = '';
  for (const m of st.metrics) {
    const d = document.createElement('div'); d.className = 'm';
    d.innerHTML = '<span></span><b></b><i></i>';
    d.children[0].textContent = m.label; d.children[1].textContent = m.value; d.children[2].textContent = m.unit || '';
    box.appendChild(d);
  }
  const ins = document.getElementById('cinsight'); ins.textContent = st.insight; ins.className = 'insight' + (st.status === 'warn' ? ' warn' : '');
  document.getElementById('slabel').textContent = st.trendLabel + ' · last 2 minutes';
  // sparkline
  const W = sparkCv.width, H = sparkCv.height, data = st.trend;
  sctx.clearRect(0, 0, W, H);
  if (data.length > 1) {
    let lo = Math.min(...data), hi = Math.max(...data); if (hi - lo < 1e-6) { hi += 1; lo -= 1; }
    const pad = (hi - lo) * 0.15; lo -= pad; hi += pad;
    const X = (i) => (i / (data.length - 1)) * (W - 4) + 2, Y = (v) => H - 4 - ((v - lo) / (hi - lo)) * (H - 8);
    const grad = sctx.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, 'rgba(31,122,255,.28)'); grad.addColorStop(1, 'rgba(31,122,255,0)');
    sctx.beginPath(); sctx.moveTo(X(0), H); data.forEach((v, i) => sctx.lineTo(X(i), Y(v))); sctx.lineTo(X(data.length - 1), H); sctx.closePath(); sctx.fillStyle = grad; sctx.fill();
    sctx.beginPath(); data.forEach((v, i) => (i ? sctx.lineTo(X(i), Y(v)) : sctx.moveTo(X(i), Y(v)))); sctx.strokeStyle = '#1f7aff'; sctx.lineWidth = 3; sctx.stroke();
  }
}

function updateStatus() {
  if (!sim) return;
  let alerts = 0;
  for (const e of equip) {
    const st = sim.state(e);
    if (st.status === 'warn' || st.status === 'bad') alerts++;
    if (e.listEl) { e.listEl.querySelector('.d').className = 'd ' + st.status; e.listEl.querySelector('.v').textContent = st.short; }
    if (e.pin) e.pin.className = 'pin ' + st.status + (e === selected ? ' sel' : '');
  }
  const s = sim.site();
  document.getElementById('k_kw').textContent = s.kw.toFixed(0) + ' kW';
  document.getElementById('k_kwh').textContent = Math.round(s.kwh).toLocaleString() + ' kWh';
  document.getElementById('k_cold').textContent = `${s.coldOk}/${s.coldTotal} OK`;
  document.getElementById('k_alert').textContent = alerts;
  renderCard();
}
setInterval(() => { if (sim) { sim.tick(); updateStatus(); X.refreshLcds(); } }, 2000);
setInterval(() => { document.getElementById('clock').textContent = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Muscat', hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: 'short' }) + ' GST'; }, 1000);

// ---------- picking ----------
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let downAt = null;
canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
  const hit = pick(e); if (hit) select(hit, true);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.buttons) return;
  const hit = pick(e);
  if (hit !== hovered) { hovered = hit; canvas.style.cursor = hit ? 'pointer' : ''; }
});
function pick(e) {
  if (!ready) return null;
  mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const cands = [];
  for (const q of equip) if (q.group.parent && q.group.parent.visible) cands.push(...q.meshes);
  const hits = ray.intersectObjects(cands, false);
  for (const h of hits) {
    // ignore parts that are cut away above the clip height
    if (h.point.y > clipPlane.constant && h.object.material && (h.object.material.clippingPlanes || (h.object.material[0] && h.object.material[0].clippingPlanes))) continue;
    return h.object.userData.eq;
  }
  return null;
}

// ---------- loop ----------
const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.1);
  if (tween.t < 1) {
    tween.t = Math.min(1, tween.t + dt / 1.1);
    const k = tween.t < 0.5 ? 4 * tween.t ** 3 : 1 - (-2 * tween.t + 2) ** 3 / 2;
    camera.position.lerpVectors(tween.fromP, tween.toP, k); controls.target.lerpVectors(tween.fromT, tween.toT, k);
  }
  controls.update();
  if (ready) { updatePins(); X.update(dt, sim); }
  renderer.render(scene, camera);
}
loop();
window.__THREE = THREE; window.__twin = { setView: (v) => setView(v), select: (i) => select(equip[i], true), equip, partReady, camera, controls, renderer, scene, sun, flyTo: (p, t) => flyTo(new THREE.Vector3(...p), new THREE.Vector3(...t), true) };
