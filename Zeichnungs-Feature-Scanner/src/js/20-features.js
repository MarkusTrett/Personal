/* Maßtexte der Zeichnung lesen: Textstücke zu Phrasen fügen, Features erkennen, Kundendaten finden.
   Reine Funktionen ohne DOM – laufen auch unter Node (siehe werkzeug/test.js). */
'use strict';
(function () {
  const num = FS.num, de = FS.de;
  const Z = '(\\d+(?:[.,]\\d+)?)';                         // Zahl mit Komma oder Punkt
  const TIEF = '(?:↧|\\bT(?=\\s?\\d)|tief|Tiefe)\\s?';      // ↧12, T12, tief 12
  const GDT = '⊥∥⌖◎⌭⏥○⌒⌓↗⌰⌯∠⏤';
  const PASS = '(?:[A-HJKMNPRSUXZ]|JS|ZA|ZB|ZC|CD|EF|FG|[a-hjkmnprsuxz]|js|za|zb|zc|cd|ef|fg)';

  /* ---- 1. Textstücke (pdf.js) zu Phrasen verbinden ----
     item: {str, x, y, w, h, ang}  x/y = Anfang der Grundlinie in Seitenpunkten (Ursprung oben links) */
  FS.phrasen = function (items, page) {
    const its = items.filter(i => i.str && i.str.trim()).map(i => {
      const a = i.ang * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a);
      return Object.assign({}, i, { ak: Math.round(i.ang / 5) * 5, along: i.x * ux + i.y * uy, perp: -i.x * uy + i.y * ux });
    });
    its.sort((a, b) => a.ak - b.ak || a.perp - b.perp || a.along - b.along);
    const used = new Array(its.length).fill(false), out = [];
    for (let i = 0; i < its.length; i++) {
      if (used[i]) continue; used[i] = true;
      const grp = [its[i]]; let last = its[i], more = true;
      while (more) {
        more = false; let best = -1, bg = 1e9;
        for (let j = 0; j < its.length; j++) {
          if (used[j] || its[j].ak !== last.ak) continue;
          const h = Math.max(last.h, its[j].h);
          if (Math.abs(its[j].perp - last.perp) > 0.45 * h) continue;
          if (Math.min(last.h, its[j].h) / h < 0.6) continue;         // deutlich andere Schriftgröße: eigenes Feld
          const gap = its[j].along - (last.along + last.w);
          if (gap > -0.6 * h && gap < 1.5 * h && gap < bg) { bg = gap; best = j; }
        }
        if (best >= 0) { used[best] = true; const n = its[best]; n._gap = bg; grp.push(n); last = n; more = true; }
      }
      let text = '';
      grp.forEach((g, k) => { if (k && g._gap > 0.18 * g.h && !/\s$/.test(text) && !/^\s/.test(g.str)) text += ' '; text += g.str; });
      const xs = [], ys = [];
      grp.forEach(g => { const a = g.ang * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), px = uy, py = -ux;   // p = „oben“
        [[0, -0.28], [g.w, -0.28], [0, 1], [g.w, 1]].forEach(([s, t]) => { xs.push(g.x + ux * s + px * g.h * t); ys.push(g.y + uy * s + py * g.h * t); }); });
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      out.push({ text: text.replace(/\s+/g, ' ').trim(), page, ang: grp[0].ak, h: grp[0].h, x: x0, y: y0, w: Math.max(...xs) - x0, hgt: Math.max(...ys) - y0 });
    }
    // Form-/Lagetoleranz-Rahmen: Symbol + Wert + Bezug stehen in getrennten Kästchen → zusammenziehen
    const sym = new RegExp('^[' + GDT + ']$');
    out.forEach(p => {
      if (!sym.test(p.text) || p.ang !== 0) return;
      const rechts = out.filter(q => q !== p && !q._weg && q.ang === 0 && Math.abs((q.y + q.hgt / 2) - (p.y + p.hgt / 2)) < 0.6 * p.h && q.x > p.x && q.x - (p.x + p.w) < 14 * p.h && /^(Ø\s?)?[\d.,]+$|^[A-Z]$/.test(q.text)).sort((a, b) => a.x - b.x).slice(0, 3);
      rechts.forEach(q => { p.text += ' ' + q.text; p.w = q.x + q.w - p.x; q._weg = true; });
    });
    return out.filter(p => !p._weg);
  };

  /* ---- 2. Eine Phrase in Features zerlegen ---- */
  FS.phraseLesen = function (roh) {
    let t = roh.replace(/[⌀∅ø]/g, 'Ø').replace(/[×✕]/g, 'x').replace(/\s+/g, ' ').trim();
    const f = [];
    const weg = (m) => { t = t.slice(0, m.index) + ' '.repeat(m[0].length) + t.slice(m.index + m[0].length); };
    const such = (re, fn) => { let m, g = new RegExp(re, 'g' + (re.flags || '').replace('g', '')); const ms = []; while ((m = g.exec(t))) ms.push(m); ms.forEach(m => { if (fn(m) !== false) weg(m); }); };
    const tiefeNach = pos => { const m = new RegExp(TIEF + Z).exec(t.slice(pos)); return m ? num(m[1]) : null; };

    // Hinweise auf Normteile sind keine Bearbeitung (z. B. „für Zylinderschrauben ISO 4762 - M6“)
    if (/\b(ISO\s?4762|DIN\s?912|DIN\s?7991|ISO\s?10642|Schrauben?)\b/i.test(t) && !/^\d+\s?x/.test(t)) return [{ typ: 'Hinweis', text: t }];

    let n = null; const mc = /^(\d+)\s?x\s?(?=Ø|M\s?\d|G\s?\d|Senk|⌴|⌵|Tr\s?\d|Bohr|Gew)/i.exec(t);
    if (mc) { n = parseInt(mc[1], 10); weg(mc); }

    such(/\bISO\s?2768\s?-?\s?([fmcv][HKL]?)\b|\bDIN\s?7168\s?-?\s?(\w+)?/i, m => { f.push({ typ: 'Allgemeintoleranz', text: m[0].replace(/\s+/g, ' ') }); });
    such(/\bWerkstoff\s*:?\s*([^,;]+)|\b([0-3]\.\d{4})\b/i, m => { f.push({ typ: 'Werkstoff', text: (m[1] || m[2]).trim() }); });

    // Gewinde
    such(new RegExp('\\bM\\s?' + Z + '(?:\\s?x\\s?' + Z + '(?!\\s?°))?(?:\\s?-\\s?(\\d[A-Hg-h](?:\\d[A-Hg-h])?))?(\\s?LH)?'), m => {
      const d = num(m[1]); if (d < 1 || d > 300) return false;
      f.push({ typ: 'Gewinde', d, steigung: num(m[2]), tolklasse: m[3] || null, tiefe: tiefeNach(m.index + m[0].length), text: 'M' + de(d) + (m[2] ? 'x' + de(num(m[2])) : '') + (m[3] ? '-' + m[3] : '') + (m[4] ? ' LH' : '') });
    });
    such(/\b(G|Rp|Rc|R)\s?(\d+\s\d+\/\d+|\d+\/\d+|\d+)(?:"|\s?Zoll)?(?=\s|$|,|;|-)/, m => {
      if (m[1] === 'R' && !/\//.test(m[2])) return false;
      f.push({ typ: 'Gewinde', rohr: true, tiefe: tiefeNach(m.index + m[0].length), text: m[1] + m[2].replace(/\s/g, ' ') });
    });
    such(/\b(\d+\/\d+|\d+)\s?-\s?(\d+)\s?(UNC|UNF|UNEF|NPTF?)\b/, m => { f.push({ typ: 'Gewinde', zoll: true, tiefe: tiefeNach(m.index + m[0].length), text: m[1] + '-' + m[2] + ' ' + m[3] }); });

    // Senkungen
    such(new RegExp('(?:⌴|Flachsenkung|Zylindersenkung|Ansenkung|Senkung)\\s?Ø?\\s?' + Z + '(?:[^\\d]{0,6}?' + TIEF + Z + ')?', 'i'), m => {
      f.push({ typ: 'Senkung', d: num(m[1]), tiefe: num(m[2]), text: 'Senkung Ø' + de(num(m[1])) + (m[2] ? ' T' + de(num(m[2])) : '') });
    });
    such(new RegExp('(?:⌵|Kegelsenkung)\\s?Ø?\\s?' + Z + '\\s?x?\\s?(\\d+)\\s?°', 'i'), m => { f.push({ typ: 'Kegelsenkung', d: num(m[1]), winkel: num(m[2]), text: 'Kegelsenkung Ø' + de(num(m[1])) + ' x ' + m[2] + '°' }); });

    // Taschen, Nuten
    such(new RegExp('\\b(Tasche|Nut|Langloch|Passfedernut|Freimachung)\\s?' + Z + '\\s?x\\s?' + Z + '(?:[^\\d]{0,6}?' + TIEF + Z + ')?', 'i'), m => {
      f.push({ typ: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(), b: num(m[2]), l: num(m[3]), tiefe: num(m[4]), text: m[1] + ' ' + de(num(m[2])) + 'x' + de(num(m[3])) + (m[4] ? ' T' + de(num(m[4])) : '') });
    });
    such(new RegExp(Z + '\\s?x\\s?(\\d+)\\s?°'), m => { f.push({ typ: 'Fase', b: num(m[1]), winkel: num(m[2]), text: de(num(m[1])) + 'x' + m[2] + '°' }); });
    such(new RegExp('\\b(Ra|Rz|Rmax|Rt)\\s?' + Z), m => { f.push({ typ: 'Oberfläche', kenn: m[1], wert: num(m[2]), text: m[1] + ' ' + de(num(m[2])) }); });

    // Durchmesser
    const TOL = '(±\\s?' + Z + '|[+-]\\s?' + Z + '\\s?\\/?\\s?[+-]\\s?' + Z + ')';
    such(new RegExp('(LK\\s?|Lochkreis\\s?|Kernloch\\s?|Kernbohrung\\s?)?Ø\\s?' + Z + '(?:\\s?(' + PASS + '\\d{1,2})(?![\\d,.]))?(?:\\s?' + TOL + ')?'), m => {
      const d = num(m[2]), nach = t.slice(m.index + m[0].length), tol = m[4] ? m[4].replace(/\s/g, '') : null;
      const durch = /^\s?(durch|durchg|thru)/i.test(nach), tm = new RegExp('^\\s?' + TIEF + Z).exec(nach), tiefe = tm ? num(tm[1]) : null;
      const base = { d, passung: m[3] || null, tol, durch, tiefe };
      if (m[1] && /^L/i.test(m[1])) f.push(Object.assign(base, { typ: 'Lochkreis', text: 'LK Ø' + de(d) + (tol ? ' ' + tol : '') }));
      else if (m[1]) f.push(Object.assign(base, { typ: 'Kernloch', text: 'Kernloch Ø' + de(d) + (tiefe ? ' T' + de(tiefe) : '') }));
      else {
        const innen = m[3] && /^[A-Z]/.test(m[3]);
        const typ = innen ? 'Passbohrung' : (m[3] ? 'Passmaß außen' : ((durch || tiefe != null || n) ? 'Bohrung' : 'Durchmesser'));
        f.push(Object.assign(base, { typ, text: 'Ø' + de(d) + (m[3] ? ' ' + m[3] : '') + (tol ? ' ' + tol : '') + (durch ? ' durch' : '') + (tiefe ? ' T' + de(tiefe) : '') }));
      }
    });
    such(new RegExp('\\bR\\s?' + Z + '(?![\\d/])'), m => { f.push({ typ: 'Radius', r: num(m[1]), text: 'R' + de(num(m[1])) }); });
    such(new RegExp('(?:^|\\s)' + Z + '\\s?(?:' + TOL + '|(' + PASS + '\\d{1,2})(?![\\d,.]))(?=\\s|$)'), m => {
      const tol = m[2] ? m[2].replace(/\s/g, '') : null;
      f.push({ typ: tol ? 'Toleriertes Maß' : 'Passmaß', mass: num(m[1]), tol, passung: m[6] || null, text: de(num(m[1])) + ' ' + (tol || m[6]) });
    });
    const g = new RegExp('([' + GDT + '])\\s?(Ø\\s?)?' + Z + '(?:\\s([A-Z](?:\\s[A-Z])*))?').exec(t);
    if (g) f.push({ typ: 'Form/Lage', wert: num(g[3]), text: g[1] + ' ' + (g[2] ? 'Ø' : '') + de(num(g[3])) + (g[4] ? ' ' + g[4] : '') });

    const haupt = f.find(x => ['Gewinde', 'Bohrung', 'Passbohrung', 'Senkung', 'Kegelsenkung', 'Kernloch'].includes(x.typ));
    if (n && haupt) haupt.n = n;
    return f;
  };

  /* ---- 3. Alle Phrasen einer Zeichnung auswerten ---- */
  const HAUPT = ['Gewinde', 'Bohrung', 'Passbohrung', 'Senkung', 'Kegelsenkung', 'Kernloch', 'Tasche', 'Nut', 'Langloch', 'Passfedernut', 'Freimachung', 'Passmaß außen', 'Durchmesser', 'Fase', 'Radius', 'Toleriertes Maß', 'Passmaß', 'Form/Lage', 'Lochkreis'];
  FS.zeichnungLesen = function (phrasen) {
    const feats = [], info = { werkstoff: null, allgemeintol: null, oberflaecheAllg: null };
    let id = 1;
    phrasen.forEach(p => { p.feats = FS.phraseLesen(p.text); p.istMass = p.feats.some(x => HAUPT.includes(x.typ) || x.typ === 'Oberfläche'); });
    // Mehrzeilige Maßeinträge: Zeile direkt darunter gehört zum selben Eintrag (Anzahl, Kernloch, Lochkreis)
    const wag = phrasen.filter(p => p.ang === 0).sort((a, b) => a.y - b.y);
    wag.forEach(p => { p.kopf = wag.find(q => q !== p && q.page === p.page && q.istMass && Math.abs(q.x - p.x) < 1.2 * p.h && p.y - q.y > 0.3 * p.h && p.y - q.y < 2.1 * Math.max(p.h, q.h)) || null; });
    const wurzel = p => { let k = p, i = 0; while (k.kopf && i++ < 6) k = k.kopf; return k; };
    phrasen.forEach(p => {
      const ra = p.feats.find(x => x.typ === 'Oberfläche');
      p.feats.forEach(x => {
        if (x.typ === 'Werkstoff') { if (!info.werkstoff || x.text.length > info.werkstoff.length) info.werkstoff = x.text; return; }
        if (x.typ === 'Allgemeintoleranz') { info.allgemeintol = x.text; return; }
        if (x.typ === 'Hinweis') return;
        if (x.typ === 'Oberfläche') {
          const mass = p.feats.find(y => HAUPT.includes(y.typ));
          if (mass) return;                                   // hängt am Maß in derselben Phrase
          if (/allgemein|allg\./i.test(p.text)) { info.oberflaecheAllg = x.text; return; }
        }
        const w = wurzel(p), kopfFeat = w !== p ? w.feats.find(y => y.n) : null;
        const o = Object.assign({ id: 'Z' + id++, quelle: 'Zeichnung', seite: p.page, roh: p.text, box: { x: p.x, y: p.y, w: p.w, h: p.hgt } }, x);
        if (!o.n && kopfFeat && ['Senkung', 'Kegelsenkung', 'Kernloch', 'Gewinde', 'Bohrung', 'Passbohrung'].includes(o.typ)) o.n = kopfFeat.n;
        if (ra && HAUPT.includes(x.typ) && x === p.feats.find(y => HAUPT.includes(y.typ))) o.oberflaeche = ra.text;
        o._p = p; feats.push(o);
      });
    });
    // Kernloch an das Gewinde desselben Eintrags hängen, Lochkreis an die Bohrung
    feats.slice().forEach(k => {
      if (k.typ !== 'Kernloch' && k.typ !== 'Lochkreis') return;
      const w = wurzel(k._p);
      const ziel = feats.find(g => g !== k && wurzel(g._p) === w && (k.typ === 'Kernloch' ? g.typ === 'Gewinde' : ['Bohrung', 'Passbohrung', 'Gewinde'].includes(g.typ)));
      if (!ziel) return;
      if (k.typ === 'Kernloch') { ziel.kern = k.d; ziel.kerntiefe = k.tiefe; } else { ziel.lk = k.d; ziel.lkTol = k.tol; }
      feats.splice(feats.indexOf(k), 1);
    });
    feats.forEach(x => { delete x._p; if (!x.n && ['Gewinde', 'Bohrung', 'Passbohrung', 'Senkung', 'Kegelsenkung', 'Kernloch'].includes(x.typ)) x.n = 1; });
    return { feats, info };
  };

  /* ---- 4. Kundendaten in den Phrasen finden (Vorschläge zum Schwärzen) ---- */
  const FIRMA = /\b(GmbH(\s?&\s?Co\.?\s?KG)?|AG|KG|OHG|GbR|SE|UG|e\.\s?K\.|Inc\.?|Ltd\.?|LLC|Corp\.?|S\.?A\.?S?|S\.?r\.?l\.?|B\.?V\.?|S\.?p\.?A\.?|d\.o\.o\.|s\.r\.o\.|Kft\.?)(?=$|[\s,.;)])/;
  const STARK = [
    [FIRMA, 'Firma'],
    [/[\w.+-]+@[\w-]+\.[\w.-]+/, 'E-Mail'],
    [/\b(www\.|https?:\/\/)\S+/i, 'Internetadresse'],
    [/\b(Tel|Fax|Fon|Phone|Mobil|Mob)\b\.?:?\s?\+?[\d\s()\/-]{6,}|\+\d{2}[\s\d()\/-]{7,}/i, 'Telefon'],
    [/[A-Za-zÄÖÜäöüß.-]+(stra(ß|ss)e|str\.|weg|platz|gasse|allee|ring)\s?\d+/i, 'Adresse'],
    [/\b(D-|A-|CH-)?\d{4,5}\s[A-ZÄÖÜ][a-zäöüß]+(?!\s?[xØ])/, 'Ort'],
    [/Schutzvermerk|Urheberrecht|Copyright|©|Weitergabe|Eigentum|proprietary|confidential/i, 'Schutzvermerk'],
  ];
  const LABEL = /^(Kunde|Kunden-?\s?Nr\.?|Auftraggeber|Firma|Besteller|Lieferant|Hersteller|Zeichnungs-?\s?(Nr\.?|nummer)|Zeichn\.?-?\s?Nr\.?|Zng\.?-?\s?Nr\.?|Dok(ument)?\.?-?\s?Nr\.?|Sach-?\s?(Nr\.?|nummer)|Teile?-?\s?(Nr\.?|nummer)|Artikel-?\s?(Nr\.?|nummer)|Ident-?\s?(Nr\.?|nummer)|Material-?\s?(Nr\.?|nummer)|Projekt(-?\s?Nr\.?)?|Auftrag(s-?\s?Nr\.?)?|Kommission|Gezeichnet|Gez\.?|Geprüft|Gepr\.?|Bearb(eiter|eitet|\.)?|Erstellt|Ersteller|Freigegeben|Freigabe|Genehmigt|Norm(gepr(üft|\.))?|Konstrukteur|Name|Datum|Benennung|Bezeichnung|Titel|Änderung|Index|Rev(ision)?\.?|Drawn(\sby)?|Checked(\sby)?|Approved(\sby)?|Customer|Company|Drawing\s?(No\.?|number)|Dwg\.?\s?No\.?|Part\s?(No\.?|number)|Title|Date|Designed(\sby)?)\s?:?\s*(.*)$/i;
  FS.kundendatenFinden = function (phrasen, begriffe) {
    const treffer = [], hat = new Set();
    const add = (p, grund) => { if (hat.has(p)) return; hat.add(p); treffer.push({ p, grund }); };
    const eigene = (begriffe || []).map(b => b.trim().toLowerCase()).filter(b => b.length > 1);
    phrasen.forEach(p => {
      const low = p.text.toLowerCase();
      if (eigene.some(b => low.includes(b))) { add(p, 'eigener Begriff'); return; }
      for (const [re, grund] of STARK) if (re.test(p.text)) { add(p, grund); return; }
      const m = LABEL.exec(p.text); if (!m) return;
      const wert = m[m.length - 1];
      if (wert && wert.trim().length > 1) { add(p, m[1]); return; }
      // Wert steht in einer eigenen Phrase: rechts auf derselben Zeile oder direkt darunter
      let best = null, bd = 1e9;
      phrasen.forEach(q => {
        if (q === p || q.page !== p.page || q.ang !== p.ang || LABEL.test(q.text)) return;
        const dy = q.y - p.y, dx = q.x - (p.x + p.w);
        let d = null;
        if (Math.abs((q.y + q.hgt / 2) - (p.y + p.hgt / 2)) < 0.7 * Math.max(p.h, q.h) && dx > -2 && dx < 170) d = dx;
        else if (dy > 0 && dy < Math.max(30, 5 * p.h) && q.x < p.x + Math.max(p.w, 40) && q.x + q.w > p.x - 2) d = dy * 2 + Math.abs(q.x - p.x);
        if (d != null && d < bd) { bd = d; best = q; }
      });
      if (best && !best.istMass) add(best, m[1]);
    });
    // Firmenname aus einem Treffer gewinnen und überall suchen (z. B. im Schutzvermerk oder Dateipfad)
    const namen = new Set();
    treffer.forEach(t => { const m = new RegExp('([A-ZÄÖÜ][\\wäöüß&.-]+)\\s' + FIRMA.source).exec(t.p.text); if (m && m[1].length > 3) namen.add(m[1].toLowerCase()); });
    phrasen.forEach(p => { const low = p.text.toLowerCase(); for (const n of namen) if (low.includes(n)) add(p, 'Firmenname'); });
    return treffer.filter(t => !(t.p.istMass && t.grund !== 'eigener Begriff' && !FIRMA.test(t.p.text)));
  };

  /* ---- 5. Werkstoff → ISO-Zerspanungsgruppe ---- */
  FS.isoGruppe = function (w) {
    const s = (w || '').toLowerCase();
    const m = /\b([0-3])\.(\d{4})\b/.exec(s);
    if (m) {
      const a = m[1], b = parseInt(m[2].slice(0, 2), 10);
      if (a === '0') return 'K';
      if (a === '1') return (b >= 40 && b <= 45) ? 'M' : (b === 47 || b === 48 ? 'S' : 'P');
      if (a === '2') return b >= 40 ? 'S' : 'N';
      if (a === '3') return b >= 70 ? 'S' : 'N';
    }
    if (/inconel|hastelloy|nimonic|waspaloy|ti\s?-?6?al|titan|ti6/.test(s)) return 'S';
    if (/x\d+cr|v2a|v4a|edelstahl|rostfrei|inox|aisi\s?3(0|1)\d|duplex/.test(s)) return 'M';
    if (/en-?gj|gg-?\d|ggg|gjl|gjs|guss(eisen)?/.test(s)) return 'K';
    if (/\bal|alu|en\s?aw|messing|bronze|kupfer|cu[zs]n|ms\d\d|pom|pa6|peek|kunststoff/.test(s)) return 'N';
    if (/hrc|gehärtet|hardox/.test(s)) return 'H';
    if (/\bc\d\d|\bck\d\d|\bst\s?\d\d|s[23]\d\d|crmo|mncr|nicr|16mn|stahl|\bcf\d\d|100cr6|e[23]\d\d/.test(s)) return 'P';
    return '';
  };
})();
