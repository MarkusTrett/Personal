/* STEP (ISO 10303-21) lokal lesen: Kopfdaten anonymisieren, Zylinder/Bohrungen/Taschen finden.
   Reine Funktionen ohne DOM. */
'use strict';
(function () {
  const de = FS.de;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const r3 = v => Math.round(v * 1000) / 1000;

  /* Kernloch-Ø → Gewinde (Regelgewinde, einige Feingewinde, Rohrgewinde wie sie im Modell stehen) */
  FS.KERNLOCH = [[1.6, 'M2'], [2.05, 'M2,5'], [2.5, 'M3'], [3.3, 'M4'], [4.2, 'M5'], [5, 'M6'], [6.8, 'M8'], [7, 'M8x1'], [8.5, 'M10'], [8.8, 'M10x1,25 / G1/8'], [9, 'M10x1'], [10.2, 'M12'], [10.5, 'M12x1,5'], [12, 'M14'], [14, 'M16'], [14.5, 'M16x1,5'], [15.5, 'M18'], [17.5, 'M20'], [18.5, 'M20x1,5'], [19.5, 'M22'], [21, 'M24'], [24, 'M27'], [26.5, 'M30'], [11.45, 'G1/4'], [11.8, 'G1/4'], [14.95, 'G3/8'], [15.25, 'G3/8'], [18.63, 'G1/2'], [19, 'G1/2'], [24.12, 'G3/4'], [24.5, 'G3/4'], [30.29, 'G1'], [30.75, 'G1'], [38.95, 'G1 1/4'], [44.84, 'G1 1/2']];
  FS.kernZuGewinde = d => { const k = FS.KERNLOCH.find(k => Math.abs(k[0] - d) < 0.06); return k ? k[1] : null; };
  FS.gewindeZuKern = name => { const n = name.replace(/\s/g, '').replace(/-.*$/, ''); const k = FS.KERNLOCH.find(k => k[1].split(' / ').some(x => x.replace(/\s/g, '') === n)); return k ? k[0] : null; };

  /* ---- Argumentliste eines Datensatzes in verschachtelte Arrays zerlegen ---- */
  function args(s) {
    let i = 0; const n = s.length;
    function list() {
      const out = [];
      while (i < n) {
        const c = s[i];
        if (c === ')') { i++; return out; }
        if (c === ',' || c === ' ' || c === '\n' || c === '\r' || c === '\t') { i++; continue; }
        if (c === '(') { i++; out.push(list()); continue; }
        if (c === "'") { let j = i + 1, t = ''; while (j < n) { if (s[j] === "'") { if (s[j + 1] === "'") { t += "'"; j += 2; continue; } break; } t += s[j++]; } out.push({ s: t }); i = j + 1; continue; }
        let j = i; while (j < n && !',()'.includes(s[j])) j++;
        const tok = s.slice(i, j).trim(); i = j;
        if (s[i] === '(') { i++; out.push({ t: tok, a: list() }); continue; }      // typisierter Wert, z. B. LENGTH_MEASURE(1.)
        if (tok[0] === '#') out.push(tok); else if (/^[-+.\dE]+$/i.test(tok)) out.push(parseFloat(tok)); else out.push(tok);
      }
      return out;
    }
    return list();
  }

  /* ---- Datei in Datensätze schneiden (Semikolon außerhalb von Zeichenketten) ---- */
  function saetze(text, start, end) {
    const out = []; let p = start;
    while (p < end) {
      let q = text.indexOf(';', p); if (q < 0 || q > end) break;
      let seg = text.slice(p, q), nq = (seg.match(/'/g) || []).length;
      while (nq % 2 && q < end) { const q2 = text.indexOf(';', q + 1); if (q2 < 0) break; nq += (text.slice(q + 1, q2).match(/'/g) || []).length; q = q2; }
      out.push([p, q]); p = q + 1;
    }
    return out;
  }

  /* ---- Anonymisieren: Kopf leeren, Namen/Nummern im Datenteil neutralisieren, Kommentare raus ---- */
  const BEHALTEN = /^(APPLICATION_CONTEXT|APPLICATION_PROTOCOL_DEFINITION|PRODUCT_CONTEXT|PRODUCT_DEFINITION_CONTEXT|MECHANICAL_CONTEXT|DESIGN_CONTEXT|PRODUCT_RELATED_PRODUCT_CATEGORY|PRODUCT_CATEGORY|PRODUCT_TYPE|DRAUGHTING_PRE_DEFINED_COLOUR|DRAUGHTING_PRE_DEFINED_CURVE_FONT|PRE_DEFINED_\w+|PERSON_AND_ORGANIZATION_ROLE|APPROVAL_ROLE|APPROVAL_STATUS|DATE_TIME_ROLE|SECURITY_CLASSIFICATION_LEVEL|UNCERTAINTY_MEASURE_WITH_UNIT|FILL_AREA_STYLE\w*|SURFACE_STYLE\w*|CURVE_STYLE\w*|COLOUR_RGB|PRESENTATION_STYLE\w*|MEASURE_REPRESENTATION_ITEM|CONVERSION_BASED_UNIT|NAMED_UNIT|DIMENSIONAL_EXPONENTS)$/;
  FS.stepAnonymisieren = function (text) {
    const gefunden = [];
    let t = text.replace(/\/\*[\s\S]*?\*\//g, m => { if (m.length > 4 && /\w{3}/.test(m)) gefunden.push(['Kommentar', m.slice(2, -2).trim().slice(0, 80)]); return ''; });
    const h0 = t.indexOf('HEADER;'), h1 = t.indexOf('ENDSEC;', h0), d0 = t.indexOf('DATA', h1), d1 = t.lastIndexOf('ENDSEC;');
    if (h0 < 0 || h1 < 0 || d0 < 0) return { text: t, gefunden, ok: false };
    const head = t.slice(h0, h1);
    const fn = /FILE_NAME\s*\(([\s\S]*?)\)\s*;/.exec(head), fd = /FILE_DESCRIPTION\s*\(([\s\S]*?)\)\s*;/.exec(head), fs = /FILE_SCHEMA\s*\([\s\S]*?\)\s*;/.exec(head);
    const str = x => (x && x.s != null) ? x.s : Array.isArray(x) ? x.map(str).filter(Boolean).join(', ') : '';
    if (fn) { const a = args(fn[1] + ')'); [['Dateiname', 0], ['Zeitstempel', 1], ['Autor', 2], ['Organisation', 3], ['CAD-System', 4], ['Ursprungssystem', 5], ['Freigabe', 6]].forEach(([k, i]) => { const v = str(a[i]); if (v) gefunden.push([k, v]); }); }
    if (fd) { const v = str(args(fd[1] + ')')[0]); if (v) gefunden.push(['Beschreibung', v]); }
    const neuHead = "HEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('bauteil.stp','',(''),(''),'','','');\n" + (fs ? fs[0] : "FILE_SCHEMA(('AUTOMOTIVE_DESIGN'));") + '\n';
    // Datenteil
    const dataStart = t.indexOf(';', d0) + 1, teile = []; let pos = dataStart, nStr = 0;
    for (const [a, b] of saetze(t, dataStart, d1)) {
      const seg = t.slice(a, b), m = /^\s*#\d+\s*=\s*([A-Z0-9_]*)\s*\(/.exec(seg);
      if (!m || !seg.includes("'")) continue;
      const typ = m[1];
      if (typ && BEHALTEN.test(typ)) continue;
      let neu;
      if (typ === 'PRODUCT') {
        const pa = args(seg.slice(seg.indexOf('(') + 1) + ')');
        [['Teilenummer (PRODUCT)', 0], ['Teilename (PRODUCT)', 1], ['Beschreibung (PRODUCT)', 2]].forEach(([k, i]) => { const v = str(pa[i]); if (v) gefunden.push([k, v]); });
        let k = 0; neu = seg.replace(/'(?:[^']|'')*'/g, () => k++ < 2 ? "'BAUTEIL'" : "''");
      } else {
        if (/^(PERSON|ORGANIZATION|ADDRESS|PERSONAL_ADDRESS|ORGANIZATIONAL_ADDRESS|DOCUMENT|DOCUMENT_FILE|DESCRIPTIVE_REPRESENTATION_ITEM|PRODUCT_DEFINITION_FORMATION\w*|SECURITY_CLASSIFICATION)$/.test(typ)) {
          (seg.match(/'(?:[^']|'')+'/g) || []).forEach(x => { if (x.length > 3) gefunden.push([typ, x.slice(1, -1)]); });
        }
        neu = seg.replace(/'(?:[^']|'')+'/g, () => { nStr++; return "''"; });
      }
      if (neu !== seg) { teile.push(t.slice(pos, a), neu); pos = b; }
    }
    teile.push(t.slice(pos));
    const out = t.slice(0, h0) + neuHead + t.slice(h1, dataStart) + teile.join('');
    const seen = new Set();
    return { text: out, ok: true, namenEntfernt: nStr, gefunden: gefunden.filter(g => { const k = g.join('|'); if (seen.has(k)) return false; seen.add(k); return true; }) };
  };

  /* ---- Geometrie lesen ---- */
  FS.stepLesen = function (text) {
    const d0 = text.indexOf('DATA'), d1 = text.lastIndexOf('ENDSEC;');
    if (d0 < 0) throw new Error('Kein DATA-Abschnitt gefunden – ist das eine STEP-Datei (AP203/AP214/AP242)?');
    const E = new Map(), byType = {};
    const re = /#(\d+)\s*=\s*([A-Z0-9_]*)\s*\(/y;
    const dataStart = text.indexOf(';', d0) + 1;
    for (const [a, b] of saetze(text, dataStart, d1 < 0 ? text.length : d1)) {
      let s = a; while (s < b && text.charCodeAt(s) <= 32) s++;
      re.lastIndex = s; const m = re.exec(text); if (!m) continue;
      const e = { id: '#' + m[1], typ: m[2], a: re.lastIndex, b };
      E.set(e.id, e); (byType[e.typ] = byType[e.typ] || []).push(e);
    }
    const A = e => e.args || (e.args = args(text.slice(e.a, e.b)));
    const get = id => E.get(id);
    const pt = id => { const e = get(id); return e ? A(e)[1].slice(0, 3).concat([0, 0, 0]).slice(0, 3) : [0, 0, 0]; };
    const inch = /CONVERSION_BASED_UNIT\s*\(\s*'INCH'/i.test(text) ? 25.4 : 1;
    const axis = id => { const e = get(id), a = A(e); const o = pt(a[1]); const z = a[2] && a[2] !== '$' ? norm(pt(a[2])) : [0, 0, 1]; let x = a[3] && a[3] !== '$' ? pt(a[3]) : (Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]); x = norm(sub(x, mul(z, dot(x, z)))); return { o, z, x, y: cross(z, x) }; };
    const vertex = id => { const e = get(id); return e ? pt(A(e)[1]) : null; };

    // Kanten: Punkte entlang der Kante (Geraden: Endpunkte, Kreise: abgetastete Bögen)
    const kantenCache = new Map();
    const kante = id => {
      if (kantenCache.has(id)) return kantenCache.get(id);
      const e = get(id); let r = { pts: [], kreis: null };
      if (e && e.typ === 'EDGE_CURVE') {
        const a = A(e), v1 = vertex(a[1]), v2 = vertex(a[2]), sense = a[4] !== '.F.'; let c = get(a[3]), g = 0;
        while (c && /^(SURFACE_CURVE|SEAM_CURVE|INTERSECTION_CURVE|TRIMMED_CURVE|BOUNDED_SURFACE_CURVE)$/.test(c.typ) && g++ < 4) c = get(A(c)[1]);
        if (c && c.typ === 'CIRCLE' && v1 && v2) {
          const ca = A(c), ax = axis(ca[1]), rad = ca[2];
          const ang = p => { const d = sub(p, ax.o); return Math.atan2(dot(d, ax.y), dot(d, ax.x)); };
          let a1 = ang(v1), a2 = ang(v2); const voll = len(sub(v1, v2)) < 1e-6;
          if (!sense) { const t = a1; a1 = a2; a2 = t; }
          if (voll) a2 = a1 + 2 * Math.PI; else if (a2 <= a1) a2 += 2 * Math.PI;
          const n = Math.max(2, Math.ceil((a2 - a1) / (Math.PI / 24)));
          for (let i = 0; i <= n; i++) { const w = a1 + (a2 - a1) * i / n; r.pts.push(add(ax.o, add(mul(ax.x, rad * Math.cos(w)), mul(ax.y, rad * Math.sin(w))))); }
          r.kreis = { o: ax.o, z: ax.z, r: rad, voll, winkel: (a2 - a1) * 180 / Math.PI };
        } else if (v1 && v2) r.pts = [v1, v2];
      }
      kantenCache.set(id, r); return r;
    };
    const flaechen = [];
    (byType.ADVANCED_FACE || []).concat(byType.FACE_SURFACE || []).forEach(f => {
      const a = A(f), surf = get(a[2]); if (!surf) return;
      const pts = [], kanten = [];
      (a[1] || []).forEach(bid => { const b = get(bid); if (!b) return; const loop = get(A(b)[1]); if (!loop || loop.typ !== 'EDGE_LOOP') return;
        (A(loop)[1] || []).forEach(oid => { const oe = get(oid); if (!oe) return; const k = kante(A(oe)[3]); kanten.push(A(oe)[3]); k.pts.forEach(p => pts.push(p)); }); });
      flaechen.push({ typ: surf.typ, surf, sense: a[3] !== '.F.', pts, kanten });
    });
    if (!flaechen.length) throw new Error('Keine Flächen (ADVANCED_FACE) gefunden – das Modell ist vermutlich kein Volumenmodell.');

    const alle = []; flaechen.forEach(f => f.pts.forEach(p => alle.push(p)));
    const bb = [0, 1, 2].map(i => { let lo = 1e99, hi = -1e99; for (const p of alle) { if (p[i] < lo) lo = p[i]; if (p[i] > hi) hi = p[i]; } return [lo, hi]; });
    const ausd = d => { let lo = 1e99, hi = -1e99; for (const p of alle) { const t = dot(p, d); if (t < lo) lo = t; if (t > hi) hi = t; } return [lo, hi]; };
    const kanon = z => { const i = [0, 1, 2].sort((a, b) => Math.abs(z[b]) - Math.abs(z[a]))[0]; return z[i] < 0 ? mul(z, -1) : z; };
    const achsName = z => { const n = ['X', 'Y', 'Z']; for (let i = 0; i < 3; i++) if (Math.abs(z[i]) > 0.9995) return n[i]; return 'schräg (' + z.map(v => de(v, 2)).join(' / ') + ')'; };

    /* Zylinder nach Achse und Radius sammeln */
    const linien = new Map();
    flaechen.forEach(f => {
      if (f.typ !== 'CYLINDRICAL_SURFACE' && f.typ !== 'CONICAL_SURFACE') return;
      const sa = A(f.surf), ax = axis(sa[1]), z = kanon(ax.z), o = sub(ax.o, mul(z, dot(ax.o, z)));
      const key = z.map(v => v.toFixed(3)).join(',') + '|' + o.map(v => (Math.round(v * 50) / 50).toFixed(2)).join(',');
      let L = linien.get(key); if (!L) linien.set(key, L = { z, o, x: norm(sub(ax.x, mul(z, dot(ax.x, z)))), teile: new Map() });
      const kegel = f.typ === 'CONICAL_SURFACE';
      let t0 = 1e99, t1 = -1e99, rmin = 1e99, rmax = 0; const wink = [];
      const y = cross(L.z, L.x);
      f.pts.forEach(p => { const d = sub(p, L.o), t = dot(d, L.z); if (t < t0) t0 = t; if (t > t1) t1 = t; const rr = len(sub(d, mul(L.z, t))); if (rr < rmin) rmin = rr; if (rr > rmax) rmax = rr; wink.push(Math.atan2(dot(d, y), dot(d, L.x))); });
      const r = kegel ? r3(rmax) : r3(sa[2]);
      const k2 = (kegel ? 'K' : 'Z') + r.toFixed(3) + (f.sense ? 'a' : 'i') + (kegel ? '|' + t0.toFixed(2) : '');
      let T = L.teile.get(k2); if (!T) L.teile.set(k2, T = { kegel, r, innen: !f.sense, t0, t1, rmin, rmax, wink: [], halbw: kegel ? sa[3] : null });
      T.t0 = Math.min(T.t0, t0); T.t1 = Math.max(T.t1, t1); T.rmin = Math.min(T.rmin, rmin); T.rmax = Math.max(T.rmax, rmax); wink.forEach(w => T.wink.push(w));
    });
    const abdeckung = wink => { if (wink.length < 2) return 0; const w = wink.slice().sort((a, b) => a - b); let g = w[0] + 2 * Math.PI - w[w.length - 1]; for (let i = 1; i < w.length; i++) g = Math.max(g, w[i] - w[i - 1]); return 360 - g * 180 / Math.PI; };

    const bohrungen = [], aussen = [], radien = [], fasen = [];
    for (const L of linien.values()) {
      const [T0, T1] = ausd(L.z).map(v => v - dot(L.o, L.z) * 0);
      const teile = [...L.teile.values()]; teile.forEach(T => { T.deckung = abdeckung(T.wink); T.voll = T.deckung > 300; });
      const innenVoll = teile.filter(T => !T.kegel && T.innen && T.voll).sort((a, b) => a.t0 - b.t0);
      teile.filter(T => !T.kegel && !T.voll).forEach(T => radien.push({ r: T.r, innen: T.innen, laenge: r3(T.t1 - T.t0), winkel: Math.round(T.deckung), achse: achsName(L.z), z: L.z, o: L.o, t0: T.t0, t1: T.t1 }));
      teile.filter(T => !T.kegel && !T.innen && T.voll).forEach(T => aussen.push({ d: r3(2 * T.r), laenge: r3(T.t1 - T.t0), achse: achsName(L.z), z: L.z, o: L.o, t0: T.t0, t1: T.t1 }));
      teile.filter(T => T.kegel && T.voll).forEach(T => { const hw = Math.atan2(T.rmax - T.rmin, T.t1 - T.t0) * 180 / Math.PI;
        fasen.push({ innen: T.innen, dmax: r3(2 * T.rmax), dmin: r3(2 * T.rmin), laenge: r3(T.t1 - T.t0), winkel: Math.round(hw * 10) / 10, achse: achsName(L.z), z: L.z, o: L.o, t0: T.t0, t1: T.t1 }); });
      if (!innenVoll.length) continue;
      // zusammenhängende Stapel (Stufenbohrung: Senkung + Bohrung) bilden
      const stapel = []; let cur = null;
      innenVoll.forEach(T => { if (cur && T.t0 <= cur.t1 + 0.6) { cur.segs.push(T); cur.t1 = Math.max(cur.t1, T.t1); } else stapel.push(cur = { segs: [T], t0: T.t0, t1: T.t1 }); });
      const off = dot(L.o, L.z);
      stapel.forEach(S => {
        const kegelHier = teile.filter(T => T.kegel && T.innen && T.t0 >= S.t0 - 0.6 && T.t1 <= S.t1 + 6);
        let t0 = S.t0, t1 = S.t1; kegelHier.forEach(k => { t0 = Math.min(t0, k.t0); t1 = Math.max(t1, k.t1); });
        const offenOben = Math.abs(t1 + off - T1) < 0.15 || t1 + off > T1, offenUnten = Math.abs(t0 + off - T0) < 0.15 || t0 + off < T0;
        const kern = S.segs.reduce((a, b) => (b.r < a.r ? b : a));
        const durch = offenOben && offenUnten;
        const senk = S.segs.filter(T => T !== kern && T.r > kern.r + 0.01).map(T => ({ d: r3(2 * T.r), t: r3(T.t1 - T.t0) }));
        const spitze = kegelHier.find(k => k.rmin < 0.05 && k.rmax <= kern.r + 0.01);
        const fase = kegelHier.find(k => k.rmin >= kern.r - 0.01 && !S.segs.some(T => Math.abs(T.r - k.rmax) < 0.01 && T !== kern));
        const tiefe = r3(durch ? (T1 - T0) : (offenOben ? t1 - kern.t0 : offenUnten ? kern.t1 - t0 : S.t1 - S.t0));
        const mitte = add(L.o, mul(L.z, (S.t0 + S.t1) / 2));
        bohrungen.push({ d: r3(2 * kern.r), durch, tiefe, laenge: r3(kern.t1 - kern.t0), senk, spitze: !!spitze, fase: fase ? { d: r3(2 * fase.rmax), w: fase.winkel } : null,
          seite: durch ? '' : offenOben ? '+' : offenUnten ? '−' : '?', achse: achsName(L.z), z: L.z, o: L.o, t0: S.t0, t1: S.t1, mitte, ld: r3((kern.t1 - kern.t0) / (2 * kern.r)) });
      });
    }
    // Kegel, die schon als Bohrungsfase/-spitze zählen, nicht doppelt als Fase führen
    const fasenFrei = fasen.filter(f => !(f.innen && bohrungen.some(b => len(sub(b.o, f.o)) < 0.05 && Math.abs(dot(b.z, f.z)) > 0.999 && f.dmin <= b.d + 0.02)));

    /* gleiche Bohrungen zählen, Lochkreis erkennen */
    const gruppen = new Map();
    bohrungen.forEach(b => { const k = [b.d, b.durch, b.durch ? '' : b.tiefe.toFixed(1), b.achse, b.senk.map(s => s.d + 'x' + s.t).join('+')].join('|'); (gruppen.get(k) || gruppen.set(k, []).get(k)).push(b); });
    const bohrGruppen = [...gruppen.values()].map(g => {
      const b = g[0], o = { d: b.d, n: g.length, durch: b.durch, tiefe: b.tiefe, senk: b.senk, achse: b.achse, seite: b.seite, spitze: b.spitze, fase: b.fase, ld: b.ld, gewinde: FS.kernZuGewinde(b.d), teile: g };
      if (g.length >= 3) { const c = g.reduce((a, x) => add(a, x.o), [0, 0, 0]).map(v => v / g.length); const rs = g.map(x => len(sub(x.o, c))); if (Math.max(...rs) - Math.min(...rs) < 0.05 && rs[0] > 0.1) o.lk = r3(2 * rs[0]); }
      else if (g.length === 2) { const dd = len(sub(g[0].o, g[1].o)); o.abstand = r3(dd); }
      return o;
    }).sort((a, b) => a.achse.localeCompare(b.achse) || a.d - b.d);

    /* Kreuzbohrungen: Achsen, die sich schneiden */
    let kreuz = 0;
    for (let i = 0; i < bohrungen.length; i++) for (let j = i + 1; j < bohrungen.length; j++) {
      const a = bohrungen[i], b = bohrungen[j]; if (Math.abs(dot(a.z, b.z)) > 0.999) continue;
      const n = cross(a.z, b.z), dist = Math.abs(dot(sub(b.o, a.o), n)) / len(n); if (dist > (a.d + b.d) / 2) continue;
      const w = sub(a.o, b.o), A1 = dot(a.z, a.z), B1 = dot(a.z, b.z), C1 = dot(b.z, b.z), D1 = dot(a.z, w), E1 = dot(b.z, w), den = A1 * C1 - B1 * B1;
      const s = (B1 * E1 - C1 * D1) / den, t = (A1 * E1 - B1 * D1) / den;
      if (s > a.t0 - a.d && s < a.t1 + a.d && t > b.t0 - b.d && t < b.t1 + b.d) kreuz++;
    }

    /* ebene Böden unterhalb der Außenflächen: Taschen, Absätze */
    const boeden = [];
    flaechen.forEach(f => {
      if (f.typ !== 'PLANE' || f.pts.length < 3) return;
      const ax = axis(A(f.surf)[1]), n = f.sense ? ax.z : mul(ax.z, -1);
      const tiefe = ausd(n)[1] - dot(ax.o, n); if (tiefe < 0.05) return;
      const ks = f.kanten.map(kante), kreise = ks.filter(k => k.kreis);
      if (kreise.length === ks.length && kreise.every(k => len(sub(k.kreis.o, kreise[0].kreis.o)) < 0.02)) return;      // Bohrungsgrund / Senkungsboden
      const u = ax.x, v = cross(ax.z, ax.x); let u0 = 1e99, u1 = -1e99, v0 = 1e99, v1 = -1e99;
      f.pts.forEach(p => { const a = dot(p, u), b = dot(p, v); u0 = Math.min(u0, a); u1 = Math.max(u1, a); v0 = Math.min(v0, b); v1 = Math.max(v1, b); });
      // beste Ausrichtung des Rechtecks über die längste gerade Kante
      let best = null; ks.filter(k => !k.kreis && k.pts.length === 2).forEach(k => { const d = sub(k.pts[1], k.pts[0]); if (!best || len(d) > len(best)) best = d; });
      let a = u1 - u0, b = v1 - v0;
      if (best && len(best) > 1e-6) { const e1 = norm(best), e2 = cross(n, e1); let p0 = 1e99, p1 = -1e99, q0 = 1e99, q1 = -1e99; f.pts.forEach(p => { const s = dot(p, e1), t = dot(p, e2); p0 = Math.min(p0, s); p1 = Math.max(p1, s); q0 = Math.min(q0, t); q1 = Math.max(q1, t); }); a = p1 - p0; b = q1 - q0; }
      const eck = kreise.filter(k => !k.kreis.voll && Math.abs(Math.abs(dot(k.kreis.z, n)) - 1) < 1e-3).map(k => k.kreis.r);
      const offen = Math.max(a, b) > 0.98 * Math.max(...[0, 1, 2].map(i => bb[i][1] - bb[i][0]));
      boeden.push({ l: r3(Math.max(a, b)), b: r3(Math.min(a, b)), tiefe: r3(tiefe), eckradius: eck.length ? r3(Math.min(...eck)) : null, achse: achsName(kanon(n)), nv: n, art: eck.length >= 4 && !offen ? 'Tasche' : 'Absatz/Fläche', mitte: f.pts.reduce((s, p) => add(s, p), [0, 0, 0]).map(x => x / f.pts.length) });
    });
    // Wände von Taschen sehen geometrisch wie Absätze aus: Absätze nur in den Richtungen behalten, in denen auch gebohrt/gedreht wird
    const richt = bohrungen.map(b => b.z).concat(aussen.map(a => a.z));
    for (let i = boeden.length - 1; i >= 0; i--) if (boeden[i].art !== 'Tasche' && !richt.some(z => Math.abs(dot(z, boeden[i].nv)) > 0.999)) boeden.splice(i, 1);
    const bodenGr = []; boeden.forEach(b => { const g = bodenGr.find(x => x.art === b.art && Math.abs(x.l - b.l) < 0.02 && Math.abs(x.b - b.b) < 0.02 && Math.abs(x.tiefe - b.tiefe) < 0.02 && x.achse === b.achse); if (g) g.n++; else bodenGr.push(Object.assign({ n: 1 }, b)); });

    /* Rohteil-Vorschlag */
    const mass = bb.map(b => r3((b[1] - b[0]) * inch));
    const gr = aussen.slice().sort((a, b) => b.d - a.d)[0];
    let rohteil = 'Quader ' + mass.map(v => de(v, 1)).join(' x ');
    if (gr) { const quer = [0, 1, 2].filter(i => Math.abs(gr.z[i]) < 0.5).map(i => mass[i]); if (quer.length === 2 && quer.every(q => Math.abs(q - gr.d * inch) < 0.5)) rohteil = 'Rund Ø' + de(gr.d * inch, 1) + ' x ' + de(mass[[0, 1, 2].find(i => Math.abs(gr.z[i]) > 0.5)], 1); }

    // Drahtmodell für die Vorschau
    const draht = []; for (const k of kantenCache.values()) if (k.pts.length > 1) draht.push(k.pts);
    const zaehl = {}; flaechen.forEach(f => { zaehl[f.typ] = (zaehl[f.typ] || 0) + 1; });
    const sk = x => (inch === 1 ? x : r3(x * inch));
    if (inch !== 1) {
      bohrGruppen.forEach(g => { g.d = sk(g.d); g.tiefe = sk(g.tiefe); g.senk.forEach(s => { s.d = sk(s.d); s.t = sk(s.t); }); if (g.lk) g.lk = sk(g.lk); g.gewinde = FS.kernZuGewinde(g.d); });
      aussen.forEach(a => { a.d = sk(a.d); a.laenge = sk(a.laenge); }); bodenGr.forEach(b => { b.l = sk(b.l); b.b = sk(b.b); b.tiefe = sk(b.tiefe); if (b.eckradius) b.eckradius = sk(b.eckradius); });
      fasenFrei.forEach(f => { f.dmax = sk(f.dmax); f.dmin = sk(f.dmin); f.laenge = sk(f.laenge); }); radien.forEach(r => { r.r = sk(r.r); r.laenge = sk(r.laenge); });
    }
    return { einheit: inch === 1 ? 'mm' : 'Zoll (umgerechnet in mm)', bbox: bb, mass, rohteil, bohrungen: bohrGruppen, aussen, boeden: bodenGr, fasen: fasenFrei, radien, kreuz, flaechen: zaehl, nFlaechen: flaechen.length, draht };
  };
})();
