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
  /* Projektordner am PC: Laufwerk (C:\), UNC (\\server\) oder ~/ bzw. / */
  FS.ordnerPfad = S => { const o = String(FS.bestand(S).ordner || '').trim().replace(/^"(.*)"$/, '$1').slice(0, 260); return /^([A-Za-z]:[\\/]|\\\\[^\\]|~?\/)/.test(o) ? o : ''; };
  FS.ordnerText = function (S) {
    const o = FS.ordnerPfad(S); if (!o) return '';
    return `PROJEKTORDNER an meinem PC: ${o}\nDort liegen die aktuelle Projekt-Excel und die PPT. Hol sie dir dort per Computer Use (jeweils die neueste Version, höchste V-Nummer bzw. jüngstes Änderungsdatum) und speichere neue Versionen in denselben Ordner, nichts überschreiben. ${FS.bestand(S).excel || FS.bestand(S).ppt ? 'Hänge ich zusätzlich eine Datei an, ist sie der aktuelle Stand.' : 'Kommst du nicht an den Ordner, sag es mir, dann hänge ich die Dateien an.'} Andere Dateien im Ordner nur öffnen, wenn ich es sage.\n`;
  };
  FS.weiterFrei = S => !!(S.uebergeben || FS.chatVerbunden(S) || FS.bestand(S).excel || FS.ordnerPfad(S));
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

  /* Projekt-Excel: Tabelle1, Kopf in Zeile 11 (neuer Aufbau, GPS-Daten in H) oder Zeile 2 (alter Aufbau, GPS in I); B Pos., C SAP */
  FS.excelLesen = async function (buf, begriffe) {
    const z = await FS.zipLesen(buf);
    if (!z.namen.includes('xl/workbook.xml')) throw new Error('keine Excel-Arbeitsmappe');
    const wb = await z.text('xl/workbook.xml'), rels = await z.text('xl/_rels/workbook.xml.rels');
    const ziel = {}; (rels.match(/<Relationship\b[^>]*>/g) || []).forEach(r => { ziel[attr(r, 'Id')] = attr(r, 'Target'); });
    const blaetter = (wb.match(/<sheet\b[^>]*>/g) || []).map(t => { let f = ziel[attr(t, 'r:id')] || ''; f = f.replace(/^\/?xl\//, '').replace(/^\//, ''); return { name: attr(t, 'name'), datei: 'xl/' + f }; });
    const sst = []; { const x = await z.text('xl/sharedStrings.xml'); (x.match(/<si>[\s\S]*?<\/si>/g) || []).forEach(si => { sst.push(ent((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join(''))); }); }
    let alles = sst.join('\n'); const r = { blaetter: blaetter.map(b => b.name), pos: 0, gruppen: 0, gps: 0, referenz: false };
    /* Stammt die Excel aus der SKORTOOL-Excel-Vorlage? Kennzeichen (Name SKORTOOL_Vorlage oder Stichwort), sonst Aufbau der Vorlage: Kopf Zeile 11 und benannte Einstellungen */
    const kern = await z.text('docProps/core.xml'), namen = (wb.match(/<definedName\b[^>]*name="([^"]+)"/g) || []).map(t => attr(t, 'name'));
    r.kennzeichen = namen.includes('SKORTOOL_Vorlage') || /SKORTOOL-Excel-Vorlage/.test(kern);
    const t1 = blaetter.find(b => /^tabelle\s*1$/i.test(b.name)) || blaetter[0];
    if (t1) {
      const xml = await z.text(t1.datei), z2 = {};
      (xml.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).forEach(c => {
        const ref = attr(c, 'r'), typ = attr(c, 't'); let v = (/<v>([\s\S]*?)<\/v>/.exec(c) || [])[1];
        if (v == null) { const is = /<is>([\s\S]*?)<\/is>/.exec(c); v = is ? is[1].replace(/<[^>]+>/g, '') : ''; }
        v = typ === 's' ? (sst[+v] || '') : ent(v); if (typ === 'inlineStr') alles += '\n' + v;
        (z2[zeile(ref)] = z2[zeile(ref)] || {})[spalte(ref)] = String(v).trim();
      });
      const kz = [11, 2].find(n => z2[n] && /pos/i.test(z2[n].B || '') && /sap/i.test(z2[n].C || '')) || 2, kopf = z2[kz] || {};
      r.referenz = /pos/i.test(kopf.B || '') && /sap/i.test(kopf.C || ''); r.aufbau = kz === 11 ? 'neu' : 'alt';
      r.vorlageAufbau = kz === 11 && r.referenz && ['Saetze', 'Faktor_WP', 'Plattensaetze'].every(n => namen.includes(n));
      const gpsSp = Object.keys(kopf).find(k => /gps/i.test(kopf[k])) || (kz === 11 ? 'H' : 'I');
      Object.keys(z2).map(Number).filter(n => n > kz).forEach(n => {
        const zl = z2[n]; if (!zl.B || !/^\d+$/.test(zl.B)) return;
        r.pos++; if (zl.C === '5168847') { r.gruppen++; if (zl[gpsSp]) r.gps++; }
      });
    }
    r.skortool = !!(r.kennzeichen || r.vorlageAufbau);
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
    if (S.uebergeben) return FS.ordnerText(S);
    return `RAHMEN (falls du ihn aus diesem Chat noch nicht kennst): Walter-Projekt zu einem Bauteil. Antworte auf Deutsch. Kunde, Bauteilname, Zeichnungs- und Projektnummer sind absichtlich entfernt, frag nicht danach und rate nichts. Nur Walter-Werkzeuge, Standard vor Sonder. SAP-Nummern und Bestellbezeichnungen nie aus dem Gedächtnis, sondern mit dem Skill walter-werkzeug-pruefen auf walter-tools.com bestätigen. Keine Schnittdaten aus dem Gedächtnis.\n` + FS.ordnerText(S);
  };
  FS.excelQuelle = function (S) {
    const x = FS.bestand(S).excel;
    if (x) return `Grundlage ist die Projekt-Excel, die ich dir anhänge${x.pos ? ` (${x.pos} Pos.${x.gps ? (x.gruppen > x.gps ? `, GPS-Werte erst bei ${x.gps} von ${x.gruppen} Werkzeuggruppen` : ', mit GPS-Werten') : ''})` : ''}. Sie ist der aktuelle Stand und geht einer älteren Fassung in diesem Chat vor.${x.aufbau === 'alt' ? ' Sie hat noch den alten Aufbau (Kopf in Zeile 2). Behalte ihn bei Änderungen bei und frag mich einmal, ob du sie auf den neuen Aufbau umstellen sollst.' : ''} Fehlt sie im Chat, frag mich einmal danach.`;
    if (FS.ordnerPfad(S)) return 'Grundlage ist die neueste Projekt-Excel im Projektordner (siehe oben).';
    return 'Grundlage ist die Projekt-Excel, die du in diesem Chat angelegt hast. Hast du sie nicht mehr, frag mich einmal danach.';
  };
  FS.gpsDa = S => !!(S.gpsBenutzt || (FS.bestand(S).excel && FS.bestand(S).excel.gps));
  FS.pptVorhanden = function (S) {
    const p = FS.bestand(S).ppt; if (!p) return FS.ordnerPfad(S) ? 'Liegt im Projektordner schon eine PPT zu diesem Bauteil, baue darauf auf statt neu anzufangen und speichere als neue Version (V+1) in denselben Ordner, nichts überschreiben.' : '';
    return `Zu diesem Bauteil gibt es schon eine PPT${p.folien ? ' (' + p.folien + ' Folien)' : ''}, ich hänge sie dir an. Baue darauf auf statt neu anzufangen und speichere als neue Version (V+1), nichts überschreiben.`;
  };
  FS.cutviewVorhanden = function (S) {
    const n = FS.cvNummer(S); if (!n) return '';
    return `Es gibt schon eine CutView-Berechnung zu diesem Bauteil: Datei-Nr. ${n}. Sie liegt nur lokal an meinem PC in CutView 5. Öffne sie dort und arbeite darin weiter (Skill cutview-nachbearbeiten), statt eine neue anzulegen.`;
  };
  FS.vorhandenListe = function (S, mitNeu) {
    const b = FS.bestand(S), l = [];
    if (FS.chatVerbunden(S) || S.uebergeben) l.push('der bisherige Verlauf in diesem Chat');
    if (b.excel) l.push(`die Projekt-Excel (hänge ich an${b.excel.pos ? ', ' + b.excel.pos + ' Pos.' : ''})`); else if (FS.ordnerPfad(S)) l.push('die neueste Projekt-Excel im Projektordner ' + FS.ordnerPfad(S)); else if (S.uebergeben || FS.chatVerbunden(S)) l.push('die Projekt-Excel aus diesem Chat');
    if (!b.ppt && FS.ordnerPfad(S)) l.push('die neueste PPT im Projektordner, falls es schon eine gibt');
    if (b.ppt) l.push(`die PPT (hänge ich an${b.ppt.folien ? ', ' + b.ppt.folien + ' Folien' : ''})`);
    if (FS.cvNummer(S)) l.push(`die CutView-Berechnung Datei-Nr. ${FS.cvNummer(S)} (lokal an meinem PC)`);
    if (mitNeu) { const n = FS.zeichnungSeiten(S), na = FS.ablaufSeiten(S); if (na) l.push(`der bestehende Ablauf, geschwärzt (Ablauf_geschwaerzt.pdf, ${na} ${na === 1 ? 'Seite' : 'Seiten'}, hänge ich an)`); if (n) l.push(`die geschwärzte Zeichnung im aktuellen Stand (Zeichnung_geschwaerzt.pdf, ${n} ${n === 1 ? 'Seite' : 'Seiten'}, hänge ich neu an)`); if (S.stepAnon) l.push('das STEP ohne Kundendaten im aktuellen Stand (Bauteil_anonym.step, hänge ich neu an)'); const nr = FS.referenzSeiten(S); if (nr) l.push(`die Referenz, geschwärzt (Referenz_geschwaerzt.pdf, ${nr} ${nr === 1 ? 'Seite' : 'Seiten'}, hänge ich an)`); }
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
${FS.herkunftText(S) ? FS.herkunftText(S).trim() + '\n' : ''}${D.neu ? 'Zeichnung und/oder STEP haben sich geändert. Vergleiche den neuen Stand mit dem bisherigen und nenne mir die Unterschiede (neue, weggefallene oder geänderte Features, Maße, Anzahlen), bevor du etwas umbaust.\n' : ''}
MEINE ANWEISUNGEN:
${anw || '(keine)'}

Bitte:
1. Sag mir in zwei, drei Sätzen, wie du die Anweisungen verstehst und was davon betroffen ist. Ist etwas wirklich unklar, frag einmal gebündelt nach, sonst setz es direkt um.
2. Anpassen: ${ziele.length ? ziele.join(', ') : 'was von den Anweisungen betroffen ist'}. Excel, PPT und CutView müssen danach zueinander passen (Pos., Werkzeuge, Anzahlen, Schnittdaten). Immer als neue Version speichern, nichts überschreiben.
3. In der Projekt-Excel (Tabelle1): Positionen mit ☑ in Spalte N (✦) habe ich geändert oder will sie geändert haben, prüfe genau diese zuerst und lass ☑ stehen. Hinweise in „✦ Arbeitsschritte“ (Spalte O) beachten. Gruppen mit „G“ am Anfang der Bemerkung (Spalte M der Gruppenzeile, hellgrün) habe ich schon geprüft und freigegeben, samt ihren Komponenten: nur ändern, wenn meine Anweisungen oder ☑ es verlangen, und dann das G samt „ / “ herausnehmen (Text danach bleibt) und in der Schlussliste nennen. Schnittdaten „Manuell eingefügt“ nicht überschreiben. Auswahl „wird nicht mehr gebraucht“: Gruppe samt Komponenten ins Blatt Archiv verschieben und mich danach fragen, ob die Pos.-Nummern neu vergeben werden sollen. Platzhalter bleiben stehen.
4. Neue oder geänderte Werkzeuge mit walter-werkzeug-pruefen bestätigen, SAP-Nummern nie raten. Geänderte Werkzeuge brauchen neue GPS-Werte (walter-gps-schnittdaten), alte Werte nicht stehen lassen.${ziele.includes('PPT') ? ' In der PPT fehlende Positionen mit walter-ppt-positionen-nachtragen ergänzen.' : ''}${ziele.includes('CutView') ? ' In CutView mit cutview-nachbearbeiten ändern und neu rechnen.' : ''}
5. Zum Schluss eine kurze Liste: was geändert wurde, wo (Datei, Blatt, Folie, Pos.) und was offen bleibt. Danach anbieten, was noch fehlt.${FS.etappen('erst Excel, dann PPT, dann CutView')}
${FS.cutviewVorhanden(S) && ziele.includes('CutView') ? '\n' + FS.cutviewVorhanden(S) : ''}${FS.bestand(S).ppt && ziele.includes('PPT') ? '\n' + FS.pptVorhanden(S) : ''}`.replace(/\n{3,}/g, '\n\n');
  };
})();

/* ---- Bestehender Ablauf des Kunden als Tabelle (Excel, CSV): jede Zelle wird zu Text mit Lage auf einer Seite.
   So läuft der Ablauf durch dasselbe Schwärzen wie die Zeichnung und geht als Bild-PDF an Claude. ---- */
(function () {
  const ent = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d)).replace(/&amp;/g, '&');
  const attr = (tag, a) => { const m = new RegExp('\\s' + a + '="([^"]*)"').exec(tag); return m ? ent(m[1]) : ''; };
  const spNr = ref => { const c = (/^[A-Z]+/.exec(ref) || ['A'])[0]; let n = 0; for (const ch of c) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  /* alle Blätter einer xlsx als Zeilen mit Zellen-Text */
  FS.xlsxTabellen = async function (buf) {
    const z = await FS.zipLesen(buf);
    if (!z.namen.includes('xl/workbook.xml')) throw new Error('keine Excel-Arbeitsmappe');
    const wb = await z.text('xl/workbook.xml'), rels = await z.text('xl/_rels/workbook.xml.rels'), ziel = {};
    (rels.match(/<Relationship\b[^>]*>/g) || []).forEach(r => { ziel[attr(r, 'Id')] = attr(r, 'Target'); });
    const sst = []; (( await z.text('xl/sharedStrings.xml')).match(/<si>[\s\S]*?<\/si>/g) || []).forEach(si => sst.push(ent((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join(''))));
    const out = [];
    for (const t of (wb.match(/<sheet\b[^>]*>/g) || [])) {
      if (/state="(hidden|veryHidden)"/.test(t)) continue;
      const f = 'xl/' + (ziel[attr(t, 'r:id')] || '').replace(/^\/?xl\//, '').replace(/^\//, ''), xml = await z.text(f), zeilen = [];
      (xml.match(/<row\b[\s\S]*?<\/row>/g) || []).forEach(row => {
        const r = []; (row.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).forEach(c => {
          const typ = attr(c, 't'); let v = (/<v>([\s\S]*?)<\/v>/.exec(c) || [])[1];
          if (v == null) { const is = /<is>([\s\S]*?)<\/is>/.exec(c); v = is ? is[1].replace(/<[^>]+>/g, '') : ''; }
          v = typ === 's' ? (sst[+v] || '') : ent(String(v)); if (typ !== 's' && typ !== 'str' && typ !== 'inlineStr' && /^-?\d+\.\d{5,}$/.test(v)) v = String(+(+v).toFixed(4));
          r[spNr(attr(c, 'r'))] = String(v).replace(/\s+/g, ' ').trim();
        });
        zeilen.push(Array.from(r, x => x || ''));
      });
      while (zeilen.length && !zeilen[zeilen.length - 1].some(Boolean)) zeilen.pop();
      if (zeilen.length) out.push({ name: attr(t, 'name'), zeilen });
    }
    return out;
  };
  FS.csvTabelle = function (text) {
    const zl = String(text).replace(/^﻿/, '').split(/\r?\n/), tr = (zl[0].match(/;/g) || []).length >= (zl[0].match(/,/g) || []).length ? ';' : (zl[0].includes('\t') ? '\t' : ',');
    const zeilen = zl.map(l => { const o = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === tr) { o.push(cur.trim()); cur = ''; } else cur += ch; } o.push(cur.trim()); return o; });
    while (zeilen.length && !zeilen[zeilen.length - 1].some(Boolean)) zeilen.pop();
    return [{ name: 'CSV', zeilen }];
  };
  /* Tabellen in Seiten (Punkt-Maße wie ein PDF). Jede Zelle ist eine Phrase, damit die Schwärz-Vorschläge greifen. */
  FS.tabellenSeiten = function (tabellen, opt) {
    opt = opt || {}; const fs = 7.5, zh = 12, rand = 24, kopf = 20, proSeite = opt.proSeite || 45, cw = fs * 0.52, seiten = [];
    tabellen.forEach(tb => {
      const nsp = Math.max(0, ...tb.zeilen.map(z => z.length)); if (!nsp) return;
      const breiten = []; for (let s = 0; s < nsp; s++) breiten[s] = Math.min(240, Math.max(22, ...tb.zeilen.map(z => (z[s] || '').length * cw + 8)));
      const leer = breiten.map((b, s) => !tb.zeilen.some(z => z[s])); const sp = breiten.map((b, s) => leer[s] ? 6 : b);
      const xs = []; let x = rand; sp.forEach((b, s) => { xs[s] = x; x += b; });
      const w = Math.max(560, x + rand);
      for (let a = 0; a < tb.zeilen.length; a += proSeite) {
        const teil = tb.zeilen.slice(a, a + proSeite), h = Math.max(280, rand * 2 + kopf + teil.length * zh), phr = [], zellen = [];
        teil.forEach((z, i) => z.forEach((v, s) => { if (!v) return; const y = rand + kopf + i * zh, tw = Math.min(sp[s] - 4, v.length * cw);
          zellen.push({ x: xs[s] + 3, y: y + zh - 3.5, v, max: sp[s] - 6 }); phr.push({ text: v, page: 0, ang: 0, h: fs, x: xs[s] + 2, y: y + 1.5, w: tw + 2, hgt: zh - 2 }); }));
        seiten.push({ tab: { titel: (opt.titel || 'Ablauf') + (tb.name ? ' · ' + tb.name : '') + (tb.zeilen.length > proSeite ? ` · Zeilen ${a + 1}–${a + teil.length}` : ''), zellen, xs, sp, n: teil.length, zh, kopf, rand, fs }, w, h, items: [], phrasen: phr, bilder: [], gescannt: false });
      }
    });
    if (!seiten.length) throw new Error('die Tabelle ist leer');
    return { pages: seiten };
  };
})();
