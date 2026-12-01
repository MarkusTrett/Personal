/* Abgleich Zeichnung ↔ STEP, Rohentwurf Arbeitsplan mit Walter-Familien, Projekt-Excel, Aufträge für Claude/GPS/PPT.
   Reine Funktionen ohne DOM. */
'use strict';
(function () {
  const de = FS.de, nah = (a, b, t = 0.06) => a != null && b != null && Math.abs(a - b) <= t;

  /* ---- Zeichnung und STEP zu einer Feature-Liste zusammenführen ---- */
  FS.abgleich = function (zfeats, step) {
    const zf = (zfeats || []).map(z => Object.assign({}, z, { used: false })), M = [];
    const nimm = pred => { const z = zf.find(z => !z.used && pred(z)); if (z) z.used = true; return z; };
    const anz = (m, z, s) => { if ((z.n || 1) !== s) { m.status = 'warn'; m.hinweis.push(`Anzahl: Zeichnung ${z.n || 1}, STEP ${s}`); } };
    if (step) {
      step.bohrungen.forEach(g => {
        const m = { typ: 'Bohrung', d: g.d, n: g.n, durch: g.durch, tiefe: g.durch ? null : g.tiefe, achse: g.achse, lk: g.lk || null, ld: g.ld, inS: true, inZ: false, status: 'ok', hinweis: [], zid: [] };
        const zg = nimm(z => z.typ === 'Gewinde' && nah(z.kern || FS.gewindeZuKern(z.text), g.d));
        if (zg) {
          Object.assign(m, { typ: 'Gewinde', gewinde: zg.text, gewTiefe: zg.tiefe, inZ: true, kern: g.d }); m.zid.push(zg.id); anz(m, zg, g.n);
          if (zg.kerntiefe && !g.durch && !nah(zg.kerntiefe, g.tiefe, 0.3)) { m.status = 'warn'; m.hinweis.push(`Kernlochtiefe: Zeichnung ${de(zg.kerntiefe)}, STEP ${de(g.tiefe)}`); }
          if (zg.tiefe && !g.durch && zg.tiefe > g.tiefe) { m.status = 'warn'; m.hinweis.push(`Gewindetiefe ${de(zg.tiefe)} ist größer als die Bohrung im Modell (${de(g.tiefe)})`); }
        } else {
          const zb = nimm(z => ['Bohrung', 'Passbohrung'].includes(z.typ) && nah(z.d, g.d)) || nimm(z => z.typ === 'Durchmesser' && nah(z.d, g.d));
          if (zb) {
            m.inZ = true; m.zid.push(zb.id); m.passung = zb.passung; m.tol = zb.tol; m.oberflaeche = zb.oberflaeche; if (zb.passung) m.typ = 'Passbohrung'; anz(m, zb, g.n);
            if (zb.tiefe && !g.durch && !nah(zb.tiefe, g.tiefe, 0.3)) { m.status = 'warn'; m.hinweis.push(`Tiefe: Zeichnung ${de(zb.tiefe)}, STEP ${de(g.tiefe)}`); }
            if (zb.durch && !g.durch) { m.status = 'warn'; m.hinweis.push('Zeichnung sagt „durch“, im Modell ist es ein Sackloch'); }
            if (zb.tiefe && g.durch) { m.status = 'warn'; m.hinweis.push(`Zeichnung nennt Tiefe ${de(zb.tiefe)}, im Modell geht die Bohrung durch`); }
            if (zb.lk && g.lk && !nah(zb.lk, g.lk, 0.1)) { m.status = 'warn'; m.hinweis.push(`Lochkreis: Zeichnung Ø${de(zb.lk)}, STEP Ø${de(g.lk)}`); }
          } else if (zf.length) {
            m.status = 'warn'; m.hinweis.push(g.gewinde ? `Nur im STEP. Ø${de(g.d)} passt als Kernloch für ${g.gewinde}` : 'Nur im STEP, in der Zeichnung nicht gefunden');
          } else if (g.gewinde) m.hinweis.push(`evtl. Kernloch für ${g.gewinde}`);
        }
        if (g.ld > 30) { m.status = 'warn'; m.hinweis.push(`sehr schlank (L/D ${de(g.ld, 0)}) – mit dem Kunden klären`); }
        m.senk = g.senk.map(s => {
          const zs = nimm(z => z.typ === 'Senkung' && nah(z.d, s.d));
          if (zs) { m.zid.push(zs.id); if (zs.tiefe && !nah(zs.tiefe, s.t, 0.2)) { m.status = 'warn'; m.hinweis.push(`Senkungstiefe: Zeichnung ${de(zs.tiefe)}, STEP ${de(s.t)}`); } }
          else if (zf.length) { m.hinweis.push(s.t < 0.6 ? `Ø${de(s.d)} x ${de(s.t)}: flache Planansenkung/Dichtfläche` : `Senkung Ø${de(s.d)} steht nicht in der Zeichnung`); if (s.t >= 0.6) m.status = 'warn'; }
          return { d: s.d, t: s.t };
        });
        if (g.fase) m.fase = g.fase;
        M.push(m);
      });
      step.boeden.forEach(b => {
        const m = { typ: b.art === 'Tasche' ? 'Tasche' : 'Absatz/Fläche', l: b.l, b: b.b, tiefe: b.tiefe, eckradius: b.eckradius, n: b.n, achse: b.achse, inS: true, inZ: false, status: b.art === 'Tasche' ? 'ok' : 'info', hinweis: [], zid: [] };
        const zt = nimm(z => ['Tasche', 'Nut', 'Langloch', 'Passfedernut', 'Freimachung'].includes(z.typ) && ((nah(z.b, b.l, 0.1) && nah(z.l, b.b, 0.1)) || (nah(z.b, b.b, 0.1) && nah(z.l, b.l, 0.1))));
        if (zt) { m.inZ = true; m.zid.push(zt.id); m.typ = zt.typ; if (zt.tiefe && !nah(zt.tiefe, b.tiefe, 0.2)) { m.status = 'warn'; m.hinweis.push(`Tiefe: Zeichnung ${de(zt.tiefe)}, STEP ${de(b.tiefe)}`); } }
        else if (b.art === 'Tasche' && zf.length) { m.status = 'warn'; m.hinweis.push('Nur im STEP, in der Zeichnung nicht bemaßt gefunden'); }
        if (b.eckradius) { const zr = nimm(z => z.typ === 'Radius' && nah(z.r, b.eckradius)); if (zr) m.zid.push(zr.id); }
        M.push(m);
      });
      step.aussen.forEach(a => {
        const m = { typ: 'Außen-Ø', d: a.d, laenge: a.laenge, n: 1, achse: a.achse, inS: true, inZ: false, status: 'info', hinweis: [], zid: [] };
        const z = nimm(x => ['Passmaß außen', 'Durchmesser'].includes(x.typ) && nah(x.d, a.d));
        if (z) { m.inZ = true; m.zid.push(z.id); m.passung = z.passung; m.tol = z.tol; m.oberflaeche = z.oberflaeche; m.status = 'ok'; }
        M.push(m);
      });
      step.fasen.forEach(f => {
        const m = { typ: 'Fase', b: f.laenge, winkel: Math.round(f.winkel), d: f.dmax, n: 1, innen: f.innen, achse: f.achse, inS: true, inZ: false, status: 'info', hinweis: [], zid: [] };
        const z = nimm(x => x.typ === 'Fase' && nah(x.b, f.laenge, 0.05)); if (z) { m.inZ = true; m.zid.push(z.id); }
        M.push(m);
      });
    }
    const BEARB = ['Gewinde', 'Bohrung', 'Passbohrung', 'Senkung', 'Kegelsenkung', 'Kernloch', 'Tasche', 'Nut', 'Langloch', 'Passfedernut', 'Freimachung'];
    zf.filter(z => !z.used).forEach(z => {
      if (z.typ === 'Lochkreis') return;
      const m = Object.assign({}, z, { inZ: true, inS: false, hinweis: [], zid: [z.id], status: 'info' }); delete m.used; delete m.box;
      if (z.typ === 'Durchmesser' && step) { m.hinweis.push('Durchmesser ohne passenden Zylinder im STEP'); }
      if (step && BEARB.includes(z.typ)) { m.status = 'warn'; m.hinweis.push('Nur in der Zeichnung, im STEP nicht gefunden' + (z.typ === 'Gewinde' ? ' (Kernloch-Ø im Modell prüfen)' : '')); }
      M.push(m);
    });
    M.forEach(m => { m.bez = FS.featureText(m); });
    return M;
  };

  FS.featureText = function (m) {
    const T = t => t != null ? ' T' + de(t) : '';
    switch (m.typ) {
      case 'Gewinde': return (m.gewinde || m.text) + (m.gewTiefe ? T(m.gewTiefe) : (m.tiefe && !m.kern ? T(m.tiefe) : '')) + (m.kern ? `, Kernloch Ø${de(m.kern)}${m.durch ? ' durch' : T(m.tiefe)}` : '');
      case 'Bohrung': case 'Passbohrung': case 'Kernloch':
        return 'Ø' + de(m.d) + (m.passung ? ' ' + m.passung : '') + (m.tol ? ' ' + m.tol : '') + (m.durch ? ' durch' : T(m.tiefe)) + (m.senk || []).map(s => `, Senkung Ø${de(s.d)} T${de(s.t)}`).join('') + (m.lk ? `, LK Ø${de(m.lk)}` : '');
      case 'Außen-Ø': return 'Ø' + de(m.d) + (m.passung ? ' ' + m.passung : '') + (m.laenge ? ' x ' + de(m.laenge) + ' lang' : '');
      case 'Tasche': case 'Nut': case 'Langloch': case 'Passfedernut': case 'Freimachung': case 'Absatz/Fläche':
        return de(m.l != null && m.b != null ? Math.max(m.l, m.b) : m.l) + ' x ' + de(m.l != null && m.b != null ? Math.min(m.l, m.b) : m.b) + T(m.tiefe) + (m.eckradius ? ', Eckradius R' + de(m.eckradius) : '');
      case 'Fase': return de(m.b) + ' x ' + m.winkel + '°' + (m.d && m.inS ? ` an Ø${de(m.d)}` : '');
      default: return m.text || '';
    }
  };

  /* ---- Rohentwurf Arbeitsplan + Werkzeuggruppen (ohne KI, nur Regeln) ----
     Die Familien stammen aus Markus' Skills (Stand Nov. 2026). Bestellcodes sind Kandidaten und müssen
     mit dem Skill walter-werkzeug-pruefen bestätigt werden; SAP-Nummern bleiben leer. */
  FS.planEntwurf = function (M, ctx) {
    const W = [], P = []; let pos = 10, nr = 10;
    const iso = ctx.iso || '';
    const tool = o => { const t = Object.assign({ pos, sap: '', gps: null, komponenten: [], hinweis: '', sonder: false, quelle: 'Regelwerk' }, o); W.push(t); pos += 10; return t; };
    const schritt = (op, bearbeitung, feature, anzahl, t, bem) => { P.push({ nr, op, bearbeitung, feature, anzahl, pos: t ? t.pos : null, bemerkung: bem || '' }); nr += 10; };
    const dcode = (d, ld) => `DC160-${ld <= 3 ? '03' : '05'}-${d.toFixed(3).padStart(6, '0')}A1-WJ30ET`;
    const rund = /^Rund/.test(ctx.rohteil || '') || M.some(m => m.typ === 'Außen-Ø');
    const sorte = iso === 'N' ? ' (Alu: Sorte/Geometrie für ISO N wählen)' : iso === 'M' ? ' (Rostfrei: Sorte für ISO M wählen)' : iso === 'S' ? ' (Ti/Ni: Tiger·tec Silver WSM…)' : '';

    if (rund) {
      const a = M.filter(m => m.typ === 'Außen-Ø').sort((x, y) => y.d - x.d)[0];
      const t = tool({ name: 'Außenkontur und Planflächen drehen (OP10/OP20)', typ: 'Drehen', art: 'WSP', familie: 'Tiger·tec Gold', bestellcode: 'DCMT11T304-MP4 WPP20G', dc: a ? a.d : null, komponenten: [{ bezeichnung: 'Drehhalter SDJCR 11 (Aufnahme der Maschine klären, z. B. C6-SDJCR-45065-11)', stk: 1 }, { bezeichnung: 'DCMT11T304-MP4 WPP20G' + sorte, stk: 10 }], hinweis: 'Schruppen und Schlichten mit einer Platte; bei hoher Stückzahl trennen.' });
      schritt('OP10', 'Planen und Außenkontur drehen', a ? FS.featureText(a) : 'Außenkontur', 1, t, a && a.passung ? 'Passung ' + a.passung + ' schlichten' : '');
      schritt('OP20', 'Zweite Seite planen, auf Dicke/Länge bringen', '', 1, t, 'Tolerierte Länge beachten');
    } else {
      const t = tool({ name: 'Planfräsen und Außenkontur (OP10/OP20)', typ: 'Fräsen', aufgabe: 'Planfräsen', art: 'WSP', familie: 'Xtra·tec XT M5130', bestellcode: '', komponenten: [{ bezeichnung: 'Xtra·tec XT M5130 Eckfräser (Ø und Aufnahme nach Maschine)', stk: 1 }, { bezeichnung: 'Wendeschneidplatten dazu, Tiger·tec Gold' + sorte, stk: 10 }], ap: 2, ae: null });
      schritt('OP10', 'Planfräsen, Außenkontur fräsen', ctx.rohteil || '', 1, t, '');
    }
    // Bohren: je Durchmesser eine Gruppe
    const bohrMap = new Map();
    const bohr = (d, tiefe, durch, wofuer, n) => {
      const k = d.toFixed(2); let t = bohrMap.get(k);
      if (!t) {
        const ld = (tiefe || d) / d;
        t = d > 20
          ? tool({ name: `Bohren Ø${de(d)}`, typ: 'Bohren', art: 'WSP', familie: 'D4140 Wendeplattenbohrer', bestellcode: '', dc: d, tiefe, komponenten: [{ bezeichnung: `D4140 Ø${de(d)}, ${ld <= 3 ? '3xD' : '5xD'} (Bestellcode prüfen)`, stk: 1 }, { bezeichnung: 'Wendeschneidplatten dazu (innen/außen)', stk: 10 }] })
          : tool({ name: `Bohren Ø${de(d)}`, typ: 'Bohren', art: 'VHM', familie: 'DC160 Advance', bestellcode: ld <= 5 ? dcode(d, ld) : '', dc: d, z: 2, tiefe, komponenten: [{ bezeichnung: ld <= 5 ? dcode(d, ld) + ' (Kandidat, prüfen)' : `DC160 Advance Ø${de(d)} für ${Math.ceil(ld)}xD (Bestellcode prüfen)`, stk: 1 }], hinweis: ld > 8 ? 'Tiefbohrung: Pilotbohrung vorsehen.' : '' });
        t._wofuer = []; bohrMap.set(k, t);
      }
      t.tiefe = Math.max(t.tiefe || 0, tiefe || 0); t._wofuer.push(wofuer);
      t.name = `Bohren Ø${de(d)} (${t._wofuer.join(', ')})`;
      schritt('OP10', `Bohren Ø${de(d)}${durch ? ' durch' : tiefe ? ' T' + de(tiefe) : ''}`, wofuer, n, t, '');
      return t;
    };
    const dicke = ctx.dicke || null;
    M.forEach(m => {
      if (m.status === 'info' && !m.inS && !['Gewinde', 'Bohrung', 'Passbohrung', 'Tasche', 'Nut'].includes(m.typ)) return;
      const n = m.n || 1, tief = m.durch ? (dicke ? dicke + 2 : null) : m.tiefe;
      if (m.typ === 'Bohrung') { bohr(m.d, tief, m.durch, `${n}x ${m.durch ? 'durch' : 'T' + de(m.tiefe || 0)}`, n); }
      else if (m.typ === 'Gewinde') {
        const kern = m.kern || FS.gewindeZuKern(m.gewinde || m.text || '');
        if (kern) bohr(kern, m.kern ? tief : (m.kerntiefe || (m.tiefe ? m.tiefe + 3 : null)), m.durch, `Kernloch ${(m.gewinde || m.text)}`, n);
      } else if (m.typ === 'Passbohrung') {
        if (m.d <= 20) bohr(Math.round((m.d - 0.2) * 100) / 100, tief, m.durch, `Vorbohren für Ø${de(m.d)} ${m.passung || ''}`, n);
        else bohr(Math.floor(m.d - 1), tief, m.durch, `Vorbohren für Ø${de(m.d)} ${m.passung || ''}`, n);
      }
    });
    M.forEach(m => (m.senk || []).filter(s => s.t >= 0.6).forEach(s => {
      const fr = s.d - m.d > 9 ? 8 : s.d >= 10 ? 6 : 4;
      const t = tool({ name: `Senkung Ø${de(s.d)} T${de(s.t)} zirkular fräsen (${m.n}x)`, typ: 'Fräsen', aufgabe: 'Eckfräsen', art: 'VHM', familie: 'MC230 Xill·tec', bestellcode: '', dc: fr, z: 4, ap: s.t, ae: Math.round((s.d - m.d) / 2 * 100) / 100, komponenten: [{ bezeichnung: `MC230 Xill·tec Ø${fr} (Bestellcode prüfen)`, stk: 1 }], hinweis: 'Alternative: Stufenbohrer als Sonderwerkzeug, wenn die Stückzahl es trägt.' });
      schritt('OP10', `Senkung Ø${de(s.d)} T${de(s.t)}`, FS.featureText(m), m.n, t, '');
    }));
    M.filter(m => m.typ === 'Gewinde').forEach(m => {
      const g = (m.gewinde || m.text || '').replace(/-.*$/, ''), n = m.n || 1, gt = m.gewTiefe || (m.kern ? null : m.tiefe);
      const t = tool({ name: `Gewinde ${g}${gt ? ' T' + de(gt) : ''} fräsen (${n}x)`, typ: 'Gewindefräsen', art: 'VHM', familie: 'TD610 Supreme', bestellcode: '', gewinde: g, dc: null, tiefe: gt, komponenten: [{ bezeichnung: `TD610 Supreme ${g} (Bestellcode prüfen, Muster TD610-M12-W0D-WB10TU)`, stk: 1 }], hinweis: 'Alternative: Gewindebohrer TD117.' });
      schritt('OP10', `Gewinde ${m.gewinde || m.text}${gt ? ' T' + de(gt) : ''}`, FS.featureText(m), n, t, m.durch ? '' : 'Sackloch: Gewindeauslauf beachten');
    });
    M.filter(m => m.typ === 'Passbohrung').forEach(m => {
      const n = m.n || 1, tief = m.durch ? (dicke || null) : m.tiefe;
      const t = m.d <= 20
        ? tool({ name: `Reiben Ø${de(m.d)} ${m.passung || ''} (${n}x)`, typ: 'Reiben', art: 'VHM', familie: 'F2171', bestellcode: '', dc: m.d, tiefe: tief, komponenten: [{ bezeichnung: `F2171 Reibahle Ø${de(m.d)} ${m.passung || 'H7'} (Bestellcode prüfen)`, stk: 1 }], hinweis: m.durch ? '' : 'Sackloch: Geometrie für Sackloch wählen.' })
        : tool({ name: `Feinbohren Ø${de(m.d)} ${m.passung || ''} (${n}x)`, typ: 'Feinbohren', art: 'WSP', familie: 'B5115', bestellcode: '', dc: m.d, tiefe: tief, ap: 0.2, komponenten: [{ bezeichnung: `B5115 Feinbohrwerkzeug für Ø${de(m.d)} (Bestellcode prüfen)`, stk: 1 }, { bezeichnung: 'Wendeschneidplatte dazu', stk: 10 }], hinweis: 'Bis ca. 3xD auch vorbohren und zirkular fräsen (MD340 Supreme), danach Feinbohren.' });
      schritt('OP10', `${m.d <= 20 ? 'Reiben' : 'Feinbohren'} Ø${de(m.d)} ${m.passung || ''}`, FS.featureText(m), n, t, m.oberflaeche ? 'Oberfläche ' + m.oberflaeche : '');
    });
    M.filter(m => ['Tasche', 'Nut', 'Langloch', 'Passfedernut', 'Freimachung'].includes(m.typ)).forEach(m => {
      const kl = Math.min(m.l || 99, m.b || 99), rmax = m.eckradius ? m.eckradius * 2 * 0.9 : kl * 0.6;
      const fr = [20, 16, 12, 10, 8, 6, 5, 4, 3, 2].find(d => d <= rmax && d <= kl * 0.7) || 2;
      const t = tool({ name: `${m.typ} ${FS.featureText(m)} fräsen`, typ: 'Fräsen', aufgabe: 'Tasche', art: 'VHM', familie: 'MD340 Supreme', bestellcode: '', dc: fr, z: 4, ap: m.tiefe, ae: Math.round(fr * 0.4 * 10) / 10, komponenten: [{ bezeichnung: `MD340 Supreme Ø${fr}, Schneidenlänge ≥ ${de(m.tiefe || 0)} (Bestellcode prüfen)`, stk: 1 }], hinweis: m.eckradius ? `Eckradius R${de(m.eckradius)} begrenzt den Fräser auf Ø${de(m.eckradius * 2)}.` : '' });
      schritt('OP10', `${m.typ} fräsen`, FS.featureText(m), m.n || 1, t, 'Schruppen mit Aufmaß, dann schlichten');
    });
    const t = tool({ name: 'Fasen und Entgraten (alle Kanten, OP10/OP20)', typ: 'Fasen', aufgabe: 'Kopierfräsen', art: 'VHM', familie: 'MC500 / MC501', bestellcode: '', dc: null, komponenten: [{ bezeichnung: 'MC500 Fasfräser 90° (Ø nach Bohrungen, Bestellcode prüfen)', stk: 1 }], hinweis: 'MC501/MC504 sind nicht in GPS: Richtwert verwenden.' });
    schritt('OP10', 'Bohrungen und Kanten fasen/entgraten', '', null, t, '');
    W.forEach(w => delete w._wofuer);
    return { werkzeuge: W, arbeitsplan: P, quelle: 'Regelwerk (ohne KI)' };
  };

  /* ---- Schnittwerte ---- */
  FS.gpsText = function (w) {
    const g = w.gps; if (!g || g.vc == null) return 'offen – Walter GPS';
    const typ = g.typ === 'P' ? 'f' : (g.typ || 'f');
    return `${g.rw ? 'Richtwert' : 'GPS (gerundet)'}: vc ${de(g.vc, 0)}` + (g.f != null ? ` · ${typ} ${de(g.f, 4)}` : '') + (g.ap != null ? ` · ap ${de(g.ap)}` : '') + (g.ae != null ? ` · ae ${de(g.ae)}` : '');
  };
  FS.drehzahl = function (w) {
    const g = w.gps; if (!g || !g.vc || !w.dc) return {};
    const n = Math.floor(g.vc * 1000 / (Math.PI * w.dc) / 10) * 10;
    const vf = g.f == null ? null : Math.round((g.typ === 'fz' ? g.f * (w.z || 1) * n : g.f * n));
    return { n, vf };
  };
  FS.gpsEinlesen = function (text, W) {
    let j; try { j = JSON.parse(text.replace(/^[^{[]*/, '').replace(/[^}\]]*$/, '')); } catch (e) { throw new Error('Das ist kein gültiges JSON. Bitte den ganzen Block von { bis } einfügen.'); }
    let n = 0; const fehlt = [];
    Object.keys(j).forEach(k => {
      const p = parseInt(String(k).replace(/\D/g, ''), 10), w = W.find(x => x.pos === p); if (!w) { fehlt.push(k); return; }
      let v = j[k]; if (v && v.vc == null && v.vc_gps == null) { const erst = Object.values(v).find(x => x && typeof x === 'object'); if (erst) v = erst; }
      if (!v) return;
      w.gps = { vc: v.vc != null ? v.vc : v.vc_gps, f: v.f != null ? v.f : v.f_gps, vc_gps: v.vc_gps, f_gps: v.f_gps, typ: v.typ || (w.typ === 'Bohren' || w.typ === 'Reiben' || w.typ === 'Feinbohren' ? 'fn' : w.typ === 'Gewindebohren' ? 'P' : 'fz'), art: v.art || w.art, kat: v.kat || '', meldung: v.meldung || '', rw: !!v.rw, note: v.note || '', ap: v.ap, ae: v.ae };
      if (v.bestellcode) w.bestellcode = v.bestellcode; if (v.z) w.z = v.z; if (v.dc) w.dc = v.dc; n++;
    });
    return { n, fehlt };
  };

  /* ---- Projekt-Excel im Aufbau der Walter-Projektliste (Tabelle1, Spalten B–I, Kopf in Zeile 2) ---- */
  FS.projektExcel = function (S) {
    const W = S.plan.werkzeuge, P = S.plan.arbeitsplan, h = v => ({ v, s: 'h' }), b = v => ({ v, s: 'b' }), w = v => ({ v, s: 'w' });
    const t1 = [[null, { v: 'Projekt-Werkzeugliste (Entwurf) – ' + (S.bauteil || 'Bauteil') + ' – Werkstoff ' + (S.werkstoff || 'offen') + (S.iso ? ' (ISO ' + S.iso + ')' : ''), s: 't' }],
      [null, h('Pos.'), h('SAP'), h('Stk.'), h('Gruppennummer'), null, h('Name'), h('Name - Überarbeitet'), h('GPS - Daten')]];
    W.forEach(g => {
      t1.push([null, b(g.pos), b('5168847'), b(1), null, null, b(g.name), null, w(FS.gpsText(g))]);
      g.komponenten.forEach((k, i) => t1.push([null, g.pos + i + 1, k.sap || '', k.stk || 1, g.pos, null, k.bezeichnung, null, null]));
      t1.push([]);
    });
    const ap = [[h('Nr.'), h('OP'), h('Bearbeitung'), h('Feature'), h('Anz.'), h('Pos.'), h('Werkzeug'), h('Bemerkung')]];
    P.forEach(p => { const g = W.find(x => x.pos === p.pos); ap.push([p.nr, p.op || '', w(p.bearbeitung), w(p.feature || ''), p.anzahl || '', p.pos || '', w(g ? g.name : ''), w(p.bemerkung || '')]); });
    const sd = [[h('Pos.'), h('Werkzeug'), h('Familie'), h('Bestellcode (prüfen)'), h('GPS-Aufgabe'), h('Art'), h('Dc'), h('z'), h('Tiefe'), h('ap'), h('ae'), h('vc GPS'), h('f GPS'), h('vc'), h('f / fz / fn'), h('Typ'), h('n 1/min'), h('vf mm/min'), h('Katalog'), h('Meldung'), h('Quelle')]];
    W.forEach(g => { const q = g.gps || {}, nv = FS.drehzahl(g); sd.push([g.pos, w(g.name), g.familie || '', g.bestellcode || '', g.aufgabe || g.typ || '', g.art || '', g.dc, g.z, g.tiefe, q.ap != null ? q.ap : g.ap, q.ae != null ? q.ae : g.ae, q.vc_gps, q.f_gps, q.vc, q.f, q.typ || '', nv.n, nv.vf, q.kat || '', q.meldung ? { v: q.meldung, s: 'x' } : '', q.vc != null ? (q.rw ? 'Richtwert' : 'Walter GPS, gerundet') : 'offen']); });
    const ft = [[h('Status'), h('Typ'), h('Feature'), h('Anz.'), h('Ø / Maß'), h('Tiefe'), h('Passung / Toleranz'), h('Oberfläche'), h('Achse'), h('Zeichnung'), h('STEP'), h('Hinweis')]];
    S.merged.forEach(m => ft.push([m.status === 'warn' ? { v: 'prüfen', s: 'x' } : m.status === 'ok' ? 'stimmt' : 'Info', m.typ, w(m.bez), m.n || '', m.d != null ? m.d : (m.mass != null ? m.mass : ''), m.durch ? 'durch' : (m.tiefe != null ? m.tiefe : ''), [m.passung, m.tol].filter(Boolean).join(' '), m.oberflaeche || '', m.achse || '', m.inZ ? 'ja' : '', m.inS ? 'ja' : '', w(m.hinweis.join('; '))]));
    const pr = [[h('Block'), h('Feature'), h('Quelle'), h('Befund'), h('Vorschlag')]];
    const pf = S.pruefung || FS.pruefungLokal(S.merged, S.step);
    (pf.nicht_passend || []).forEach((x, i) => pr.push([{ v: 'Was nicht passt', s: 'x' }, w((i + 1) + '. ' + (x.feature || '')), x.quelle || '', w(x.befund || ''), w(x.vorschlag || '')]));
    (pf.stimmig || []).forEach(x => pr.push(['Geprüft und stimmig', w(typeof x === 'string' ? x : x.feature || '')]));
    (pf.offen || []).forEach(x => pr.push(['Offen', w(typeof x === 'string' ? x : x.feature || '')]));
    const SN = { falsch: 'falsch', fehlt: 'fehlt', offen: 'offen', ok: 'in Ordnung' };
    const gp = [[h('Geprüft von'), h('Status'), h('Zeile'), h('Feature / Werkzeug'), h('Befund'), h('Vorschlag')]];
    const gz = S.gegenClaude ? S.gegenClaude.eintraege : [];
    if (S.gegenClaude && S.gegenClaude.ergebnis) gp.push(['Claude', '', '', { v: 'Gesamturteil', s: 'b' }, w(S.gegenClaude.ergebnis)]);
    if (!S.gegenClaude) gp.push(['Claude', { v: 'nicht gelaufen', s: 'x' }, '', '', w('Die Gegenprüfung durch Claude wurde für diesen Stand nicht ausgeführt. Unten steht nur die Regelprüfung.')]);
    gz.concat(FS.gegenLokal(S)).forEach(x => gp.push([x.quelle, x.status === 'ok' ? SN.ok : { v: SN[x.status], s: 'x' }, x.zeile, w(x.feature), w(x.befund), w(x.vorschlag)]));
    const info = [[{ v: 'Zeichnungs-Feature-Scanner', s: 't' }], ['Erstellt', new Date().toLocaleString('de-AT')], ['Bauteil', S.bauteil || 'Bauteil'], ['Werkstoff', S.werkstoff || 'offen'], ['Zustand / Härte', S.zustand || ''], ['ISO-Gruppe', S.iso || ''], ['Rohteil (aus STEP)', S.step ? S.step.rohteil : ''], ['Arbeitsplan von', S.plan.quelle], [],
      [w('Entwurf. Bestellcodes und Familien sind Vorschläge und mit dem Skill walter-werkzeug-pruefen auf walter-tools.com zu bestätigen. SAP-Nummern werden nicht geraten und bleiben leer. Schnittdaten kommen aus Walter GPS (Skill walter-gps-schnittdaten).')],
      [w('Kundendaten: Diese Datei enthält keine Angaben aus dem Schriftfeld und keine Kopfdaten der STEP-Datei.')]];
    return FS.xlsx([
      { name: 'Tabelle1', cols: [3, 8, 12, 6, 15, 3, 62, 30, 46], freeze: 2, rows: t1 },
      { name: 'Arbeitsplan', cols: [6, 8, 38, 40, 6, 6, 46, 40], freeze: 1, rows: ap },
      { name: 'Schnittdaten', cols: [6, 40, 20, 30, 14, 6, 7, 5, 7, 6, 6, 8, 8, 7, 10, 6, 9, 10, 22, 40, 20], freeze: 1, rows: sd },
      { name: 'Features', cols: [9, 16, 46, 6, 9, 8, 16, 11, 14, 10, 7, 60], freeze: 1, rows: ft },
      { name: 'Prüfung STEP', cols: [20, 44, 14, 60, 50], freeze: 1, rows: pr },
      { name: 'Gegenprüfung', cols: [16, 12, 12, 46, 62, 44], freeze: 1, rows: gp },
      { name: 'Info', cols: [24, 90], rows: info },
    ]);
  };

  FS.pruefungLokal = function (M, step) {
    const np = [], ok = [], offen = [];
    M.forEach(m => { const f = m.typ + ' ' + m.bez + (m.n > 1 ? ` (${m.n}x)` : '');
      if (m.status === 'warn') np.push({ feature: f, quelle: m.inZ && m.inS ? 'Zeichnung/STEP' : m.inS ? 'STEP' : 'Zeichnung', befund: m.hinweis.join('; '), vorschlag: 'mit Zeichnung und Modell klären' });
      else if (m.status === 'ok') ok.push(f + (m.inZ && m.inS ? ' – in Zeichnung und STEP gleich' : '')); });
    if (!step) offen.push('Kein STEP geladen: Anzahl und Tiefen sind nur aus den Maßtexten gelesen.');
    else if (step.kreuz) offen.push(`${step.kreuz} Kreuzbohrung(en): Entgraten im Ablauf vorsehen.`);
    return { nicht_passend: np, stimmig: ok, offen };
  };

  /* ---- Vorgaben des Anwenders für Claude: Felder, fehlende Angaben, Text für den Auftrag ---- */
  FS.OFFEN = 'nicht angegeben – Claude entscheidet';
  FS.VORGABEN = [
    { k: 'rohteil', l: 'Rohteil', o: ['Stange / Vollmaterial', 'Sägeabschnitt', 'Schmiedeteil', 'Gussteil', 'Brennteil / Platte', 'vorbearbeitet'], frag: 1 },
    { k: 'rohmass', l: 'Rohmaß / Aufmaß', ph: 'z. B. Ø125 x 25, 3 mm Aufmaß je Seite' },
    { k: 'spannAnz', l: 'Anzahl Spannungen', o: ['1', '2', '3', '4 oder mehr'], frag: 1 },
    { k: 'spannmittel', l: 'Spannmittel', ph: 'z. B. Dreibackenfutter, Schraubstock' },
    { k: 'spannAuf', l: 'Aufteilung der Spannungen', ph: 'z. B. OP10 Außenkontur und Vorderseite, OP20 Rückseite und Bohrbild', frag: 1, breit: 1 },
    { k: 'sonder', l: 'Sonderwerkzeuge', o: ['nein, nur Katalogwerkzeuge', 'nur wenn absolut nötig', 'ja, wenn es Zeit oder Werkzeuge spart'], frag: 1 },
    { k: 'maschine', l: 'Maschine / Aufnahme', ph: 'z. B. Mazak Integrex, HSK-A100', frag: 1 },
    { k: 'stueck', l: 'Stückzahl / Losgröße', ph: 'z. B. 500 Stk. im Jahr, Lose zu 50', frag: 1 },
    { k: 'ziel', l: 'Ziel der Auslegung', o: ['kürzeste Bearbeitungszeit', 'niedrige Werkzeugkosten', 'höchste Prozesssicherheit', 'möglichst wenige Werkzeuge'], frag: 1 },
    { k: 'kuehlung', l: 'Kühlung', o: ['Emulsion mit Innenkühlung', 'Emulsion nur außen', 'MMS', 'trocken'], frag: 1 },
    { k: 'gewinde', l: 'Gewinde herstellen', o: ['fräsen', 'bohren', 'formen'], frag: 1 },
    { k: 'schwerpunkt', l: 'Schwerpunkte bei Toleranz und Oberfläche', ph: 'z. B. Ø30 H7 und Ra 0,8 sind kritisch', breit: 1 },
    { k: 'frei', l: 'Weitere Anmerkungen', lang: 1, breit: 1, ph: 'Alles, was Claude sonst wissen soll. Bitte keine Kundendaten.' },
  ];
  FS.vorgabeWert = (S, k) => String(k === 'maschine' ? (S.maschine || '') : ((S.vorgaben || {})[k] || '')).trim();
  FS.vorgabenFehlt = S => FS.VORGABEN.filter(f => f.frag && !FS.vorgabeWert(S, f.k));
  FS.vorgabenDaten = function (S) { const o = {}; FS.VORGABEN.forEach(f => { const v = FS.vorgabeWert(S, f.k); if (v || !f.lang) o[f.l] = v || FS.OFFEN; }); return o; };
  FS.vorgabenText = function (S) {
    const d = FS.vorgabenDaten(S), offen = Object.values(d).filter(v => v === FS.OFFEN).length;
    return `VORGABEN DES ANWENDERS (verbindlich, sie gehen vor den Standardregeln in diesem Auftrag):
${Object.keys(d).map(k => '- ' + k + ': ' + d[k].replace(/\s*\n\s*/g, ' / ')).join('\n')}
${offen ? `Wo „${FS.OFFEN}“ steht, entscheide selbst, was für Bauteil, Werkstoff und Fertigung am sinnvollsten ist. Frag nicht nach. Nenne jede dieser Entscheidungen mit kurzer Begründung unter "annahmen".` : 'Alle Vorgaben sind angegeben. Weichst du trotzdem von einer ab, begründe das unter "annahmen".'}
Sonderwerkzeuge: Bei „nein“ nur Katalogwerkzeuge einplanen und Features, die damit nicht gehen, unter "offen" nennen. Bei „nur wenn absolut nötig“ jedes Sonderwerkzeug im Feld "hinweis" begründen. Die Aufteilung der Spannungen und das Rohteil bestimmen die OPs und das Aufmaß (Schmiede- und Gussteile: Schruppen der Roh-Haut einplanen).`;
  };

  /* ---- Was an Claude geht: nur anonyme Daten ---- */
  FS.anonymDaten = function (S) {
    const st = S.step;
    return {
      werkstoff: S.werkstoff || 'unbekannt', zustand: S.zustand || '', iso_gruppe: S.iso || '', maschine: S.maschine || '', vorgaben: FS.vorgabenDaten(S),
      allgemeintoleranz: S.zinfo ? S.zinfo.allgemeintol : null, oberflaeche_allgemein: S.zinfo ? S.zinfo.oberflaecheAllg : null,
      features: S.merged.map(m => ({ typ: m.typ, feature: m.bez, anzahl: m.n || 1, passung: m.passung || undefined, toleranz: m.tol || undefined, oberflaeche: m.oberflaeche || undefined, achse: m.achse || undefined, in_zeichnung: !!m.inZ, in_step: !!m.inS, abgleich: m.hinweis.length ? m.hinweis.join('; ') : undefined })),
      step: st ? { rohteil: st.rohteil, abmessungen_mm: st.mass, kreuzbohrungen: st.kreuz,
        bohrungen: st.bohrungen.map(g => ({ d: g.d, anzahl: g.n, durch: g.durch, tiefe: g.durch ? undefined : g.tiefe, l_zu_d: g.ld, achse: g.achse, lochkreis: g.lk || undefined, senkungen: g.senk.length ? g.senk : undefined, kernloch_fuer: g.gewinde || undefined })),
        aussendurchmesser: st.aussen.map(a => ({ d: a.d, laenge: a.laenge, achse: a.achse })), taschen_absaetze: st.boeden.map(b => ({ art: b.art, l: b.l, b: b.b, tiefe: b.tiefe, eckradius: b.eckradius, anzahl: b.n, achse: b.achse })),
        fasen: st.fasen.map(f => ({ laenge: f.laenge, winkel: Math.round(f.winkel), d: f.dmax, innen: f.innen })), innenradien: [...new Set(st.radien.filter(r => r.innen).map(r => r.r))] } : null,
    };
  };
  FS.claudeAuftrag = function (S, mitBild) {
    return `Du bist Anwendungstechniker für Zerspanungswerkzeuge (Walter). Erstelle aus den Daten unten einen Bearbeitungsablauf mit Walter-Werkzeugliste und prüfe ihn gegen das STEP-Inventar.

${mitBild ? 'Im Anhang: die Bauteilzeichnung als Bild. Kundendaten sind geschwärzt; versuche nicht, sie zu erraten.' : 'Es ist kein Bild dabei, arbeite nur mit den Daten.'}
Die Daten wurden lokal aus Zeichnung (Maßtexte) und STEP (Zylinder, Böden, Fasen) gelesen. Die Texterkennung versteht die Zeichnung nicht: Korrigiere mit dem Bild, was falsch zugeordnet ist.

Arbeite genau und Schritt für Schritt. Zähle jede Bohrung einzeln nach, bevor du eine Anzahl schreibst. Übernimm Durchmesser, Tiefen und Anzahlen unverändert aus STEP und Zeichnung und runde nichts. Wo Zeichnung und STEP sich widersprechen oder etwas nicht sicher lesbar ist, rate nicht: schreibe es unter \"offen\" bzw. \"nicht_passend\". Prüfe vor dem Antworten selbst, ob jede Bohrung, Senkung, jedes Gewinde, jede Tasche und jedes Passmaß einen Arbeitsschritt mit Werkzeug hat und ob die Summe der Anzahlen je Durchmesser mit dem STEP übereinstimmt.

Vorgehen:
1. Bohrungsinventar aus dem STEP gegen die Zeichnung prüfen: Anzahl je Durchmesser, Tiefen, Senkungen. Gewinde stehen im STEP als Kern-Ø (6,8 = M8, 8,5 = M10, 10,2 = M12, 11,45 = G1/4 …). Sehr flache Zylinder (≈0,5 mm) sind Planansenkungen. L/D > 30 als offene Frage markieren.
2. Toleranzen, Passungen (H7 …), Form/Lage und Oberflächen (Ra/Rz) suchen: das sind Kandidaten für Schlicht- oder Feinbearbeitung. Für jedes Passmaß muss ein Fertigwerkzeug im Ablauf stehen.
3. Ablauf in Aufspannungen (OP10, OP20 …) festlegen. Jede Bohrung, Senkung, jedes Gewinde und jede Tasche muss im Ablauf vorkommen.
4. Werkzeuge: nur Walter, Standard vor Sonder. Bewährte Familien: Bohren VHM DC160 Advance (Muster DC160-03-08.000A1-WJ30ET), Wendeplattenbohrer D4140, Fräsen VHM MD340 Supreme / MC230 Xill·tec / MC326 Supreme, Eckfräser Xtra·tec XT M5130, Gewindefräser TD610 / TC620, Gewindebohrer TD117, Reibahle F2171, Feinbohren B5115, Fasen MC500/MC501, Drehen Tiger·tec Gold (z. B. DCMT11T304-MP4 WPP20G). MC232 Perform ist ausgelaufen. Passbohrungen bis ca. 3xD vorbohren und zirkular fräsen, zu klein für Fräser: reiben.
5. Erfinde keine SAP-/Artikelnummern. Bestellcodes nur als Kandidat nennen; sie werden später auf walter-tools.com geprüft. Keine Schnittdaten angeben, die kommen aus Walter GPS.

${FS.vorgabenText(S)}

Antworte NUR mit einem JSON-Objekt in genau dieser Form (deutsch, keine Kommentare):
{"zusammenfassung":"2-3 Sätze",
 "annahmen":["was du selbst entschieden hast, weil es nicht angegeben war, mit Begründung"],
 "pruefung":{"nicht_passend":[{"feature":"","quelle":"Zeichnung|STEP","befund":"","vorschlag":""}],"stimmig":[""],"offen":[""]},
 "arbeitsplan":[{"nr":10,"op":"OP10","bearbeitung":"","feature":"","anzahl":1,"pos":10,"bemerkung":""}],
 "werkzeuge":[{"pos":10,"name":"sprechender Gruppenname, der sagt wo das Werkzeug arbeitet (OP10/OP20)","typ":"Bohren|Fräsen|Gewindefräsen|Gewindebohren|Reiben|Feinbohren|Drehen|Fasen","aufgabe":"GPS-Aufgabe, z. B. Eckfräsen, Planfräsen, Tasche","art":"VHM|WSP","familie":"","bestellcode":"Kandidat oder leer","dc":0,"z":0,"tiefe":0,"ap":null,"ae":null,"gewinde":null,"komponenten":[{"bezeichnung":"","stk":1}],"sonder":false,"hinweis":""}]}
Pos. in Zehnerschritten (10, 20 …). Jede Zeile im Arbeitsplan verweist mit "pos" auf ein Werkzeug.

DATEN:
${JSON.stringify(FS.anonymDaten(S))}`;
  };
  FS.claudeAntwort = function (j) {
    if (typeof j === 'string') { const s = j.indexOf('{'), e = j.lastIndexOf('}'); if (s < 0 || e < 0) throw new Error('In der Antwort steht kein JSON-Block.'); try { j = JSON.parse(j.slice(s, e + 1)); } catch (x) { throw new Error('Der JSON-Block ist unvollständig oder beschädigt.'); } }
    if (!j || !Array.isArray(j.werkzeuge) || !j.werkzeuge.length) throw new Error('Die Antwort enthält keine Werkzeugliste.');
    const zahl = v => (typeof v === 'number' && Number.isFinite(v) && v !== 0) ? v : (typeof v === 'string' && FS.num(v) ? FS.num(v) : null), txt = v => v == null ? '' : String(v);
    const W = j.werkzeuge.map((w, i) => ({ pos: zahl(w.pos) || (i + 1) * 10, name: txt(w.name) || 'Werkzeug ' + (i + 1), typ: txt(w.typ), aufgabe: txt(w.aufgabe), art: txt(w.art), familie: txt(w.familie), bestellcode: txt(w.bestellcode), dc: zahl(w.dc), z: zahl(w.z), tiefe: zahl(w.tiefe), ap: zahl(w.ap), ae: zahl(w.ae), gewinde: w.gewinde ? txt(w.gewinde) : null, sonder: !!w.sonder, hinweis: txt(w.hinweis), sap: '', gps: null, quelle: 'Claude',
      komponenten: (Array.isArray(w.komponenten) ? w.komponenten : []).map(k => ({ bezeichnung: txt(k.bezeichnung || k.name), stk: zahl(k.stk) || 1, sap: '' })).filter(k => k.bezeichnung) }));
    const P = (Array.isArray(j.arbeitsplan) ? j.arbeitsplan : []).map((p, i) => ({ nr: zahl(p.nr) || (i + 1) * 10, op: txt(p.op), bearbeitung: txt(p.bearbeitung), feature: txt(p.feature), anzahl: zahl(p.anzahl), pos: zahl(p.pos != null ? p.pos : p.werkzeug_pos), bemerkung: txt(p.bemerkung) }));
    const pr = j.pruefung || {}, arr = a => Array.isArray(a) ? a : [];
    return { zusammenfassung: txt(j.zusammenfassung), annahmen: arr(j.annahmen).map(txt).filter(Boolean), plan: { werkzeuge: W, arbeitsplan: P, quelle: 'Claude (aus geschwärzter Zeichnung und anonymen Daten)' },
      pruefung: { nicht_passend: arr(pr.nicht_passend).map(x => typeof x === 'string' ? { feature: x } : { feature: txt(x.feature), quelle: txt(x.quelle), befund: txt(x.befund), vorschlag: txt(x.vorschlag) }), stimmig: arr(pr.stimmig).map(txt), offen: arr(pr.offen).map(txt) } };
  };

  /* ---- Übergaben an Claude am Windows-PC (dort laufen die Skills mit Browser, Excel und PowerPoint) ---- */
  FS.gpsAuftrag = function (S) {
    const zeilen = S.plan.werkzeuge.map(w => [w.pos, w.name, w.bestellcode || w.familie || '', w.aufgabe || w.typ || '', w.art || '', w.dc != null ? de(w.dc) : '', w.z || '', w.tiefe != null ? de(w.tiefe) : '', w.ap != null ? de(w.ap) : '', w.ae != null ? de(w.ae) : '', w.gewinde || ''].join('\t')).join('\n');
    return `Nutze den Skill walter-gps-schnittdaten im Serienbetrieb.

Werkstoff: ${S.werkstoff || 'bitte nachfragen'}${S.zustand ? ' (' + S.zustand + ')' : ''}${S.iso ? ', ISO ' + S.iso : ''}
${S.step ? 'Bauteil laut STEP: ' + S.step.rohteil + ' mm.\n' : ''}Anbei die Projekt-Excel (Tabelle1 im Aufbau der Walter-Projektliste, dazu die Blätter Arbeitsplan und Schnittdaten).

Aufgabe:
1. Bestellcodes zuerst mit dem Skill walter-werkzeug-pruefen bestätigen. Wo nur eine Familie oder ein Kandidat steht, das passende Katalogwerkzeug suchen und mir Abweichungen nennen. SAP-Nummern in Spalte C eintragen.
2. Für jede Pos. die Schnittdaten aus Walter GPS holen (Suche nach Bestellcode, Werkstoff wie oben, Aufgabe und Parameter aus der Liste). Runden und Katalogabgleich wie im Skill.
3. Werte in die Excel schreiben: Spalte I der Gruppenzeile in Tabelle1 („GPS (gerundet): vc … · fn …“) und das Blatt Schnittdaten (Skill walter-projektliste-excel).
4. Gibt es zu diesem Projekt schon eine Walter-PPT, dann schreibe die Werte gleich auch dort hinein: Skill walter-ppt-schnittdaten, Schnittdaten-Tabellen (Param./Wert: Dc, Z, vc, fz bzw. fn) auf allen T-Folien, als neue Version speichern. Frag mich einmal nach der Datei, falls du sie nicht findest. Gibt es noch keine PPT, diesen Punkt überspringen.
5. Gib mir am Ende zusätzlich diesen JSON-Block zurück, damit ich ihn in den Feature-Scanner einlesen kann. Schlüssel ist die Pos.:
{"10":{"bestellcode":"","dc":0,"z":0,"vc_gps":0,"f_gps":0,"vc":0,"f":0,"typ":"fn|fz|P","art":"VHM|WSP","ap":null,"ae":null,"kat":"","meldung":"","rw":false,"note":""}}

Werkzeugliste (Pos. | Name | Bestellcode/Familie | GPS-Aufgabe | Art | Dc | z | Tiefe | ap | ae | Gewinde):
${zeilen}`;
  };
  FS.gesamtAuftrag = function (S, mitBild, mitStep) {
    return `Starte den Gesamtablauf für dieses Bauteil und analysiere den gesamten Prozess. Arbeite gründlich und rate nichts.

Anbei: ${[mitBild ? 'die geschwärzte Zeichnung als PDF (nur Bilder, kein Text)' : '', mitStep ? 'das anonymisierte STEP-Modell' : '', 'der Excel-Entwurf aus dem Feature-Scanner (Tabelle1, Arbeitsplan, Schnittdaten, Features, Prüfung STEP, Gegenprüfung)'].filter(Boolean).join(', ')}.
Kunde, Bauteilname, Zeichnungs- und Projektnummer sind absichtlich entfernt. Frag nicht danach und suche nicht danach.

Nutze diese Skills in dieser Reihenfolge:
1. drehfraes-bearbeitungsplan: Bearbeitungsplan mit Walter-Werkzeugliste aus Zeichnung und STEP, Machbarkeit und Kollision prüfen. Der Regelentwurf unten ist nur der Startpunkt.
2. walter-werkzeug-pruefen: jede Bestellbezeichnung und jede SAP-Nummer auf walter-tools.com im Browser prüfen. Kandidaten durch das echte Katalogwerkzeug ersetzen. Nichts aus dem Gedächtnis, keine SAP-Nummer raten.
3. walter-werkzeuge-optimieren: den ganzen Prozess durchgehen, Sonderwerkzeuge erkennen, Werkzeuge zusammenlegen, wo es sicher geht.
4. bearbeitung-gegen-step-pruefen: die fertige Liste rückwärts gegen STEP und Zeichnung prüfen (fehlende Bearbeitungen, Durchmesser, Tiefen, Anzahl).
5. sandvik-fable-onlinehilfe: bei Unsicherheit, wiederholten Fehlern oder Sandvik-internen Fragen den Sandvik-Claude zu Rate ziehen. Dorthin nur die anonymen Daten aus diesem Auftrag geben, keine Kundendaten.
6. walter-projektliste-excel: das geprüfte Ergebnis in die Projekt-Excel eintragen.

Meine Vorgaben (Rohteil, Spannungen, Sonderwerkzeuge, Maschine …) stehen unten unter „VORGABEN DES ANWENDERS“ und sind verbindlich. Was dort nicht angegeben ist, entscheidest du selbst und nennst es am Ende als Annahme.

GPS-Schnittdaten, CutView und PPT gehören nicht zu diesem Auftrag. Die starte ich danach einzeln.
Nenne mir am Ende, was du auf walter-tools.com geprüft hast und was offen bleibt.

--- Datengrundlage und Antwortformat ---
${FS.claudeAuftrag(S, mitBild)}`;
  };
  /* ---- Neuer Claude-Chat: kurzer Starttext für claude.ai/new?q=…, der lange Auftrag reist als Datei und in der Zwischenablage mit ---- */
  FS.chatStart = function (S, dateien) {
    return `Feature-Scanner: neues Bauteil${S.werkstoff ? ', Werkstoff ' + S.werkstoff : ''}. Dieser Chat ist die Sammelstelle für dieses Bauteil.
Dieser Chat soll mit Opus und Denkaufwand „Hoch“ laufen. Bist du ein anderes Modell, sag mir das in der ersten Zeile, damit ich umstelle.

Bevor du anfängst: Bitte mich hier im Chat, dir diese Dateien anzuhängen, und warte, bis sie da sind:
${dateien.map(d => '- ' + d).join('\n')}
Die Zeichnung ist geschwärzt, das STEP-Modell anonymisiert, beide auf dem aktuellen Stand aus dem Feature-Scanner. Fehlt danach noch eine Datei, frag gezielt nach genau dieser. Sind alle schon an dieser Nachricht angehängt, frag nicht noch einmal.
Der vollständige Auftrag steht in Auftrag_Claude.txt. Lies ihn ganz, sag mir kurz, welche Dateien angekommen sind, und arbeite ihn dann ab.
Alle weiteren Schritte zu diesem Bauteil (GPS-Schnittdaten, CutView, PPT) schicke ich später in diesen Chat. Behalte dafür Werkzeugliste, Arbeitsplan, Annahmen und offene Punkte im Blick. Kundendaten sind absichtlich entfernt, frag nicht danach.`;
  };
  FS.chatUrl = text => 'https://claude.ai/new?q=' + encodeURIComponent(text);

  FS.KD_FELDER = [['kunde', '[KUNDE]'], ['teil', '[BAUTEIL]'], ['zng', '[ZEICHNUNGSNR]'], ['proj', '[PROJEKTNR]']];
  FS.pptAuftrag = function (S) {
    const kd = S.kd || {}, mit = !!kd.mit && FS.KD_FELDER.some(f => kd[f[0]]);
    const kopf = mit
      ? 'Kopfdaten für Titelfolie und Fußzeile: ' + [['Kunde', kd.kunde], ['Bauteil', kd.teil], ['Zeichnungs-Nr.', kd.zng], ['Projekt-Nr.', kd.proj]].filter(x => x[1]).map(x => x[0] + ' ' + x[1]).join(', ') + '.'
      : 'Kunde, Bauteilname, Zeichnungs- und Projektnummer kennst du nicht. Setze dafür überall genau diese Platzhalter ein: [KUNDE], [BAUTEIL], [ZEICHNUNGSNR], [PROJEKTNR]. Frag nicht danach und rate nichts, ich ersetze sie selbst in PowerPoint.';
    const de = FS.de, mitGps = S.plan.werkzeuge.filter(w => w.gps && w.gps.vc != null);
    const gps = mitGps.length
      ? `GPS-Schnittdaten liegen für ${mitGps.length} von ${S.plan.werkzeuge.length} Pos. vor. Trage sie mit dem Skill walter-ppt-schnittdaten in die Schnittdaten-Tabellen aller T-Folien ein (Pos. | Dc | Z | vc | f):\n` + mitGps.map(w => [w.pos, w.dc != null ? de(w.dc) : '', w.z || '', de(w.gps.vc, 0), w.gps.f != null ? de(w.gps.f, 4) + (w.gps.typ ? ' ' + w.gps.typ : '') : ''].join('\t')).join('\n') + (mitGps.length < S.plan.werkzeuge.length ? '\nBei den übrigen Pos. die Tabelle leer lassen und als offen nennen.' : '')
      : S.gpsBenutzt
        ? 'Der GPS-Lauf ist gemacht. Die Werte stehen in der Excel (Tabelle1 Spalte I und Blatt Schnittdaten). Trage sie mit dem Skill walter-ppt-schnittdaten in die Schnittdaten-Tabellen aller T-Folien ein.'
        : 'GPS-Schnittdaten gibt es noch nicht. Stehen in der Excel schon Werte (Spalte I, Blatt Schnittdaten), dann mit dem Skill walter-ppt-schnittdaten eintragen. Sonst die Schnittdaten-Tabellen leer lassen, nichts schätzen. Sie werden nach dem GPS-Lauf gefüllt.';
    return `Erstelle die Walter-Übersichts-PPT zu diesem Bauteil. Nutze die Skills walter-werkzeugplan-ppt, walter-ppt-schnittdaten und danach walter-ppt-praesentationsreif.

Anbei: die Projekt-Excel (Tabelle1 mit Pos., SAP, Stk., Gruppennummer, Name, GPS-Daten; dazu Arbeitsplan, Schnittdaten und Gegenprüfung) und die geschwärzte Bauteilzeichnung als PDF.
Werkstoff: ${S.werkstoff || 'siehe Excel'}${S.zustand ? ' (' + S.zustand + ')' : ''}${S.iso ? ', ISO ' + S.iso : ''}. ${S.plan.werkzeuge.length} Werkzeuggruppen, Pos. ${S.plan.werkzeuge.map(w => w.pos).join(', ')}.
${kopf}
${gps}

Bitte:
1. Als Vorlage meine letzte Projekt-PPT nehmen (frag mich nach dem Ordner, falls unklar) und als neue Version speichern, nichts überschreiben.
2. Je Pos. eine Folie „Pos xx / Kurztitel“ im Layout aus dem Skill: Produktbilder von walter-tools.com, Stückliste, Schnittdaten-Tabelle (Param./Wert: Dc, Z, vc, fz bzw. fn) nach dem Skill walter-ppt-schnittdaten mit den gerundeten Werten (aus CutView, sonst GPS wie oben), Kasten Bearbeitung/Aufspannung/Hinweis. GPS-Originale nur in die Notizen.
3. Zeichnungsausschnitt je Werkzeug aus der geschwärzten Zeichnung.
4. Werkzeugübersicht (Pos | Bearbeitung | Aufsp. | Werkzeug) und am Ende den Fehlercheck aus walter-ppt-praesentationsreif.
5. Offene Punkte aus den Blättern „Prüfung STEP“ und „Gegenprüfung“ als Liste nennen.`;
  };
  FS.cutviewAuftrag = function (S) {
    const de = FS.de, W = S.plan.werkzeuge;
    const ops = S.plan.arbeitsplan.map(p => { const w = W.find(x => x.pos === p.pos) || {}; return [p.nr, p.op || '', p.anzahl != null ? p.anzahl : '', p.bearbeitung, w.typ || '', w.dc != null ? de(w.dc) : '', w.tiefe != null ? de(w.tiefe) : '', p.pos != null ? p.pos : '', p.bemerkung || ''].join('\t'); }).join('\n');
    const wz = W.map(w => { const g = w.gps || {}; return [w.pos, w.name, w.bestellcode || w.familie || '', w.typ || '', w.dc != null ? de(w.dc) : '', w.z || '', w.art || '', g.vc != null ? de(g.vc, 0) : '', g.f != null ? de(g.f, 4) + (g.typ ? ' ' + g.typ : '') : ''].join('\t'); }).join('\n');
    const offen = W.filter(w => !w.gps || w.gps.vc == null).length;
    return `Erstelle den Bearbeitungsablauf in CutView 5. Nutze den Skill cutview-ablauf.

Quelle ist diesmal nicht die PPT, sondern die angehängte Projekt-Excel: Blatt „Arbeitsplan“ (Seite/OP, Anzahl, Bearbeitung, Pos.), Blatt „Schnittdaten“ (Dc, z, Tiefe, vc, f je Pos.) und Tabelle1 (Bestellbezeichnungen, SAP).
Werkstoff: ${S.werkstoff || 'bitte nachfragen'}${S.zustand ? ' (' + S.zustand + ')' : ''}${S.iso ? ', ISO ' + S.iso : ''}.${S.step ? ' Rohteil laut STEP: ' + S.step.rohteil + ' mm.' : ''}${S.maschine ? ' Maschine: ' + S.maschine + '.' : ''}
${offen ? `Achtung: Bei ${offen} von ${W.length} Pos. fehlen noch GPS-Schnittdaten. Zuerst den GPS-Lauf machen oder mich fragen, ob CutView-Vorschläge genommen werden sollen.` : 'Schnittdaten: die gerundeten GPS-Werte aus der Liste verwenden.'}

Bitte:
1. Die Rückfragen aus dem Skill einmal gebündelt stellen (Schnittdaten, Entgraten einbeziehen, Annahmen eintragen).
2. Zuerst den Entwurf als Excel zeigen (Seite, Anzahl, Bearbeitung, CutView-Typ, D1, L/Tiefe, Wkzg, Hinweis), dann in CutView anlegen: Werkzeuge mit Bearb-ID, d, z_eff, Schneidstoff, vc, fz; danach den Arbeitsplan.
3. Anzahlen und Tiefen nicht ändern. Sie sind gegen Zeichnung und STEP geprüft (Blatt „Gegenprüfung“). Was dort als offen oder falsch steht, vor dem Eintragen mit mir klären.
4. Am Ende „Kontrollieren“ und die Zeitberechnung laufen lassen und mir Hauptzeit, Nebenzeit und Auffälligkeiten nennen.

Arbeitsplan (Nr. | OP | Anzahl | Bearbeitung | Typ | D | Tiefe | Pos. | Bemerkung):
${ops}

Werkzeuge (Pos. | Name | Bestellcode/Familie | Typ | Dc | z | Art | vc | f):
${wz}`;
  };
})();
