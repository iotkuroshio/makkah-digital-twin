// Which 3D objects are monitored, and the demo "live" data each one shows.
const r = (re) => (name) => { const m = name.match(re); return m ? m[1] : null; };

export const EQUIPMENT = [
  { key: 'chiller', group: 'HVAC & plant', type: 'Air-cooled chiller', match: r(/^(Chiller)_/), label: () => 'Chiller CH-01', location: () => 'Right side plant platform', kind: 'chiller' },
  { key: 'rtu', group: 'HVAC & plant', type: 'Rooftop AC unit', match: r(/^(RTU_\d)(?:_|$)/), label: (id) => 'Rooftop unit RTU-' + String(+id.slice(4) + 1).padStart(2, '0'), location: () => 'Roof', kind: 'rtu' },
  { key: 'split', group: 'HVAC & plant', type: 'Split AC (outdoor unit)', match: r(/^(SplitAC_\d)$/), label: (id) => 'Split AC SA-' + String(+id.slice(8) + 1).padStart(2, '0'), location: () => 'Building wall', kind: 'split' },
  { key: 'tank', group: 'HVAC & plant', type: 'Water storage tank', match: r(/^(WaterTank_\d)$/), label: (id) => 'Water tank WT-' + String(+id.slice(10) + 1).padStart(2, '0'), location: () => 'Roof', kind: 'tank' },
  { key: 'condenser', group: 'Refrigeration', type: 'Refrigeration condenser', match: r(/^(Condenser)_/), label: () => 'Condenser RC-01', location: () => 'Right side plant platform', kind: 'condenser' },
  { key: 'crc', group: 'Refrigeration', type: 'Walk-in chiller room', match: r(/^(CR_Chiller)_/), label: () => 'Chiller room CR-01', location: () => 'Ground floor · back right', kind: 'coldroom' },
  { key: 'crf', group: 'Refrigeration', type: 'Walk-in freezer room', match: r(/^(CR_Freezer)_/), label: () => 'Freezer room CR-02', location: () => 'Ground floor · back right', kind: 'freezerroom' },
  { key: 'fridge', group: 'Refrigeration', type: 'Display chiller', match: r(/^(Fridge_\d)$/), label: (id) => 'Display chiller DC-' + String(+id.slice(7) + 1).padStart(2, '0'), location: () => 'Ground floor · dairy & drinks', kind: 'fridge' },
  { key: 'freezer', group: 'Refrigeration', type: 'Island freezer', match: r(/^(Freezer_(?:0|1|Atrium|Atrium2))$/), label: (id) => ({ Freezer_0: 'Island freezer IF-01', Freezer_1: 'Island freezer IF-02', Freezer_Atrium: 'Island freezer IF-03', Freezer_Atrium2: 'Island freezer IF-04' })[id], location: () => 'Ground floor', kind: 'freezer' },
  { key: 'util', group: 'Electrical', type: 'Utility meter cabinet', match: r(/^(Utility_Meter_Cabinet)/), label: () => 'Utility meter (incomer)', location: () => 'Outside · back wall', kind: 'utility' },
  { key: 'mdb', group: 'Electrical', type: 'Main distribution board', match: r(/^(MDB_Panel|Kuroshio_Meter_MDB)/), label: () => 'Main distribution board MDB', location: () => 'Ground floor · MDB room', kind: 'mdb', norm: () => 'MDB' },
  { key: 'smdbg', group: 'Electrical', type: 'Sub-main distribution board', match: r(/^(SMDB_GF|Kuroshio_Meter_SMDB_GF)/), label: () => 'SMDB · Ground floor', location: () => 'Ground floor', kind: 'smdb', norm: () => 'SMDB_GF' },
  { key: 'smdbf', group: 'Electrical', type: 'Sub-main distribution board', match: r(/^(SMDB_FF|Kuroshio_Meter_SMDB_FF)/), label: () => 'SMDB · First floor', location: () => 'First floor', kind: 'smdb', norm: () => 'SMDB_FF' },
  { key: 'escu', group: 'Vertical transport', type: 'Escalator', match: r(/^(Escalator_Up)/), label: () => 'Escalator ES-01 (up)', location: () => 'Atrium', kind: 'escalator' },
  { key: 'escd', group: 'Vertical transport', type: 'Escalator', match: r(/^(Escalator_Down)/), label: () => 'Escalator ES-02 (down)', location: () => 'Atrium', kind: 'escalator' },
];
// MDB / SMDB patterns return different strings for panel and meter; normalise to one id
for (const d of EQUIPMENT) if (d.norm) { const f = d.match; d.match = (n) => (f(n) ? d.norm() : null); }

// ---------- demo data ----------
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const f1 = (v) => v.toFixed(1), f0 = (v) => Math.round(v).toLocaleString(), f2 = (v) => v.toFixed(2);

class Walker { // smooth random value
  constructor(v, lo, hi, step) { this.v = v; this.lo = lo; this.hi = hi; this.step = step; this.d = 0; }
  next() { this.d = this.d * 0.7 + rnd(-1, 1) * this.step; this.v = clamp(this.v + this.d, this.lo, this.hi); if (this.v === this.lo || this.v === this.hi) this.d *= -0.5; return this.v; }
}

export class Sim {
  constructor(list) {
    this.list = list; this.t0 = Date.now();
    const now = new Date(); const hrs = now.getUTCHours() + 4 + now.getUTCMinutes() / 60; // Oman time
    this.kwh = 2350 * (((hrs % 24) / 24)) + rnd(0, 40);
    for (const e of list) {
      e.label = e.def.label(e.id);
      const k = e.def.kind, s = (e.sim = { hist: [] });
      if (k === 'chiller') Object.assign(s, { kw: new Walker(96, 78, 122, 2.2), sup: new Walker(6.8, 6.2, 7.6, 0.08), ret: new Walker(11.9, 11, 12.8, 0.09), load: new Walker(72, 55, 92, 1.5) });
      if (k === 'condenser') Object.assign(s, { kw: new Walker(31, 24, 39, 0.8), dp: new Walker(17.5, 15.5, 19.5, 0.15), sp: new Walker(2.9, 2.5, 3.3, 0.04), fan: new Walker(68, 45, 95, 2) });
      if (k === 'rtu') { const i = +e.id.slice(4); Object.assign(s, { kw: new Walker(rnd(8, 12), 6.5, 14, 0.35), sat: new Walker(rnd(13, 15), 12, 17, 0.15), rat: new Walker(rnd(24, 25.5), 23, 27, 0.1), dp: new Walker(i === 6 ? 238 : rnd(95, 140), 80, 260, i === 6 ? 2 : 3), warnFilter: i === 6 }); }
      if (k === 'split') Object.assign(s, { kw: new Walker(rnd(1.3, 1.8), 0.9, 2.2, 0.05), room: new Walker(rnd(23, 24.5), 22, 26, 0.1), set: 23 });
      if (k === 'tank') Object.assign(s, { lvl: rnd(55, 90), temp: new Walker(rnd(29, 33), 27, 36, 0.1), pump: false });
      if (k === 'coldroom') Object.assign(s, { t: new Walker(2.8, 1.5, 4.2, 0.08), rh: new Walker(86, 80, 92, 0.4), kw: new Walker(5.6, 4, 7.5, 0.2), door: 0 });
      if (k === 'freezerroom') Object.assign(s, { t: new Walker(-19.2, -21, -17.5, 0.12), rh: new Walker(78, 72, 85, 0.4), kw: new Walker(8.1, 6.5, 10, 0.25), door: 0 });
      if (k === 'fridge') Object.assign(s, { t: new Walker(rnd(3, 4.2), 2, 5.5, 0.08), kw: new Walker(rnd(1.4, 1.9), 1, 2.4, 0.05) });
      if (k === 'freezer') Object.assign(s, { t: new Walker(rnd(-19.5, -18.2), -22, -15, 0.12), kw: new Walker(rnd(1.1, 1.5), 0.8, 2, 0.04), lid: e.id === 'Freezer_Atrium2' });
      if (k === 'utility' || k === 'mdb') Object.assign(s, { kw: 0, pf: new Walker(0.952, 0.93, 0.975, 0.003), v: [new Walker(239.5, 236, 243, 0.3), new Walker(240.2, 236, 243, 0.3), new Walker(238.8, 236, 243, 0.3)], hz: new Walker(50, 49.94, 50.06, 0.008), md: 0 });
      if (k === 'smdb') Object.assign(s, { kw: 0, pf: new Walker(0.94, 0.91, 0.97, 0.004), share: e.id === 'SMDB_GF' ? 0.64 : 0.36, imb: new Walker(e.id === 'SMDB_FF' ? 6 : 3, 1, 9, 0.3) });
      if (k === 'escalator') Object.assign(s, { amp: new Walker(rnd(11, 13), 9, 16, 0.3), mt: new Walker(rnd(46, 50), 42, 58, 0.15), vib: new Walker(e.id === 'Escalator_Down' ? 3.4 : 1.6, 1, 4.5, 0.06), hrs: Math.round(rnd(9200, 9800)), pax: Math.round(rnd(2, 9)) });
    }
    for (let i = 0; i < 60; i++) this.tick(true);
  }
  tick(warm) {
    let hvac = 0, refr = 0, other = 0, chil = 0, rtuS = 0, esc = 0;
    for (const e of this.list) {
      const s = e.sim, k = e.def.kind; let main = 0;
      if (k === 'chiller') { s.kw.next(); s.sup.next(); s.ret.next(); s.load.next(); main = s.kw.v; hvac += main; chil += main; }
      if (k === 'condenser') { s.kw.next(); s.dp.next(); s.sp.next(); s.fan.next(); main = s.kw.v; refr += main; }
      if (k === 'rtu') { s.kw.next(); s.sat.next(); s.rat.next(); s.dp.next(); if (s.warnFilter) s.dp.v = Math.max(s.dp.v, 228); main = s.kw.v; hvac += main; rtuS += main; }
      if (k === 'split') { s.kw.next(); s.room.next(); main = s.kw.v; hvac += main; }
      if (k === 'tank') { if (s.pump) { s.lvl += 0.9; if (s.lvl > 92) s.pump = false; } else { s.lvl -= rnd(0.05, 0.25); if (s.lvl < 35) s.pump = true; } s.temp.next(); main = s.lvl; other += s.pump ? 2.2 : 0; }
      if (k === 'coldroom' || k === 'freezerroom') { if (s.door > 0) s.door--; else if (Math.random() < 0.03) s.door = Math.round(rnd(2, 6)); s.t.next(); if (s.door) s.t.v += 0.15; s.rh.next(); s.kw.next(); main = s.t.v; refr += s.kw.v; }
      if (k === 'fridge') { s.t.next(); s.kw.next(); main = s.t.v; refr += s.kw.v; }
      if (k === 'freezer') { s.t.next(); if (s.lid) s.t.v = Math.max(s.t.v, -16.4 + rnd(-0.3, 0.3)); s.kw.next(); main = s.t.v; refr += s.kw.v; }
      if (k === 'escalator') { s.amp.next(); s.mt.next(); s.vib.next(); s.pax = Math.max(0, Math.round(s.pax + rnd(-2, 2))); main = s.vib.v; other += s.amp.v * 0.4; esc += s.amp.v * 0.4; }
      if (!['utility', 'mdb', 'smdb'].includes(k)) { s.hist.push(main); if (s.hist.length > 60) s.hist.shift(); }
    }
    const lighting = 38 + rnd(-0.5, 0.5), sockets = 22 + rnd(-2, 2);
    this.total = hvac + refr + other + lighting + sockets;
    this.parts = { hvac, refr, other: other + lighting + sockets, chiller: chil, hvacRtu: rtuS, esc, lighting, sockets };
    if (!warm) this.kwh += this.total * (2 / 3600);
    for (const e of this.list) {
      const s = e.sim, k = e.def.kind;
      if (k === 'utility' || k === 'mdb') { s.kw = this.total * (k === 'utility' ? 1.015 : 1); s.pf.next(); s.v.forEach((w) => w.next()); s.hz.next(); s.md = Math.max(s.md || 0, s.kw); s.hist.push(s.kw); if (s.hist.length > 60) s.hist.shift(); }
      if (k === 'smdb') { s.kw = this.total * s.share * rnd(0.98, 1.02); s.pf.next(); s.imb.next(); s.hist.push(s.kw); if (s.hist.length > 60) s.hist.shift(); }
    }
  }
  site() {
    const cold = this.list.filter((e) => ['coldroom', 'freezerroom', 'fridge', 'freezer'].includes(e.def.kind));
    const ok = cold.filter((e) => this.state(e).status === 'ok').length;
    return { kw: this.total, kwh: this.kwh, coldOk: ok, coldTotal: cold.length };
  }
  state(e) {
    const s = e.sim, k = e.def.kind;
    const out = { status: 'ok', statusText: 'Running', metrics: [], insight: '', trend: s.hist, trendLabel: '', short: '' };
    const M = (label, value, unit) => out.metrics.push({ label, value, unit });
    if (k === 'chiller') {
      M('Power', f1(s.kw.v), 'kW'); M('Load', f0(s.load.v), '%'); M('Supply water', f1(s.sup.v), '°C'); M('Return water', f1(s.ret.v), '°C');
      const cop = clamp((s.load.v / 100) * 420 / s.kw.v, 2.8, 5.2); M('COP', f2(cop)); M('Delta T', f1(s.ret.v - s.sup.v), '°C');
      out.trendLabel = 'Power (kW)'; out.short = f0(s.kw.v) + ' kW';
      out.insight = `Efficiency is normal (COP ${f2(cop)}). Raising the supply set point by 1 °C during low-load hours could save about 4–6% chiller energy.`;
    }
    if (k === 'condenser') {
      M('Power', f1(s.kw.v), 'kW'); M('Fan speed', f0(s.fan.v), '%'); M('Discharge', f1(s.dp.v), 'bar'); M('Suction', f2(s.sp.v), 'bar');
      out.trendLabel = 'Power (kW)'; out.short = f0(s.kw.v) + ' kW';
      out.insight = 'Pressures are inside the normal band. Coil cleaning is due in 18 days, based on the slow rise in discharge pressure.';
    }
    if (k === 'rtu') {
      M('Power', f1(s.kw.v), 'kW'); M('Supply air', f1(s.sat.v), '°C'); M('Return air', f1(s.rat.v), '°C'); M('Filter ΔP', f0(s.dp.v), 'Pa');
      out.trendLabel = 'Power (kW)'; out.short = f1(s.kw.v) + ' kW';
      if (s.dp.v > 200) { out.status = 'warn'; out.statusText = 'Check filter'; out.insight = `Filter pressure drop is ${f0(s.dp.v)} Pa (limit 200 Pa). A blocked filter wastes energy; replacing it should cut this unit's power by about 8%.`; }
      else out.insight = 'Running normally. Filter condition is good.';
    }
    if (k === 'split') {
      M('Power', f2(s.kw.v), 'kW'); M('Room temp', f1(s.room.v), '°C'); M('Set point', s.set, '°C'); M('Mode', 'Cool');
      out.trendLabel = 'Power (kW)'; out.short = f2(s.kw.v) + ' kW'; out.insight = 'Running normally.';
    }
    if (k === 'tank') {
      M('Level', f0(s.lvl), '%'); M('Volume', f1(s.lvl / 100 * 10), 'm³'); M('Water temp', f1(s.temp.v), '°C'); M('Fill pump', s.pump ? 'ON' : 'OFF');
      out.trendLabel = 'Level (%)'; out.short = f0(s.lvl) + '%';
      if (s.lvl < 40) { out.status = 'warn'; out.statusText = 'Low level'; }
      else if (!s.pump) { out.statusText = 'Normal'; }
      else out.statusText = 'Filling';
      out.insight = s.pump ? 'The fill pump is running to top up the tank.' : 'The level is normal. The pump starts automatically at 35%.';
    }
    if (k === 'coldroom' || k === 'freezerroom') {
      const lim = k === 'coldroom' ? 5 : -15;
      M('Temperature', f1(s.t.v), '°C'); M('Humidity', f0(s.rh.v), '%'); M('Compressor', f1(s.kw.v), 'kW'); M('Door', (s.door || s.opened) ? 'OPEN' : 'Closed');
      out.trendLabel = 'Temperature (°C)'; out.short = f1(s.t.v) + ' °C';
      if (s.opened) { out.statusText = 'Door open · inspection'; out.insight = 'Door opened for inspection. Racks, stock and the evaporator are visible. Cold-air loss is tracked while the door stays open.'; }
      else if (s.door) { out.status = 'warn'; out.statusText = 'Door open'; out.insight = 'The door has been open for a while. Cold air is escaping. The alert goes to the store manager after 3 minutes.'; }
      else if (s.t.v > lim) { out.status = 'bad'; out.statusText = 'Too warm'; }
      else out.insight = `Temperature is safe (limit ${lim} °C). The HACCP log is recorded automatically every minute.`;
    }
    if (k === 'fridge' || k === 'freezer') {
      const lim = k === 'fridge' ? 5 : -15;
      M('Temperature', f1(s.t.v), '°C'); M('Power', f2(s.kw.v), 'kW'); M('Limit', lim, '°C'); M('Defrost', 'Next 02:00');
      out.trendLabel = 'Temperature (°C)'; out.short = f1(s.t.v) + ' °C';
      if (s.lid) { out.status = 'warn'; out.statusText = 'Warming'; out.insight = 'The temperature is rising slowly. Most likely a lid was left open or the case is overfilled above the load line. Please check it.'; }
      else if (s.t.v > lim) { out.status = 'bad'; out.statusText = 'Too warm'; }
      else out.insight = `Temperature is safe (limit ${lim} °C).`;
    }
    if (k === 'utility' || k === 'mdb') {
      M('Total power', f0(s.kw), 'kW'); M('Power factor', f2(s.pf.v)); M('Voltage L1', f1(s.v[0].v), 'V'); M('Voltage L2', f1(s.v[1].v), 'V'); M('Voltage L3', f1(s.v[2].v), 'V'); M('Frequency', f2(s.hz.v), 'Hz');
      if (k === 'utility') { M('Energy today', f0(this.kwh * 1.015), 'kWh'); M('Max demand', f0(s.md), 'kW'); }
      else { const P = this.parts; M('Chiller plant', f0(P.chiller), 'kW'); M('Refrigeration', f0(P.refr), 'kW'); M('Rooftop HVAC', f0(P.hvacRtu), 'kW'); M('Lighting + power', f0(P.lighting + P.sockets), 'kW'); M('Escalators', f1(P.esc), 'kW'); M('Smart meters', '5 online'); }
      out.trendLabel = 'Total power (kW)'; out.short = f0(s.kw) + ' kW';
      out.insight = k === 'utility' ? 'Incoming supply is healthy. Today\'s maximum demand is tracked against the contract limit.' : `HVAC is ${f0(this.parts.hvac / this.total * 100)}% of the load right now. Refrigeration is ${f0(this.parts.refr / this.total * 100)}%.`;
    }
    if (k === 'smdb') {
      const I = s.kw * 1000 / (Math.sqrt(3) * 415 * s.pf.v);
      M('Power', f0(s.kw), 'kW'); M('Current (avg)', f0(I), 'A'); M('Power factor', f2(s.pf.v)); M('Phase imbalance', f1(s.imb.v), '%');
      const P = this.parts, gf = e.id === 'SMDB_GF';
      if (gf) { M('Lighting GF', f1(P.lighting * 0.6), 'kW'); M('Sockets GF', f1(P.sockets * 0.6), 'kW'); M('Display chillers', f1(P.refr * 0.18), 'kW'); M('Bakery ovens', f1(9 + Math.random()), 'kW'); }
      else { M('Lighting FF', f1(P.lighting * 0.4), 'kW'); M('Sockets FF', f1(P.sockets * 0.4), 'kW'); M('Escalators', f1(P.esc), 'kW'); M('Appliance demo', f1(4 + Math.random()), 'kW'); }
      out.trendLabel = 'Power (kW)'; out.short = f0(s.kw) + ' kW';
      if (s.imb.v > 7) { out.status = 'warn'; out.statusText = 'Imbalance'; out.insight = 'Phase imbalance is above 7%. Moving a few single-phase loads to another phase will reduce cable heating.'; }
      else out.insight = 'Load is balanced across the three phases.';
    }
    if (k === 'escalator') {
      M('Status', 'Running'); M('Motor current', f1(s.amp.v), 'A'); M('Motor temp', f1(s.mt.v), '°C'); M('Vibration', f2(s.vib.v), 'mm/s'); M('Speed', '0.50', 'm/s'); M('Run hours', f0(s.hrs));
      out.trendLabel = 'Vibration (mm/s)'; out.short = f2(s.vib.v) + ' mm/s';
      if (s.vib.v > 2.8) { out.status = 'warn'; out.statusText = 'Maintenance soon'; out.insight = `Vibration is ${f2(s.vib.v)} mm/s and rising slowly. The pattern points to step-chain or drive-bearing wear. Predicted service window: within 3–4 weeks. Planning it now avoids a breakdown.`; }
      else out.insight = 'Vibration and motor temperature are normal. No maintenance is predicted in the next 60 days.';
    }
    return out;
  }
}
