/* Weiterbearbeitung mit vorhandenem Stand: bestehender Chat, fertige Projekt-Excel, vorhandene PPT, CutView-Dateinummer,
   und Punkt D (bestehende Daten mit eigenen Anweisungen umarbeiten).
   Excel und PPT werden nur hier im Browser gelesen (Zahl der Pos., GPS-Werte, Folien, Begriffe zum Schwärzen). Sie gehen nirgends hin,
   anhängen muss sie der Anwender selbst. Dateinamen kommen nie in einen Auftrag, sie können Kunden- oder Projektnummern enthalten.
   Reine Funktionen ohne DOM. */
'use strict';
(function () {
  /* ---- Chat-Link: nur ein bestehender claude.ai-Chat oder -Projekt, kein „neuer Chat“ ---- */
  FS.chatLinkPruefen = function (roh) {
    let t = String(roh || '').trim(); if (!t) return '';
    if (/^claude\.ai\//i.test(t)) t = 'https://' + t;
    let u; try { u = new URL(t); } catch (e) { return ''; }
    if (u.protocol !== 'https:' || !/^(www\.)?claude\.ai$/i.test(u.hostname)) return '';
    if (!/^\/(chat|project|code)\/[A-Za-z0-9_-]{6,}/.test(u.pathname)) return '';
    return 'https://claude.ai' + u.pathname;
  };
  FS.bestand = S => S.best || {};
  FS.chatVerbunden = S => !!FS.chatLinkPruefen(FS.bestand(S).chat);
  /* Schritt 4 ist frei: Übergabe aus Schritt 3, oder ein bestehender Chat, oder eine fertige Excel */
  FS.weiterFrei = S => !!(S.uebergeben || FS.chatVerbunden(S) || FS.bestand(S).excel);
  FS.cvNummer = S => String(FS.bestand(S).cv || '').trim().replace(/\s+/g, ' ').slice(0, 60);

  /* ---- ZIP (xlsx, pptx) im Browser lesen: Inhaltsverzeichnis am Dateiende, Einträge mit deflate-raw entpacken ---- */
  FS.zipLesen = async function (buf) {
    const u = new Uint8Array(buf), dv = new DataView(u.buffer, u.byteOffset, u.byteLength), td = new TextDecoder();
    let e = -1; for (let i = u.length - 22; i >= Math.max(0, u.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('keine Office-Datei (ZIP nicht erkannt)');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const ein = {};
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const meth = dv.getUint16(p + 10, true), clen = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      ein[td.decode(u.subarray(p + 46, p + 46 + nl))] = { meth, clen, off }; p += 46 + nl + xl + cl;
    }
    const text = async name => {
      const x = ein[name]; if (!x) return '';
      const lo = x.off, start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), roh = u.subarray(start, start + x.clen);
      if (x.meth === 0) return td.decode(roh);
      if (x.meth !== 8) throw new Error('unbekannte Kompression');
      const st = new Blob([roh]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return td.decode(await new Response(st).arrayBuffer());
    };
    return { namen: Object.keys(ein), text };
  };
  const ent = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d)).replace(/&amp;/g, '&');
  const attr = (tag, a) => { const m = new RegExp('\\s' + a + '="([^"]*)"').exec(tag); return m ? ent(m[1]) : ''; };
  const spalte = ref => (/^[A-Z]+/.exec(ref) || [''])[0];
  const zeile = ref => +(/\d+$/.exec(ref) || [0])[0];
  /* Begriffe, die geschwärzt werden sollen, und Kundendaten aus dem PPT-Feld: kommen sie im Text vor? */
  FS.trefferIn = (text, begriffe) => { const t = String(text || '').toLowerCase(); return [...new Set((begriffe || []).map(x => String(x || '').trim()).filter(x => x.length > 2 && t.includes(x.toLowerCase())))]; };

  /* Projekt-Excel im Referenz-Aufbau: Tabelle1, Kopf Zeile 2, B Pos., C SAP, I GPS-Daten */
  FS.excelLesen = async function (buf, begriffe) {
    const z = await FS.zipLesen(buf);
    if (!z.namen.includes('xl/workbook.xml')) throw new Error('keine Excel-Arbeitsmappe');
    const wb = await z.text('xl/workbook.xml'), rels = await z.text('xl/_rels/workbook.xml.rels');
    const ziel = {}; (rels.match(/<Relationship\b[^>]*>/g) || []).forEach(r => { ziel[attr(r, 'Id')] = attr(r, 'Target'); });
    const blaetter = (wb.match(/<sheet\b[^>]*>/g) || []).map(t => { let f = ziel[attr(t, 'r:id')] || ''; f = f.replace(/^\/?xl\//, '').replace(/^\//, ''); return { name: attr(t, 'name'), datei: 'xl/' + f }; });
    const sst = []; { const x = await z.text('xl/sharedStrings.xml'); (x.match(/<si>[\s\S]*?<\/si>/g) || []).forEach(si => { sst.push(ent((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join(''))); }); }
    let alles = sst.join('\n'); const r = { blaetter: blaetter.map(b => b.name), pos: 0, gruppen: 0, gps: 0, referenz: false };
    const t1 = blaetter.find(b => /^tabelle\s*1$/i.test(b.name)) || blaetter[0];
    if (t1) {
      const xml = await z.text(t1.datei), z2 = {};
      (xml.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).forEach(c => {
        const ref = attr(c, 'r'), typ = attr(c, 't'); let v = (/<v>([\s\S]*?)<\/v>/.exec(c) || [])[1];
        if (v == null) { const is = /<is>([\s\S]*?)<\/is>/.exec(c); v = is ? is[1].replace(/<[^>]+>/g, '') : ''; }
        v = typ === 's' ? (sst[+v] || '') : ent(v); if (typ === 'inlineStr') alles += '\n' + v;
        (z2[zeile(ref)] = z2[zeile(ref)] || {})[spalte(ref)] = String(v).trim();
      });
      const kopf = z2[2] || {}; r.referenz = /pos/i.test(kopf.B || '') && /sap/i.test(kopf.C || '');
      Object.keys(z2).map(Number).filter(n => n > 2).forEach(n => {
        const zl = z2[n]; if (!zl.B || !/^\d+$/.test(zl.B)) return;
        r.pos++; if (zl.C === '5168847') r.gruppen++; if (zl.I) r.gps++;
      });
    }
    r.treffer = FS.trefferIn(alles, begriffe); return r;
  };
  /* Vorhandene PPT: Zahl der Folien, Platzhalter, Begriffe zum Schwärzen */
  FS.pptLesen = async function (buf, begriffe) {
    const z = await FS.zipLesen(buf), folien = z.namen.filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    if (!z.namen.includes('ppt/presentation.xml')) throw new Error('keine PowerPoint-Datei');
    let text = ''; for (const f of folien) text += '\n' + ((await z.text(f)).match(/<a:t>[\s\S]*?<\/a:t>/g) || []).map(t => ent(t.slice(5, -6))).join(' ');
    return { folien: folien.length, platzhalter: /\[KUNDE\]|\[BAUTEIL\]|\[ZEICHNUNGSNR\]|\[PROJEKTNR\]/.test(text), schnittdaten: /\bvc\b/i.test(text) && /\bf[zn]\b/i.test(text), treffer: FS.trefferIn(text, begriffe) };
  };

  /* ---- Texte für die Aufträge ---- */
  /* Kurzer Rahmen, wenn der Chat den Gesamtauftrag aus Schritt 3 nicht kennt */
  FS.rahmenKurz = function (S) {
    if (S.uebergeben) return '';
    return `RAHMEN (falls du ihn aus diesem Chat noch nicht kennst): Walter-Projekt zu einem Bauteil. Antworte auf Deutsch. Kunde, Bauteilname, Zeichnungs- und Projektnummer sind absichtlich entfernt, frag nicht danach und rate nichts. Nur Walter-Werkzeuge, Standard vor Sonder. SAP-Nummern und Bestellbezeichnungen nie aus dem Gedächtnis, sondern mit dem Skill walter-werkzeug-pruefen auf walter-tools.com bestätigen. Keine Schnittdaten aus dem Gedächtnis.\n`;
  };
  FS.excelQuelle = function (S) {
    const x = FS.bestand(S).excel;
    if (x) return `Grundlage ist die Projekt-Excel, die ich dir anhänge${x.pos ? ` (${x.pos} Pos.${x.gps ? (x.gruppen > x.gps ? `, GPS-Werte erst bei ${x.gps} von ${x.gruppen} Werkzeuggruppen` : ', mit GPS-Werten in Spalte I') : ''})` : ''}. Sie ist der aktuelle Stand und geht einer älteren Fassung in diesem Chat vor. Fehlt sie im Chat, frag mich einmal danach.`;
    return 'Grundlage ist die Projekt-Excel, die du in diesem Chat angelegt hast. Hast du sie nicht mehr, frag mich einmal danach.';
  };
  FS.gpsDa = S => !!(S.gpsBenutzt || (FS.bestand(S).excel && FS.bestand(S).excel.gps));
  FS.pptVorhanden = function (S) {
    const p = FS.bestand(S).ppt; if (!p) return '';
    return `Zu diesem Bauteil gibt es schon eine PPT${p.folien ? ' (' + p.folien + ' Folien)' : ''}, ich hänge sie dir an. Baue darauf auf statt neu anzufangen und speichere als neue Version (V+1), nichts überschreiben.`;
  };
  FS.cutviewVorhanden = function (S) {
    const n = FS.cvNummer(S); if (!n) return '';
    return `Es gibt schon eine CutView-Berechnung zu diesem Bauteil: Datei-Nr. ${n}. Sie liegt nur lokal an meinem PC in CutView 5. Öffne sie dort und arbeite darin weiter (Skill cutview-nachbearbeiten), statt eine neue anzulegen.`;
  };
  FS.vorhandenListe = function (S, mitNeu) {
    const b = FS.bestand(S), l = [];
    if (FS.chatVerbunden(S) || S.uebergeben) l.push('der bisherige Verlauf in diesem Chat');
    if (b.excel) l.push(`die Projekt-Excel (hänge ich an${b.excel.pos ? ', ' + b.excel.pos + ' Pos.' : ''})`); else if (S.uebergeben || FS.chatVerbunden(S)) l.push('die Projekt-Excel aus diesem Chat');
    if (b.ppt) l.push(`die PPT (hänge ich an${b.ppt.folien ? ', ' + b.ppt.folien + ' Folien' : ''})`);
    if (FS.cvNummer(S)) l.push(`die CutView-Berechnung Datei-Nr. ${FS.cvNummer(S)} (lokal an meinem PC)`);
    if (mitNeu) { const n = S.pdf ? S.pdf.pages.length : 0; if (n) l.push(`die geschwärzte Zeichnung im aktuellen Stand (Zeichnung_geschwaerzt.pdf, ${n} ${n === 1 ? 'Seite' : 'Seiten'}, hänge ich neu an)`); if (S.stepAnon) l.push('das STEP ohne Kundendaten im aktuellen Stand (Bauteil_anonym.step, hänge ich neu an)'); }
    return l;
  };

  /* ---- Punkt D: bestehende Daten mit eigenen Anweisungen umarbeiten ---- */
  FS.ZIELE_D = [['excel', 'Projekt-Excel'], ['ppt', 'PPT'], ['cv', 'CutView']];
  FS.umarbeitenAuftrag = function (S, D) {
    D = D || {}; const anw = String(D.text || '').trim(), ziele = FS.ZIELE_D.filter(z => (D.ziele || {})[z[0]]).map(z => z[1]), grund = FS.vorhandenListe(S, !!D.neu);
    return `Weiter umarbeiten. Ich gebe dir neue Anweisungen zum bestehenden Stand dieses Bauteils.
${FS.rahmenKurz(S)}
Grundlage:
${grund.length ? grund.map(x => '- ' + x).join('\n') : '- was in diesem Chat zu diesem Bauteil vorliegt'}
${D.neu ? 'Zeichnung und/oder STEP haben sich geändert. Vergleiche den neuen Stand mit dem bisherigen und nenne mir die Unterschiede (neue, weggefallene oder geänderte Features, Maße, Anzahlen), bevor du etwas umbaust.\n' : ''}
MEINE ANWEISUNGEN:
${anw || '(keine)'}

Bitte:
1. Sag mir in zwei, drei Sätzen, wie du die Anweisungen verstehst und was davon betroffen ist. Ist etwas wirklich unklar, frag einmal gebündelt nach, sonst setz es direkt um.
2. Anpassen: ${ziele.length ? ziele.join(', ') : 'was von den Anweisungen betroffen ist'}. Excel, PPT und CutView müssen danach zueinander passen (Pos., Werkzeuge, Anzahlen, Schnittdaten). Immer als neue Version speichern, nichts überschreiben.
3. Neue oder geänderte Werkzeuge mit walter-werkzeug-pruefen bestätigen, SAP-Nummern nie raten. Geänderte Werkzeuge brauchen neue GPS-Werte (walter-gps-schnittdaten), alte Werte nicht stehen lassen.${ziele.includes('PPT') ? ' In der PPT fehlende Positionen mit walter-ppt-positionen-nachtragen ergänzen.' : ''}${ziele.includes('CutView') ? ' In CutView mit cutview-nachbearbeiten ändern und neu rechnen.' : ''}
4. Zum Schluss eine kurze Liste: was geändert wurde, wo (Datei, Blatt, Folie, Pos.) und was offen bleibt. Danach anbieten, was noch fehlt.
${FS.cutviewVorhanden(S) && ziele.includes('CutView') ? '\n' + FS.cutviewVorhanden(S) : ''}${FS.bestand(S).ppt && ziele.includes('PPT') ? '\n' + FS.pptVorhanden(S) : ''}`.replace(/\n{3,}/g, '\n\n');
  };
})();
