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
console.log('alle Tests bestanden');
