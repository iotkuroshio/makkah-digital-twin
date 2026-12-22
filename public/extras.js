// Animated / added details for the Makkah twin: fans, escalators, doors, electrical room meters,
// freezer products, cold-room racks and cold air. All positions are in three.js metres (y up).
import * as THREE from 'three';

const fans = [];      // {obj, speed}
const steps = [];     // {mesh, base, dir}
const doors = {};     // key -> {meshes:[{mesh, base}], hinge, max, angle, target}
const airs = [];      // {points, data, room}
const lcds = [];      // {ctx, tex, draw}
let specials = {};
let simRef = null;
let tAcc = 0;

const M = (c, r = 0.5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------- fans ----------
function fanGeometry(radius, blades = 4) {
  const g = new THREE.Group();
  const mat = M(0x2b2f33, 0.45, 0.6);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, 0.06, 16), mat);
  g.add(hub);
  for (let i = 0; i < blades; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.85, 0.012, radius * 0.28), mat);
    b.position.x = radius * 0.5; b.rotation.x = 0.35;
    const arm = new THREE.Group(); arm.rotation.y = (i / blades) * Math.PI * 2; arm.add(b); g.add(arm);
  }
  return g;
}
export function addFans(buckets, equip) {
  const byId = Object.fromEntries(equip.map((e) => [e.id, e]));
  // replace the solid fan covers with open wire grilles so the blades can be seen spinning
  for (const e of equip) for (const m of e.meshes) if (/_FanGrille_\d|^RTU_\d_Fan$/.test(m.userData.node || '')) m.visible = false;
  for (let i = 0; i < 5; i++) addGrille(buckets.ext, [19.61, 6.69, -4.06 - i * 1.72], 0.5);
  for (let i = 0; i < 3; i++) addGrille(buckets.ext, [19.61, 6.29, -13.47 - i * 1.73], 0.5);
  [[-12.4, -12.0], [-8.4, -12.0], [-4.4, -12.0], [-0.4, -12.0], [3.6, -12.0], [7.6, -14.5], [11.6, -14.5], [-12.4, -16.0], [-8.4, -16.0], [-4.4, -16.5]]
    .forEach(([x, z]) => addGrille(buckets.roof, [x, 8.67, z], 0.45));
  // chiller (5) and condenser (3) fans on the right-side platform (vertical axis)
  for (let i = 0; i < 5; i++) addFan(buckets.ext, [19.61, 6.62, -4.06 - i * 1.72], 0.46, 'y', 7 + Math.random());
  for (let i = 0; i < 3; i++) addFan(buckets.ext, [19.61, 6.22, -13.47 - i * 1.73], 0.46, 'y', 6 + Math.random());
  // rooftop units: fan on top
  const rtu = [[-12.4, -12.0], [-8.4, -12.0], [-4.4, -12.0], [-0.4, -12.0], [3.6, -12.0], [7.6, -14.5], [11.6, -14.5], [-12.4, -16.0], [-8.4, -16.0], [-4.4, -16.5]];
  rtu.forEach(([x, z]) => addFan(buckets.roof, [x, 8.6, z], 0.4, 'y', 6 + Math.random() * 2));
  // split AC outdoor units: fan on the front face (horizontal axis)
  for (let i = 0; i < 4; i++) {
    const e = byId['SplitAC_' + i]; if (!e) continue;
    addFan(buckets.ext, [e.center.x, e.center.y, e.box.min.z - 0.015], 0.24, 'z', 11 + Math.random() * 2);
  }
}
const grilleMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.5, metalness: 0.7 });
function addGrille(parent, pos, r) {
  const g = new THREE.Group(); g.position.set(...pos);
  for (const rr of [r, r * 0.66, r * 0.33]) { const t = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.008, 6, 40), grilleMat); t.rotation.x = Math.PI / 2; g.add(t); }
  for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(r * 2, 0.012, 0.012), grilleMat); b.rotation.y = (k / 4) * Math.PI; g.add(b); }
  parent.add(g);
}
function addFan(parent, pos, r, axis, speed) {
  const f = fanGeometry(r);
  const holder = new THREE.Group(); holder.position.set(...pos);
  if (axis === 'z') holder.rotation.x = Math.PI / 2;
  holder.add(f); parent.add(holder);
  fans.push({ obj: f, speed });
}

// ---------- split ACs: move them out of the back annex onto its roof (they were hidden inside it) ----------
export function relocateSplitACs(equip) {
  const off = new THREE.Matrix4().makeTranslation(0, 4.32, -1.2);
  for (const e of equip) {
    if (!/^SplitAC_\d$/.test(e.id) || e._moved) continue;
    for (const m of e.meshes) { m.matrix.premultiply(off); m.matrixWorldNeedsUpdate = true; }
    e.box.applyMatrix4(off); e.center = e.box.getCenter(new THREE.Vector3());
    e.top = new THREE.Vector3(e.center.x, e.box.max.y + 0.35, e.center.z);
    e._moved = true;
  }
}

// ---------- escalators ----------
export function setupEscalators(equip) {
  const pitch = new THREE.Vector3(0, 0.195, -0.338);
  for (const e of equip) {
    if (!/^Escalator_(Up|Down)$/.test(e.id)) continue;
    const dir = e.id === 'Escalator_Up' ? 1 : -1;
    for (const m of e.meshes) if (/^step\d+/.test(m.userData.node || '') && !m.userData._step) {
      m.userData._step = true; steps.push({ mesh: m, base: m.matrix.clone(), dir, pitch });
    }
  }
}

// ---------- doors ----------
export function setupDoors(equip) {
  const find = (id) => equip.find((e) => e.id === id);
  const mk = (key, id, nodeRe, hinge, max) => {
    const e = find(id); if (!e || doors[key]) return;
    const ms = e.meshes.filter((m) => nodeRe.test(m.userData.node || '')).map((m) => ({ mesh: m, base: m.matrix.clone() }));
    if (ms.length) doors[key] = { meshes: ms, hinge: new THREE.Vector3(...hinge), max, angle: 0, target: 0 };
  };
  mk('chiller', 'CR_Chiller', /^CR_Chiller_(Door|Handle|Display)/, [12.4, 0, -13.26], -THREE.MathUtils.degToRad(105));
  mk('freezer', 'CR_Freezer', /^CR_Freezer_(Door|Handle|Display)/, [15.4, 0, -13.26], -THREE.MathUtils.degToRad(105));
  if (!doors.mdb && specials.MDB_Door) doors.mdb = { meshes: specials.MDB_Door.children.map((m) => ({ mesh: m, base: m.matrix.clone() })), hinge: new THREE.Vector3(-15.1, 0, -16.8), max: THREE.MathUtils.degToRad(105), angle: 0, target: 0 };
}
export function onSelect(e, equip) {
  const id = e ? e.id : '';
  if (equip) for (const q of equip) if (q.sim) q.sim.opened = (q === e) && /^CR_/.test(q.id);
  const want = { chiller: id === 'CR_Chiller', freezer: id === 'CR_Freezer', mdb: id === 'MDB' };
  for (const [k, d] of Object.entries(doors)) d.target = want[k] ? 1 : 0;
  if (specials.CR_Roof) specials.CR_Roof.visible = !(want.chiller || want.freezer);
  for (const a of airs) a.points.visible = true;
}

// ---------- electrical room: smart meters + panel faces ----------
function lcdTexture(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'); const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const L = { ctx, tex, draw, w, h }; lcds.push(L); draw(ctx, w, h); tex.needsUpdate = true; return tex;
}
const FEEDERS = () => {
  const s = simRef; if (!s || !s.parts) return null;
  const tot = s.total, light = 38, small = 22;
  return { total: tot * 1.0, chiller: s.parts.chiller || 0, refr: s.parts.refr, hvac: s.parts.hvacRtu || 0, lightPower: light + small };
};
export function addElectricalRoom(buckets, equip) {
  const mdb = equip.find((e) => e.id === 'MDB');
  const grp = new THREE.Group(); buckets.gf.add(grp);
  const names = [['M1', 'INCOMER', 'total'], ['M2', 'CHILLER PLANT', 'chiller'], ['M3', 'REFRIGERATION', 'refr'], ['M4', 'ROOFTOP HVAC', 'hvac'], ['M5', 'LIGHTING + POWER', 'lightPower']];
  names.forEach(([tag, label, key], i) => {
    const x = -16.35 + i * 0.42, y = 1.55, z = -19.2;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.36, 0.09), M(0xd9dde2, 0.5));
    body.position.set(x, y, z + 0.045); grp.add(body);
    const tex = lcdTexture(256, 160, (ctx, w, h) => {
      const f = FEEDERS(); const kw = f ? f[key] : 0;
      const v = 238 + Math.random() * 4, amps = kw * 1000 / (Math.sqrt(3) * 415 * 0.95);
      ctx.fillStyle = '#0d2a1a'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#5dff9b'; ctx.font = 'bold 22px monospace'; ctx.fillText(`${tag} ${label}`.slice(0, 18), 10, 28);
      ctx.font = 'bold 30px monospace';
      ctx.fillText(`${v.toFixed(1)} V`, 10, 70); ctx.fillText(`${amps.toFixed(0)} A`, 10, 108); ctx.fillText(`${kw.toFixed(1)} kW`, 10, 146);
    });
    const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.125), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    lcd.position.set(x, y + 0.06, z + 0.092); grp.add(lcd);
    const brand = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.04), new THREE.MeshBasicMaterial({ map: labelTex('Kuroshio EnergyIQ', '#0a4fa3', '#ffffff'), toneMapped: false }));
    brand.position.set(x, y - 0.1, z + 0.092); grp.add(brand);
    // cable duct down to floor
    const duct = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.37, 0.04), M(0x9aa0a6, 0.6));
    duct.position.set(x, 0.685, z + 0.02); grp.add(duct);
    if (mdb) { for (const m of [body, lcd]) { m.userData.eq = mdb; mdb.meshes.push(m); } }
  });
  // panel fronts drawn as switchboards
  panelFace(buckets.gf, equip.find((e) => e.id === 'MDB'), [-16.735, 1.05, -18.2], Math.PI / 2, 1.75, 2.0, 'MDB · 1000 A', [
    ['ACB INCOMER 1000A', 1], ['CHILLER PLANT 250A', 0], ['REFRIGERATION 250A', 0], ['ROOFTOP HVAC 200A', 0], ['SMDB-GF 160A', 0], ['SMDB-FF 125A', 0], ['ESCALATORS 63A', 0], ['SPARE 100A', 0]]);
  panelFace(buckets.gf, equip.find((e) => e.id === 'SMDB_GF'), [-13.996, 1.5, -17.8], Math.PI / 2, 0.78, 0.98, 'SMDB-GF · 160 A', [
    ['MAIN 160A', 1], ['LIGHTING GF 63A', 0], ['SOCKETS GF 40A', 0], ['DISPLAY CHILLERS 63A', 0], ['ISLAND FREEZERS 32A', 0], ['BAKERY 63A', 0], ['CHECKOUTS 32A', 0]]);
}
export function addFFPanel(buckets, equip) {
  panelFace(buckets.ff, equip.find((e) => e.id === 'SMDB_FF'), [-16.1, 5.2, -18.994], 0, 0.98, 1.78, 'SMDB-FF · 125 A', [
    ['MAIN 125A', 1], ['LIGHTING FF 63A', 0], ['SOCKETS FF 40A', 0], ['ESCALATOR ES-01 32A', 0], ['ESCALATOR ES-02 32A', 0], ['APPLIANCE DEMO 40A', 0], ['TV WALL 20A', 0]]);
}
function labelTex(text, bg, fg) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 52; const c = cv.getContext('2d');
  c.fillStyle = bg; c.fillRect(0, 0, 256, 52); c.fillStyle = fg; c.font = 'bold 26px sans-serif'; c.textAlign = 'center'; c.fillText(text, 128, 35);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function panelFace(parent, e, pos, rotY, w, h, title, rows) {
  if (!e) return;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w); const c = cv.getContext('2d');
  const H = cv.height; c.fillStyle = '#c9ced4'; c.fillRect(0, 0, 512, H);
  c.strokeStyle = '#8d949c'; c.lineWidth = 6; c.strokeRect(8, 8, 496, H - 16);
  c.fillStyle = '#0a4fa3'; c.fillRect(20, 20, 472, 54); c.fillStyle = '#fff'; c.font = 'bold 30px sans-serif'; c.fillText(title, 34, 58);
  const rowH = (H - 110) / rows.length;
  rows.forEach(([label, big], i) => {
    const y = 90 + i * rowH;
    c.fillStyle = big ? '#33393f' : '#40464d'; c.fillRect(30, y + 6, big ? 150 : 90, rowH - 16);
    c.fillStyle = big ? '#e1b12c' : '#d9534f'; c.fillRect(big ? 90 : 62, y + rowH * 0.35, 26, rowH * 0.3);
    c.fillStyle = '#1b1f24'; c.font = `bold ${Math.min(26, rowH * 0.32)}px sans-serif`; c.fillText(label, big ? 200 : 140, y + rowH * 0.58);
    c.fillStyle = '#2fbf71'; c.beginPath(); c.arc(470, y + rowH * 0.5, 9, 0, 7); c.fill();
  });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0.2 }));
  m.position.set(...pos); m.rotation.y = rotY; parent.add(m);
  m.userData.eq = e; e.meshes.push(m);
}

// ---------- island freezer products ----------
const PALETTE = [0x1f6fd1, 0xd8342b, 0xf2c230, 0x2c9b4a, 0xffffff, 0x7a3fbf, 0xff7f2a, 0x14a3c7];
export function fillFreezers(buckets, equip) {
  const boxes = [], tubs = [];
  // the freezer body is exported as a solid block: replace it with a hollow tub (4 walls + floor) so the stock shows
  for (const e of equip) if (/^Freezer_/.test(e.id)) for (const m of e.meshes) if (/^body/.test(m.userData.node || '') && m.visible) {
    m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox.clone().applyMatrix4(m.matrix);
    const mat = Array.isArray(m.material) ? m.material[0] : m.material; m.visible = false;
    const t = 0.06, h = bb.max.y - bb.min.y, cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2, lx = bb.max.x - bb.min.x, lz = bb.max.z - bb.min.z;
    const add = (w, hh, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), mat); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; b.userData.eq = e; e.meshes.push(b); e.group.add(b); };
    add(lx, h, t, cx, bb.min.y + h / 2, bb.min.z + t / 2); add(lx, h, t, cx, bb.min.y + h / 2, bb.max.z - t / 2);
    add(t, h, lz, bb.min.x + t / 2, bb.min.y + h / 2, cz); add(t, h, lz, bb.max.x - t / 2, bb.min.y + h / 2, cz);
    add(lx, 0.05, lz, cx, bb.min.y + 0.45, cz);
  }
  // clearer glass lids so the stock inside is visible
  for (const e of equip) if (/^Freezer_/.test(e.id)) for (const m of e.meshes) for (const mat of (Array.isArray(m.material) ? m.material : [m.material])) {
    if (mat.transparent || mat.opacity < 1 || /glass|glas|lid|vidro/i.test(mat.name || '')) { mat.transparent = true; mat.opacity = 0.1; mat.roughness = 0.02; mat.depthWrite = false; if (mat.color) mat.color.set(0xeaf6ff); }
  }
  for (const e of equip) {
    if (!/^Freezer_/.test(e.id)) continue;
    const b = e.box; const lx = b.max.x - b.min.x, lz = b.max.z - b.min.z;
    const alongX = lx > lz; const L = Math.max(lx, lz) - 0.22, D = Math.min(lx, lz) - 0.22;
    const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    const n = Math.floor(L / 0.2), m = Math.floor(D / 0.18);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const u = -L / 2 + 0.1 + i * (L / n), v = -D / 2 + 0.09 + j * (D / m);
      const x = cx + (alongX ? u : v), z = cz + (alongX ? v : u);
      const layer = 1 + (Math.random() < 0.6 ? 1 : 0);
      for (let k = 0; k < layer; k++) {
        if (Math.random() < 0.25) tubs.push({ x, y: 0.62 + k * 0.09, z, c: PALETTE[(i * 3 + j + k) % PALETTE.length] });
        else boxes.push({ x, y: 0.62 + k * 0.075, z, c: PALETTE[(i + j * 5 + k) % PALETTE.length], r: alongX ? 0 : Math.PI / 2 });
      }
    }
  }
  const mk = (geo, list, rot) => {
    const im = new THREE.InstancedMesh(geo, M(0xffffff, 0.45), list.length);
    const o = new THREE.Object3D(); const col = new THREE.Color();
    list.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, (p.r || 0) + rnd(-0.12, 0.12), rot ? rnd(-0.05, 0.05) : 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col.setHex(p.c)); });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.castShadow = true; im.receiveShadow = true;
    buckets.gf.add(im);
  };
  if (boxes.length) mk(new THREE.BoxGeometry(0.19, 0.075, 0.16), boxes, true);
  if (tubs.length) mk(new THREE.CylinderGeometry(0.07, 0.065, 0.085, 14), tubs, false);
}

// ---------- cold rooms: racks, cartons, evaporator, cold air ----------
export function fillColdRooms(buckets) {
  const rooms = [
    { key: 'chiller', x0: 11.45, x1: 14.25, colors: [0x2f6fd0, 0xffffff, 0x3aa655, 0xd94a3a, 0xb98b55], crate: true },
    { key: 'freezer', x0: 14.45, x1: 17.25, colors: [0xe8eef5, 0xb98b55, 0xa9c7e8, 0xd9e4ee], crate: false },
  ];
  const steel = M(0xb7bdc4, 0.35, 0.8);
  for (const r of rooms) {
    const g = new THREE.Group(); buckets.gf.add(g);
    // back-wall rack (along x) and side rack (along z)
    rack(g, steel, (r.x0 + r.x1) / 2, -18.9, r.x1 - r.x0 - 0.2, 0.55, 'x', r);
    rack(g, steel, r.x0 + 0.35, -16.2, 3.2, 0.55, 'z', r);
    // evaporator unit near the ceiling on the back wall
    const evap = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.38, 0.45), M(0xeef1f4, 0.4, 0.3));
    evap.position.set((r.x0 + r.x1) / 2, 2.72, -18.55); g.add(evap);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 20), M(0x3a3f45, 0.5));
      ring.rotation.x = Math.PI / 2; ring.position.set(evap.position.x - 0.45 + i * 0.45, 2.72, -18.32); g.add(ring);
      addFan(g, [ring.position.x, 2.72, -18.3], 0.13, 'z', 14);
    }
    if (r.key === 'freezer') { // frost on the floor
      const frost = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0, 5.8), new THREE.MeshStandardMaterial({ color: 0xe9f2fb, roughness: 0.25, transparent: true, opacity: 0.55 }));
      frost.rotation.x = -Math.PI / 2; frost.position.set((r.x0 + r.x1) / 2, 0.01, -16.3); g.add(frost);
    }
    coldAir(g, r, evap.position);
  }
}
function rack(g, steel, cx, cz, len, depth, axis, r) {
  const levels = [0.12, 0.72, 1.32, 1.92];
  const ax = axis === 'x';
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    const up = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.3, 0.04), steel);
    up.position.set(cx + (ax ? s * len / 2 : t * depth / 2), 1.15, cz + (ax ? t * depth / 2 : s * len / 2)); g.add(up);
  }
  const prods = [];
  for (const y of levels) {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(ax ? len : depth, 0.03, ax ? depth : len), steel);
    sh.position.set(cx, y, cz); g.add(sh);
    const n = Math.floor(len / 0.42);
    for (let i = 0; i < n; i++) {
      if (Math.random() < 0.12) continue;
      const u = -len / 2 + 0.22 + i * (len / n);
      const stack = r.crate ? 1 + (Math.random() < 0.5 ? 1 : 0) : 1 + (Math.random() < 0.4 ? 1 : 0);
      for (let k = 0; k < stack; k++) prods.push({ x: cx + (ax ? u : 0), y: y + 0.015 + 0.13 + k * 0.26, z: cz + (ax ? 0 : u), c: r.colors[(i + k + Math.round(y * 3)) % r.colors.length], ax });
    }
  }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.25, 0.42), M(0xffffff, 0.7), prods.length);
  const o = new THREE.Object3D(), col = new THREE.Color();
  prods.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, (p.ax ? 0 : Math.PI / 2) + rnd(-0.06, 0.06), 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col.setHex(p.c)); });
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.castShadow = true; im.receiveShadow = true; g.add(im);
}
let puffTex = null;
function coldAir(g, r, from) {
  if (!puffTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
    const gr = c.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64); puffTex = new THREE.CanvasTexture(cv);
  }
  const N = 160, pos = new Float32Array(N * 3), data = [];
  for (let i = 0; i < N; i++) { data.push({ life: Math.random(), vx: rnd(-0.12, 0.12), vz: rnd(0.25, 0.55), vy: rnd(-0.35, -0.15) }); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: puffTex, color: 0xdff1ff, size: 0.55, transparent: true, opacity: r.key === 'freezer' ? 0.42 : 0.3, depthWrite: false, sizeAttenuation: true });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; g.add(pts);
  airs.push({ points: pts, data, from: from.clone(), room: r });
}

// ---------- per-frame update ----------
export function update(dt, sim) {
  simRef = sim; tAcc += dt;
  for (const f of fans) f.obj.rotation.y += f.speed * dt;
  // escalators: 0.5 m/s -> 1.28 steps per second
  const fr = (tAcc * 1.28) % 1;
  const off = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const s of steps) {
    v.copy(s.pitch).multiplyScalar(s.dir > 0 ? fr : -fr);
    off.makeTranslation(v.x, v.y, v.z); s.mesh.matrix.multiplyMatrices(off, s.base); s.mesh.matrixWorldNeedsUpdate = true;
  }
  // doors
  const T = new THREE.Matrix4(), R = new THREE.Matrix4(), Ti = new THREE.Matrix4();
  for (const d of Object.values(doors)) {
    const goal = d.target * d.max; if (Math.abs(goal - d.angle) < 1e-4) continue;
    d.angle += (goal - d.angle) * Math.min(1, dt * 3.2);
    T.makeTranslation(d.hinge.x, 0, d.hinge.z); Ti.makeTranslation(-d.hinge.x, 0, -d.hinge.z); R.makeRotationY(d.angle);
    const W = new THREE.Matrix4().multiplyMatrices(T, R).multiply(Ti);
    for (const m of d.meshes) { m.mesh.matrix.multiplyMatrices(W, m.base); m.mesh.matrixWorldNeedsUpdate = true; }
  }
  // cold air: drifts down and out of the evaporator; spills out of the door when it is open
  for (const a of airs) {
    const open = doors[a.room.key] ? doors[a.room.key].angle / doors[a.room.key].max : 0;
    const p = a.points.geometry.attributes.position.array;
    a.data.forEach((d, i) => {
      d.life += dt * 0.28; if (d.life > 1) { d.life = 0; d.vx = rnd(-0.15, 0.15); d.vz = rnd(0.25, 0.55 + open * 0.6); }
      const t = d.life * 3.2;
      p[i * 3] = a.from.x + d.vx * t * 1.4 + (i % 7 - 3) * 0.18;
      p[i * 3 + 1] = Math.max(0.15, a.from.y - 0.15 + d.vy * t);
      p[i * 3 + 2] = Math.min(-13.45 + open * 2.5, a.from.z + 0.2 + d.vz * t);
    });
    a.points.geometry.attributes.position.needsUpdate = true;
  }
}
export function refreshLcds() { for (const L of lcds) { L.draw(L.ctx, L.w, L.h); L.tex.needsUpdate = true; } }
export function setSpecials(s) { specials = s; }
