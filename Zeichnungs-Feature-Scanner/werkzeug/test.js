// Kurztest der Logik ohne Browser: node werkzeug/test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '..');
global.FS = require(path.join(R, 'src/js/00-util.js'));
['20-features.js', '30-step.js', '40-plan.js'].forEach(f => require(path.join(R, 'src/js', f)));

const lese = s => FS.phraseLesen(s);
assert.deepStrictEqual(lese('6x Ø6,6 durch').map(f => [f.typ, f.d, f.n, f.durch]), [['Bohrung', 6.6, 6, true]]);
assert.strictEqual(lese('2x M8-6H ↧12')[0].tiefe, 12);
assert.strictEqual(lese('4x M10x1,25-6H T20')[0].steigung, 1.25);
assert.strictEqual(lese('Ø30 H7 Ra 0,8').find(f => f.typ === 'Passbohrung').passung, 'H7');
assert.strictEqual(lese('Ø5 T25 radial')[0].tiefe, 25);
assert.strictEqual(lese('Senkung Ø11 T6,4')[0].tiefe, 6.4);
assert.strictEqual(lese('Zylinderschrauben ISO 4762 - M6')[0].typ, 'Hinweis');
assert.strictEqual(FS.isoGruppe('1.4301'), 'M'); assert.strictEqual(FS.isoGruppe('42CrMo4'), 'P'); assert.strictEqual(FS.isoGruppe('3.4365'), 'N'); assert.strictEqual(FS.isoGruppe('TiAl6V4 (3.7165)'), 'S');

const roh = fs.readFileSync(path.join(R, 'beispiel/Flansch_MB-4711-03.step'), 'utf8');
const an = FS.stepAnonymisieren(roh);
assert(!/Musterbau|Mustermann|E\. Beispiel|MB-4711/.test(an.text), 'Kundendaten noch in der STEP');
const g = FS.stepLesen(an.text);
assert.strictEqual(g.rohteil, 'Rund Ø120 x 20');
const b = d => g.bohrungen.find(x => x.d === d);
assert.strictEqual(b(6.6).n, 6); assert.strictEqual(b(6.6).lk, 90); assert.deepStrictEqual(b(6.6).senk, [{ d: 11, t: 6.4 }]);
assert.strictEqual(b(6.8).n, 2); assert.strictEqual(b(6.8).gewinde, 'M8'); assert.strictEqual(b(6.8).tiefe, 15);
assert.strictEqual(b(30).durch, true); assert.strictEqual(b(5).tiefe, 25);
assert(g.boeden.some(x => x.art === 'Tasche' && x.l === 26 && x.b === 12 && x.tiefe === 5 && x.eckradius === 4));

const z = [{ id: 'Z1', typ: 'Bohrung', d: 6.6, n: 5, durch: true }, { id: 'Z2', typ: 'Gewinde', text: 'M8-6H', d: 8, n: 2, tiefe: 12 }, { id: 'Z3', typ: 'Gewinde', text: 'M10', d: 10, n: 1 }];
const M = FS.abgleich(z, g);
assert(M.find(m => m.d === 6.6).hinweis[0].includes('Anzahl'));
assert.strictEqual(M.find(m => m.kern === 6.8).typ, 'Gewinde');
assert.strictEqual(M.find(m => m.text === 'M10').status, 'warn');
const plan = FS.planEntwurf(M, { iso: 'P', rohteil: g.rohteil, dicke: 20 });
assert(plan.werkzeuge.length > 5 && plan.arbeitsplan.every(p => plan.werkzeuge.some(w => w.pos === p.pos)));
require(path.join(R, 'src/js/45-gegen.js'));
const S = { merged: M, step: g, plan, dicke: 20, zinfo: {} };
let G = FS.gegenLokal(S);
assert(G.some(x => x.status === 'offen' && /Anzahl|weichen ab/.test(x.befund)), 'Abweichung Zeichnung/STEP muss offen erscheinen');
// Fehler einbauen: falscher Durchmesser, falsche Anzahl, fehlendes Gewinde
const p2 = JSON.parse(JSON.stringify(plan)); const b66 = p2.werkzeuge.find(w => w.dc === 6.6); b66.dc = 6.5;
p2.arbeitsplan.find(p => /Ø6,8/.test(p.bearbeitung)).anzahl = 1;
const gi = p2.werkzeuge.findIndex(w => /Gewinde M8/.test(w.name)); const gpos = p2.werkzeuge[gi].pos; p2.werkzeuge.splice(gi, 1); p2.arbeitsplan = p2.arbeitsplan.filter(p => p.pos !== gpos);
G = FS.gegenLokal({ merged: M, step: g, plan: p2, dicke: 20 });
assert(G.some(x => x.status === 'falsch' && /Ø6,5 kommt weder/.test(x.befund)), 'falscher Ø nicht erkannt');
assert(G.some(x => /Bohrung Ø6,6/.test(x.feature) && x.status !== 'ok'), 'fehlender Bohrer nicht erkannt');
assert(G.some(x => x.status === 'falsch' && /Anzahl im Arbeitsplan 1/.test(x.befund)), 'falsche Anzahl nicht erkannt');
assert(G.some(x => x.status === 'fehlt' && /Gewinde/.test(x.feature)), 'fehlendes Gewinde nicht erkannt');
assert(FS.gegenAntwort('{"ergebnis":"x","zeilen":[{"zeile":"Pos. 10","status":"ok"}]}', S).eintraege.some(x => x.status === 'offen' && /kein Prüfergebnis/.test(x.befund)));
// Vorgaben für Claude: Angegebenes steht im Auftrag, Fehlendes als „Claude entscheidet“
const SV = { merged: M, step: g, plan, zinfo: {}, maschine: '', vorgaben: { rohteil: 'Schmiedeteil', sonder: 'nur wenn absolut nötig', frei: 'Futter hat weiche Backen' } };
assert.deepStrictEqual(FS.vorgabenFehlt(SV).map(f => f.k), ['spannAnz', 'spannAuf', 'maschine', 'stueck', 'ziel', 'kuehlung', 'gewinde']);
const AT = FS.claudeAuftrag(SV, true);
assert(AT.includes('- Rohteil: Schmiedeteil') && AT.includes('- Sonderwerkzeuge: nur wenn absolut nötig') && AT.includes('- Weitere Anmerkungen: Futter hat weiche Backen'));
assert(AT.includes('- Aufteilung der Spannungen: nicht angegeben – Claude entscheidet') && AT.includes('- Maschine / Aufnahme: ' + FS.OFFEN));
assert(FS.gesamtAuftrag(SV, true, true).includes('- Rohteil: Schmiedeteil') && FS.gegenAuftrag(SV, true).includes('Schmiedeteil'));
assert(!FS.claudeAuftrag({ merged: M, step: g, zinfo: {} }, false).includes('Weitere Anmerkungen'));
assert.deepStrictEqual(FS.claudeAntwort('{"annahmen":["2 Spannungen"],"werkzeuge":[{"pos":10,"name":"x"}]}').annahmen, ['2 Spannungen']);
const CU = FS.chatUrl(FS.chatStart(Object.assign({ werkstoff: 'C45 (1.0503)' }, SV), ['a.jpg', 'Auftrag_Claude.txt']));
assert(CU.startsWith('https://claude.ai/new?q=') && CU.length < 2000 && decodeURIComponent(CU).includes('Auftrag_Claude.txt'));
console.log('alle Tests bestanden');
