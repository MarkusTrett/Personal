// Kurztest der Logik ohne Browser: node werkzeug/test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '..');
global.FS = require(path.join(R, 'src/js/00-util.js'));
['20-features.js', '30-step.js', '40-auftrag.js', '42-ordner.js', '45-bestand.js'].forEach(f => require(path.join(R, 'src/js', f)));

// Zeichnungstext: nur noch für Schwärz-Vorschläge (Maße sind keine Kundendaten) und den Werkstoff-Vorschlag
const lese = s => FS.phraseLesen(s);
assert.deepStrictEqual(lese('6x Ø6,6 durch').map(f => [f.typ, f.d, f.n, f.durch]), [['Bohrung', 6.6, 6, true]]);
assert.strictEqual(lese('Ø30 H7 Ra 0,8').find(f => f.typ === 'Passbohrung').passung, 'H7');
assert.strictEqual(FS.isoGruppe('1.4301'), 'M'); assert.strictEqual(FS.isoGruppe('42CrMo4'), 'P'); assert.strictEqual(FS.isoGruppe('3.4365'), 'N'); assert.strictEqual(FS.isoGruppe('TiAl6V4 (3.7165)'), 'S');
const ph = t => ({ text: t, page: 1, ang: 0, h: 8, x: 0, y: 0, w: 50, hgt: 10 });
const P = [ph('Musterbau GmbH'), ph('6x Ø6,6 durch'), ph('info@musterbau.example')]; FS.zeichnungLesen(P);
assert.deepStrictEqual(FS.kundendatenFinden(P, []).map(t => t.grund), ['Firma', 'E-Mail']);

// STEP: Kundendaten raus, Geometrie bleibt lesbar
const roh = fs.readFileSync(path.join(R, 'beispiel/Flansch_MB-4711-03.step'), 'utf8');
const an = FS.stepAnonymisieren(roh);
assert(!/Musterbau|Mustermann|E\. Beispiel|MB-4711/.test(an.text), 'Kundendaten noch in der STEP');
const g = FS.stepLesen(an.text);
assert.strictEqual(g.rohteil, 'Rund Ø120 x 20');
const b = d => g.bohrungen.find(x => x.d === d);
assert.strictEqual(b(6.6).n, 6); assert.strictEqual(b(6.8).gewinde, 'M8'); assert.strictEqual(b(30).durch, true);

// Angaben für Claude: Angegebenes steht im Auftrag, Fehlendes als „Claude entscheidet“
const S = { pdf: { pages: [{}, {}, {}] }, step: g, stepAnon: an, werkstoff: 'C45 (1.0503)', zustand: 'normalgeglüht', iso: 'P', vorgaben: { rohteil: 'Schmiedeteil', sonder: 'nur wenn absolut nötig', frei: 'Futter hat weiche Backen' } };
assert.deepStrictEqual(FS.vorgabenFehlt(S).map(f => f.k), ['maschine', 'kuehlung', 'spannAnz', 'spannAuf', 'gewinde', 'ziel', 'stueck']);
const A = FS.gesamtAuftrag(S);
assert(A.includes('- Werkstoff: C45 (1.0503) (normalgeglüht), ISO-Gruppe P') && A.includes('- Rohteil: Schmiedeteil') && A.includes('- Weitere Anmerkungen: Futter hat weiche Backen'));
assert(A.includes('- Maschine / Aufnahme: ' + FS.OFFEN) && A.includes('3 Seiten') && A.includes('alle 3 Seiten'));
assert(A.includes('Du erkennst die Features selbst') && A.includes('walter-projektliste-excel') && A.includes('EXCEL-AUFBAU') && A.includes('O ✦ (☐/☑)') && A.includes('M Standzeit min') && A.includes('G „G“ (schmal, geprüft)') && A.includes('Keine Leerzeilen') && A.includes('schmalen Spalte G') && !A.includes('Name - Überarbeitet'));
assert(A.includes('A) PPT erstellen') && A.includes('B) GPS-Schnittdaten') && A.includes('C) Ablauf in CutView') && A.includes('Starte keinen dieser Schritte ohne meine Antwort'));
assert(A.includes('ZÄHLHILFE AUS DEM STEP') && !/Musterbau|MB-4711|Beispiel_Flansch/.test(A), 'Auftrag darf keine Kundendaten und keine Dateinamen enthalten');
const nurZ = FS.gesamtAuftrag({ pdf: { pages: [{}] }, vorgaben: {} });
assert(nurZ.includes('1 Seite,') && nurZ.includes('Es gibt kein STEP-Modell') && !nurZ.includes('ZÄHLHILFE') && nurZ.includes('- Werkstoff: nicht angegeben'));
assert(FS.gesamtAuftrag({ step: g, stepAnon: an, vorgaben: {} }).includes('Es gibt keine Zeichnung'));

// Starttext passt in den Link, Folgeaufträge nennen ihren Skill
const CU = FS.chatUrl(FS.chatStart(S, ['Zeichnung_geschwaerzt.pdf', 'Bauteil_anonym.step', 'Auftrag_Claude.txt']));
assert(CU.startsWith('https://claude.ai/new?q=') && CU.length < 2000 && decodeURIComponent(CU).includes('Auftrag_Claude.txt'));
assert(FS.gpsAuftrag(S).includes('walter-gps-schnittdaten') && FS.cutviewAuftrag(S).includes('cutview-ablauf') && FS.cutviewAuftrag(S).includes('zuerst der GPS-Lauf'));
assert(FS.cutviewAuftrag(Object.assign({ gpsBenutzt: true }, S)).includes('gerundeten GPS-Werte'));
assert(FS.pptAuftrag(S).includes('[KUNDE]') && !FS.pptAuftrag(Object.assign({ kd: { mit: true, kunde: 'Muster AG' } }, S)).includes('[KUNDE]'));
console.log('alle Tests bestanden');

// Schritt 4 mit bestehendem Chat, Excel, PPT, CutView-Nummer und Punkt D
assert.strictEqual(FS.chatLinkPruefen('claude.ai/chat/abc-123-def'), 'https://claude.ai/chat/abc-123-def');
assert.strictEqual(FS.chatLinkPruefen('https://claude.ai/new'), ''); assert.strictEqual(FS.chatLinkPruefen('https://evil.example/chat/abcdefg'), '');
assert(!FS.weiterFrei({ best: {} }) && FS.weiterFrei({ uebergeben: true }) && FS.weiterFrei({ best: { chat: 'https://claude.ai/chat/abcdef12' } }) && FS.weiterFrei({ best: { excel: { pos: 3 } } }));
const B = Object.assign({}, S, { best: { chat: 'https://claude.ai/chat/abcdef12', excel: { name: 'Projekt 4711 Musterbau.xlsx', pos: 4, gruppen: 2, gps: 2 }, ppt: { name: 'Musterbau V2.pptx', folien: 9 }, cv: '24-0815' } });
const BA = [FS.pptAuftrag(B), FS.gpsAuftrag(B), FS.cutviewAuftrag(B), FS.umarbeitenAuftrag(B, { text: 'OP20 entfällt', ziele: { excel: true, ppt: true, cv: true } })];
assert(BA.every(t => !/Musterbau|4711/.test(t)), 'Dateinamen von Excel/PPT dürfen nicht in die Aufträge');
assert(BA[0].includes('walter-ppt-positionen-nachtragen') && BA[1].includes('vorhandene PPT') && BA[2].includes('Datei-Nr. 24-0815') && BA[2].includes('cutview-nachbearbeiten') && BA[2].includes('gerundeten GPS-Werte'));
assert(BA[3].includes('MEINE ANWEISUNGEN:\nOP20 entfällt') && BA[3].includes('RAHMEN') && BA[3].includes('Projekt-Excel, PPT, CutView'));
assert(!FS.umarbeitenAuftrag(Object.assign({ uebergeben: true }, S), { text: 'x' }).includes('RAHMEN'));
assert(FS.umarbeitenAuftrag(Object.assign({}, S, { uebergeben: true }), { text: 'x', neu: true }).includes('Zeichnung_geschwaerzt.pdf, 3 Seiten'));
assert.deepStrictEqual(FS.trefferIn('Fräser Musterbau GmbH', ['musterbau', 'ab', 'Kunde X']), ['musterbau']);
console.log('Schritt-4-Tests bestanden');

// Bestehender Ablauf: eigene Datei, eigener Abschnitt im Auftrag, Tabellen werden zu Seiten mit Phrasen
const SA = Object.assign({}, S, { pdf: { pages: [{}, {}, { art: 'ablauf' }] } });
const AA = FS.gesamtAuftrag(SA);
assert(AA.includes('Zeichnung_geschwaerzt.pdf, 2 Seiten') && AA.includes('Ablauf_geschwaerzt.pdf, 1 Seite') && AA.includes('BESTEHENDER ABLAUF') && AA.includes('Vergleich Ablauf'));
assert(!FS.gesamtAuftrag(S).includes('BESTEHENDER ABLAUF'));
const TS = FS.tabellenSeiten(FS.csvTabelle('OP;Werkzeug;vc\n10;"Bohrer Ø8; Musterbau";120\n20;Fräser;250')).pages;
assert(TS.length === 1 && TS[0].phrasen.some(p => p.text === 'Bohrer Ø8; Musterbau') && TS[0].phrasen.length === 9);
assert.strictEqual(FS.tabellenSeiten([{ name: 'x', zeilen: Array.from({ length: 100 }, (_, i) => ['Zeile ' + i]) }]).pages.length, 3);
console.log('Ablauf-Tests bestanden');

// Nur Ablauf, ohne Zeichnung und STEP: eigener Teil 1, keine Feature-/STEP-Schritte
const NA = FS.gesamtAuftrag({ pdf: { pages: [{ art: 'ablauf' }, { art: 'ablauf' }] }, vorgaben: {} });
assert(NA.includes('NUR AUS DEM BESTEHENDEN ABLAUF') && NA.includes('Ablauf_geschwaerzt.pdf, 2 Seiten') && NA.includes('walter-werkzeugvergleich') && NA.includes('Vergleich Ablauf'));
assert(!NA.includes('bearbeitung-gegen-step-pruefen') && !NA.includes('Es gibt keine Zeichnung. Passungen') && NA.includes('im Ablauf geschwärzt.'));
assert(FS.chatStart({ pdf: { pages: [{ art: 'ablauf' }] } }, ['Ablauf_geschwaerzt.pdf']).includes('nur aus dem Ablauf'));
console.log('Nur-Ablauf-Tests bestanden');

// Etappen: jeder Auftrag verlangt Zwischenschritte mit gesichertem Stand
for (const t of [FS.gesamtAuftrag(S), NA, FS.pptAuftrag(S), FS.gpsAuftrag(S), FS.cutviewAuftrag(S), FS.umarbeitenAuftrag(S, { text: 'x', ziele: { excel: 1 } })])
  assert(t.includes('IN ETAPPEN ARBEITEN') && t.includes('STAND – hier geht es weiter') && t.includes('Kontingent'));
assert(FS.chatStart(S, ['a']).includes('STAND – hier geht es weiter'));
console.log('Etappen-Tests bestanden');

// Ausgangspunkt und Referenz
const SH = Object.assign({}, S, { herkunft: { chats: 'https://claude.ai/chat/abc12345\nkaputt\nclaude.ai/chat/abc12345', ordner: 'D:\\Ref', datei: 'Flansch.xlsx', aehnlich: 'gleiches Bohrbild' } });
const HH = FS.herkunft(SH); assert(HH.chats.length === 1 && HH.falsch.length === 1);
const GH = FS.gesamtAuftrag(SH);
assert(GH.includes('AUSGANGSPUNKT UND REFERENZ') && GH.includes('https://claude.ai/chat/abc12345') && GH.includes('Ordner D:\\Ref') && GH.includes('Flansch.xlsx in diesem Ordner: gleiches Bohrbild') && GH.includes('Chats und Referenz gelesen'));
assert(!FS.gesamtAuftrag(S).includes('AUSGANGSPUNKT') && FS.pptAuftrag(SH).includes('Referenzordner D:\\Ref') && FS.chatStart(SH, ['a']).includes('früheren Chat'));
assert(FS.umarbeitenAuftrag(SH, { text: 'x', ziele: {} }).includes('AUSGANGSPUNKT UND REFERENZ'));
assert(GH.includes('ohne Rückfrage durch'));
console.log('Herkunft-Tests bestanden');

// Referenz: Kundendaten-Regel und geschwärzte Referenzdatei
assert(GH.includes('KUNDENNAMEN IN DER REFERENZ (verbindlich)') && GH.includes('Werkzeuge, Abläufe'));
const SR = Object.assign({}, S, { pdf: { pages: [{}, { art: 'referenz' }, { art: 'referenz' }] }, herkunft: { aehnlich: 'gleiches Bohrbild' } });
const GR = FS.gesamtAuftrag(SR);
assert(FS.zeichnungSeiten(SR) === 1 && FS.referenzSeiten(SR) === 2 && GR.includes('Referenz_geschwaerzt.pdf, 2 Seiten') && GR.includes('Zeichnung_geschwaerzt.pdf, 1 Seite') && !GR.includes('KUNDENNAMEN IN DER REFERENZ'));
console.log('Referenz-Tests bestanden');

// Projekt-Nr.: Dateinamen, Excel ohne Kundenfelder, PPT mit Nummer
{
  const P = { pdf: { pages: [{}] }, vorgaben: {}, projnr: '1234' };
  const T = FS.gesamtAuftrag(P);
  assert(T.includes('- Projekt-Nr.: 1234') && T.includes('„Projekt 1234.xlsx“') && T.includes('Zeile 2 nur „Projekt <Nr.>“'));
  assert(FS.pptAuftrag(P).includes('Projekt-Nr. 1234 auf Titelfolie') && !FS.pptAuftrag(P).includes('[PROJEKTNR]'));
  assert(FS.gpsAuftrag(P).includes('Projekt-Nr. 1234'));
  assert(FS.cutviewAuftrag(P).includes('Tabelle1 Zeile 3 unter der Projekt-Nr. als „CutView <Nr.>“') && T.includes('Zeile 3 „CutView <Nr.>“'));
  assert(FS.gesamtAuftrag({ pdf: { pages: [{}] }, vorgaben: {} }).includes('„Projekt xxxx.xlsx“'));
  assert(FS.gesamtAuftrag(Object.assign({}, P, { kundennr: '98765' })).includes('- Kunden-Nr.: 98765') && !T.includes('- Kunden-Nr.:'));

  // Projektordner: steht in allen Aufträgen A–D, schaltet Schritt 4 frei
  { const O = { uebergeben: true, vorgaben: {}, projnr: '4711', best: { ordner: 'C:\\Projekte\\Projekt 4711' } };
    assert.strictEqual(FS.ordnerPfad(O), 'C:\\Projekte\\Projekt 4711'); assert(FS.weiterFrei({ best: { ordner: '\\\\srv\\proj' } }));
    assert.strictEqual(FS.ordnerPfad({ best: { ordner: 'Projekt 4711' } }), '');
    [FS.pptAuftrag(O), FS.gpsAuftrag(O), FS.cutviewAuftrag(O), FS.umarbeitenAuftrag(O, { text: 'x', ziele: { excel: true } })].forEach((t, i) => assert(t.includes('PROJEKTORDNER an meinem PC: C:\\Projekte\\Projekt 4711'), 'Ordner fehlt in Auftrag ' + i));
    assert(FS.umarbeitenAuftrag(O, {}).includes('neueste Projekt-Excel im Projektordner') && FS.umarbeitenAuftrag(O, {}).includes('das G löschen'));
    assert(!FS.pptAuftrag({ uebergeben: true, vorgaben: {}, best: {} }).includes('PROJEKTORDNER')); }
  console.log('Projektnummer-Tests bestanden');
}

// Schritt 4: nur Excel aus der SKORTOOL-Vorlage wird übernommen, andere Listen zuerst im Excel-Tool übersetzen
(async () => {
  const lies = f => { const b = fs.readFileSync(path.join(R, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const v = await FS.excelLesen(lies('vorlage/SKORTOOL-Excel-Vorlage.xlsx'), []);
  assert(v.skortool && v.kennzeichen && v.vorlageAufbau, 'Vorlage nicht als SKORTOOL-Excel erkannt');
  const x = await FS.excelLesen(lies('beispiel/Fremde-Werkzeugliste.xlsx'), []);
  assert(!x.skortool, 'fremde Werkzeugliste fälschlich als SKORTOOL-Excel erkannt');
  console.log('Vorlagen-Erkennung bestanden');
})().catch(e => { console.error(e); process.exit(1); });

/* Arbeitsordner und vereinfacht übergeben */
{
  const SO = { vorgaben: {}, arb: { name: 'Teil', pfad: 'C:\\Projekte\\Teil', liste: [{ p: 'z.pdf', s: 1000 }] } };
  const AO = FS.auftrag(SO);
  assert(FS.nurOrdner(SO) && AO.includes('ARBEITSORDNER AN MEINEM PC') && AO.includes('C:\\Projekte\\Teil') && AO.includes('- z.pdf'));
  assert(!AO.includes('Es gibt keine Zeichnung') && !AO.includes('absichtlich entfernt'));
  assert(FS.chatStart(SO, ['Auftrag_Claude.txt']).includes('Arbeitsordner'));
  assert(!FS.arbPfad({ arb: { pfad: 'Projekte' } }) && FS.arbDa({ arb: { name: 'x' } }));
  const SE = Object.assign({}, SO, { einfach: true, einfachText: 'Nur die Gewinde.' }), AE = FS.auftrag(SE);
  assert(AE.startsWith('Auftrag aus SKORTOOL, vereinfacht') && AE.includes('Nur die Gewinde.') && !AE.includes('ANGABEN DES ANWENDERS') && AE.includes('STAND – hier geht es weiter'));
  assert(FS.auftrag({ vorgaben: {}, einfach: true }).includes('Keine eigenen Anweisungen'));
  assert(!FS.auftrag(S).includes('ARBEITSORDNER'));
  console.log('Ordner- und Vereinfacht-Tests bestanden');
}
