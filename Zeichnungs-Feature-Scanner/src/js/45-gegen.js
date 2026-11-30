/* Gegenprüfung: die fertige Werkzeugliste rückwärts gegen Zeichnung und STEP prüfen.
   Teil 1 sind feste Regeln (laufen immer, ohne KI). Teil 2 ist ein zweiter Auftrag an Claude.
   Angelehnt an den Skill bearbeitung-gegen-step-pruefen. Reine Funktionen ohne DOM. */
'use strict';
(function () {
  const de = FS.de, nah = (a, b, t = 0.06) => a != null && b != null && Math.abs(a - b) <= t;
  const hatD = (text, d) => new RegExp('ø\\s?' + de(d).replace(',', '[,.]') + '(?![\\d,.])', 'i').test(text);
  const NUT = ['Tasche', 'Nut', 'Langloch', 'Passfedernut', 'Freimachung'];

  FS.gegenLokal = function (S) {
    const M = S.merged || [], W = (S.plan && S.plan.werkzeuge) || [], P = (S.plan && S.plan.arbeitsplan) || [], E = [], dicke = S.dicke || null;
    const e = (status, zeile, feature, befund, vorschlag) => E.push({ status, zeile, feature, befund, vorschlag: vorschlag || '', quelle: 'Regelprüfung' });
    const rows = w => P.filter(p => p.pos === w.pos);
    const text = w => (w.name + ' ' + (w.aufgabe || '') + ' ' + w.komponenten.map(k => k.bezeichnung).join(' ') + ' ' + rows(w).map(p => p.bearbeitung + ' ' + p.feature).join(' ')).toLowerCase();
    const istBohr = w => /^bohr/i.test(w.typ || ''), istGew = w => /gewinde/i.test(w.typ || ''), istFein = w => /reib|feinbohr|fräs/i.test(w.typ || '');
    const nM = m => m.typ + ' ' + m.bez + ((m.n || 1) > 1 ? ` (${m.n}x)` : '');
    const gewName = m => (m.gewinde || m.text || '').replace(/-.*$/, '').replace(/\s/g, '').toLowerCase();

    /* --- A. Vorwärts: Ist jedes Feature aus Zeichnung/STEP in der Liste? --- */
    const bedarf = new Map();                               // Bohr-Ø → {n, tiefe, wofuer}
    const brauch = (d, n, tiefe, wofuer) => { const k = d.toFixed(2), b = bedarf.get(k) || { d, n: 0, tiefe: 0, wofuer: [] }; b.n += n; b.tiefe = Math.max(b.tiefe, tiefe || 0); b.wofuer.push(wofuer); bedarf.set(k, b); };
    M.forEach(m => {
      const n = m.n || 1, tief = m.durch ? dicke : m.tiefe;
      if (m.typ === 'Bohrung' && m.d != null) brauch(m.d, n, tief, nM(m));
      if (m.typ === 'Gewinde') { const k = m.kern || FS.gewindeZuKern(m.gewinde || m.text || ''); if (k) brauch(k, n, m.kern ? tief : (m.kerntiefe || m.tiefe), 'Kernloch ' + (m.gewinde || m.text)); }
    });
    bedarf.forEach(b => {
      const T = W.filter(w => istBohr(w) && nah(w.dc, b.d)), f = `Bohrung Ø${de(b.d)} (${b.n}x): ${b.wofuer.join(', ')}`;
      if (!T.length) { if (W.some(w => hatD(text(w), b.d))) e('offen', '', f, 'Ø wird im Text genannt, aber kein Bohrwerkzeug hat diesen Durchmesser (Dc).', 'Dc des Werkzeugs prüfen'); else e('fehlt', '', f, 'Kein Werkzeug und kein Arbeitsschritt für diesen Durchmesser.', 'Bohrer und Arbeitsschritt ergänzen'); return; }
      const rs = T.flatMap(rows), bekannt = rs.length && rs.every(r => r.anzahl != null), sum = rs.reduce((a, r) => a + (r.anzahl || 0), 0), z = 'Pos. ' + T.map(w => w.pos).join(', ');
      if (bekannt && sum !== b.n) e('falsch', z, f, `Anzahl im Arbeitsplan ${sum}, in Zeichnung/STEP ${b.n}.`, 'Anzahl im Arbeitsplan korrigieren');
      else if (!bekannt) e('offen', z, f, 'Im Arbeitsplan steht keine Anzahl.', `Anzahl ${b.n} eintragen`);
      const tmax = Math.max(...T.map(w => w.tiefe || 0));
      if (b.tiefe && tmax && tmax < b.tiefe - 0.3) e('falsch', z, f, `Werkzeugtiefe ${de(tmax)} ist kleiner als die nötige Tiefe ${de(b.tiefe)}.`, 'Tiefe und Werkzeuglänge anpassen');
      else if (bekannt && sum === b.n) e('ok', z, f, 'Durchmesser, Anzahl und Tiefe passen.');
    });
    M.forEach(m => {
      const f = nM(m);
      if (m.typ === 'Gewinde') {
        const g = gewName(m), T = W.filter(w => istGew(w) && ((w.gewinde || '').replace(/\s/g, '').toLowerCase().startsWith(g) || new RegExp(g.replace(/[.,]/g, '[.,]') + '(?![\\d,.])', 'i').test(text(w).replace(/\s/g, ''))));
        if (!T.length) { e('fehlt', '', f, 'Kein Gewindewerkzeug für dieses Gewinde.', 'Gewindefräser oder Gewindebohrer ergänzen'); return; }
        const rs = T.flatMap(rows), sum = rs.reduce((a, r) => a + (r.anzahl || 0), 0), z = 'Pos. ' + T.map(w => w.pos).join(', ');
        if (rs.length && rs.every(r => r.anzahl != null) && sum !== (m.n || 1)) e('falsch', z, f, `Anzahl im Arbeitsplan ${sum}, in Zeichnung/STEP ${m.n || 1}.`, 'Anzahl korrigieren');
        else { const gt = m.gewTiefe || (m.kern ? null : m.tiefe), tw = Math.max(...T.map(w => w.tiefe || 0)); if (gt && tw && tw < gt - 0.3) e('falsch', z, f, `Gewindetiefe im Werkzeug ${de(tw)}, in der Zeichnung ${de(gt)}.`, 'Gewindelänge korrigieren'); else e('ok', z, f, 'Gewinde ist abgedeckt.'); }
      } else if (m.typ === 'Passbohrung') {
        const T = W.filter(w => !istBohr(w) && istFein(w) && (nah(w.dc, m.d) || hatD(text(w), m.d)));
        if (!T.length) e('fehlt', '', f, `Kein Fertigwerkzeug für das Passmaß ${m.passung || ''} (nur Bohren reicht nicht).`, 'Reiben, Feinbohren oder zirkular Schlichten ergänzen');
        else e('ok', 'Pos. ' + T.map(w => w.pos).join(', '), f, 'Fertigbearbeitung für das Passmaß ist vorhanden.');
      } else if (NUT.includes(m.typ)) {
        const T = W.filter(w => text(w).includes(m.typ.toLowerCase()) || /tasche|nut/i.test(w.aufgabe || ''));
        if (!T.length) e('fehlt', '', f, 'Kein Fräswerkzeug für dieses Feature.', 'Fräser und Arbeitsschritt ergänzen');
        else { const zuGross = T.filter(w => m.eckradius && w.dc && w.dc > 2 * m.eckradius + 0.01);
          if (zuGross.length) e('falsch', 'Pos. ' + zuGross.map(w => w.pos).join(', '), f, `Fräser Ø${de(zuGross[0].dc)} passt nicht in den Eckradius R${de(m.eckradius)}.`, `Fräser höchstens Ø${de(2 * m.eckradius)}`); else e('ok', 'Pos. ' + T.map(w => w.pos).join(', '), f, 'Feature ist abgedeckt.'); }
      }
      (m.senk || []).filter(s => s.t >= 0.6).forEach(s => {
        const fs = `Senkung Ø${de(s.d)} T${de(s.t)} an Ø${de(m.d)} (${m.n || 1}x)`, T = W.filter(w => hatD(text(w), s.d) || (!istBohr(w) && nah(w.dc, s.d)));
        if (!T.length) e('fehlt', '', fs, 'Die Senkung kommt in der Liste nicht vor.', 'Senkwerkzeug oder Zirkularfräsen ergänzen');
        else { const gr = T.filter(w => /fräs/i.test(w.typ || '') && w.dc && w.dc >= s.d); if (gr.length) e('falsch', 'Pos. ' + gr[0].pos, fs, `Fräser Ø${de(gr[0].dc)} ist nicht kleiner als die Senkung.`, 'kleineren Fräser wählen'); else e('ok', 'Pos. ' + T.map(w => w.pos).join(', '), fs, 'Senkung ist abgedeckt.'); }
      });
      if (m.status === 'warn') e('offen', '', f, 'Zeichnung und STEP weichen ab: ' + m.hinweis.join('; '), 'vor dem Kundentermin klären');
    });

    /* --- B. Rückwärts: Gehört jede Zeile der Liste zu einem echten Feature? --- */
    const passD = M.filter(m => m.typ === 'Passbohrung').map(m => m.d), bohrD = [...bedarf.values()].map(b => b.d);
    W.forEach(w => {
      const z = 'Pos. ' + w.pos, rs = rows(w);
      if (!rs.length) e('falsch', z, w.name, 'Werkzeug ohne Arbeitsschritt im Arbeitsplan.', 'Arbeitsschritt ergänzen oder Werkzeug streichen');
      if (istBohr(w) && w.dc) {
        const vor = passD.some(d => w.dc < d && w.dc >= d * 0.5);
        if (!bohrD.some(d => nah(d, w.dc)) && !vor) e('falsch', z, w.name, `Ø${de(w.dc)} kommt weder im STEP noch in der Zeichnung vor.`, 'Durchmesser prüfen (anderes Bauteil? Tippfehler?)');
        const xd = /D[CB]\d{3}-(\d\d)-(\d\d\.\d{3})/.exec(w.bestellcode || '');
        if (xd) { if (!nah(parseFloat(xd[2]), w.dc, 0.001)) e('falsch', z, w.name, `Bestellcode nennt Ø${de(parseFloat(xd[2]), 3)}, das Werkzeug soll Ø${de(w.dc)} bohren.`, 'Bestellcode korrigieren');
          if (w.tiefe && w.tiefe > parseInt(xd[1], 10) * w.dc + 0.5) e('falsch', z, w.name, `Tiefe ${de(w.tiefe)} ist mehr als ${parseInt(xd[1], 10)}xD (${de(parseInt(xd[1], 10) * w.dc)}).`, 'längere Ausführung wählen'); }
      }
      if (/reib/i.test(w.typ || '') && w.dc && !passD.some(d => nah(d, w.dc))) e('falsch', z, w.name, `Reibahle Ø${de(w.dc)} ohne passendes Passmaß in Zeichnung/STEP.`, 'Durchmesser prüfen');
      if (istGew(w) && !M.some(m => m.typ === 'Gewinde' && (text(w).replace(/\s/g, '').includes(gewName(m)) || (w.gewinde || '').replace(/\s/g, '').toLowerCase().startsWith(gewName(m))))) e('falsch', z, w.name, 'Dieses Gewinde steht nicht in der Zeichnung und passt zu keinem Kernloch im STEP.', 'Gewindegröße prüfen');
      if (w.sap || w.komponenten.some(k => k.sap)) e('offen', z, w.name, 'SAP-Nummer eingetragen: muss auf walter-tools.com bestätigt sein.', 'Skill walter-werkzeug-pruefen');
    });
    P.filter(p => p.pos != null && !W.some(w => w.pos === p.pos)).forEach(p => e('falsch', 'Nr. ' + p.nr, p.bearbeitung, `Arbeitsschritt verweist auf Pos. ${p.pos}, die es in der Werkzeugliste nicht gibt.`, 'Pos. korrigieren'));
    P.filter(p => p.pos == null).forEach(p => e('offen', 'Nr. ' + p.nr, p.bearbeitung, 'Arbeitsschritt ohne Werkzeug.', 'Pos. zuordnen'));
    const ord = { falsch: 0, fehlt: 1, offen: 2, ok: 3 }; E.sort((a, b) => ord[a.status] - ord[b.status]);
    return E;
  };
  FS.gegenZaehlen = E => ({ fehler: E.filter(x => x.status === 'falsch' || x.status === 'fehlt').length, offen: E.filter(x => x.status === 'offen').length, ok: E.filter(x => x.status === 'ok').length });

  FS.gegenAuftrag = function (S, mitBild) {
    const W = S.plan.werkzeuge.map(w => ({ pos: w.pos, name: w.name, typ: w.typ, aufgabe: w.aufgabe || undefined, familie: w.familie, bestellcode: w.bestellcode || undefined, dc: w.dc, z: w.z || undefined, tiefe: w.tiefe, ap: w.ap || undefined, ae: w.ae || undefined, gewinde: w.gewinde || undefined, komponenten: w.komponenten.map(k => k.bezeichnung) }));
    return `Du bist Prüfer. Eine Werkzeugliste mit Arbeitsplan wurde für ein Bauteil erstellt. Prüfe sie jetzt im umgekehrten Verfahren gegen die Zeichnung und das STEP-Inventar. Grundsatz: erst prüfen, dann antworten. Schreibe nie „passt“, ohne den Abgleich für diese Zeile wirklich gemacht zu haben.

${mitBild ? 'Im Anhang: die Bauteilzeichnung als Bild (Kundendaten geschwärzt). Lies die Maße dort selbst nach, verlasse dich nicht nur auf die Feature-Liste.' : 'Es ist kein Bild dabei, prüfe gegen die Daten.'}

Teil A, von der Liste zum Bauteil: Gehe JEDE Zeile des Arbeitsplans und JEDES Werkzeug einzeln durch. Gibt es das Feature in Zeichnung und STEP? Stimmen Durchmesser, Tiefe und Anzahl? Passt das Werkzeug zum Feature (Dc, Nutzlänge zur Tiefe, Fräser-Ø zum Eckradius, Aufmaß vor Passmaßen, Vorbohr-Ø zum Folgewerkzeug, Kernloch-Ø zum Gewinde)?
Teil B, vom Bauteil zur Liste: Gehe JEDE Bohrung, Senkung, jedes Gewinde, jede Tasche, Fase und jedes tolerierte Maß aus Zeichnung und STEP durch. Kommt es im Arbeitsplan vor? Zähle je Durchmesser: Anzahl im STEP gegen Summe im Arbeitsplan. Hat jedes Passmaß (H7 …) und jede feine Oberfläche ein Fertigwerkzeug?
Hinweise: Gewinde stehen im STEP als Kern-Ø (6,8 = M8, 8,5 = M10, 10,2 = M12, 11,45 = G1/4). Flache Zylinder um 0,5 mm sind Planansenkungen. L/D > 30 ist eine offene Frage an den Kunden. Ändere nichts, was eine Entscheidung des Anwenders ist; nenne es als Vorschlag.

Antworte NUR mit einem JSON-Objekt in genau dieser Form (deutsch):
{"ergebnis":"1-2 Sätze Gesamturteil",
 "zeilen":[{"zeile":"Pos. 20 oder Nr. 40","status":"ok|falsch|offen","feature":"","befund":"was genau geprüft wurde und was herauskam","vorschlag":""}],
 "fehlende_features":[{"feature":"","quelle":"Zeichnung|STEP","befund":"","vorschlag":""}]}
In "zeilen" muss jede Pos. der Werkzeugliste genau einmal vorkommen.

WERKZEUGLISTE:
${JSON.stringify(W)}
ARBEITSPLAN:
${JSON.stringify(S.plan.arbeitsplan)}
BAUTEILDATEN:
${JSON.stringify(FS.anonymDaten(S))}`;
  };
  FS.gegenAntwort = function (j, S) {
    if (typeof j === 'string') { const a = j.indexOf('{'), b = j.lastIndexOf('}'); if (a < 0 || b < 0) throw new Error('In der Antwort steht kein JSON-Block.'); try { j = JSON.parse(j.slice(a, b + 1)); } catch (x) { throw new Error('Der JSON-Block ist unvollständig oder beschädigt.'); } }
    if (!j || !Array.isArray(j.zeilen)) throw new Error('Die Antwort enthält keine geprüften Zeilen.');
    const t = v => v == null ? '' : String(v), st = v => /^ok/i.test(t(v)) ? 'ok' : /falsch|fehl/i.test(t(v)) ? 'falsch' : 'offen', E = [];
    j.zeilen.forEach(x => E.push({ status: st(x.status), zeile: t(x.zeile), feature: t(x.feature), befund: t(x.befund), vorschlag: t(x.vorschlag), quelle: 'Claude' }));
    (Array.isArray(j.fehlende_features) ? j.fehlende_features : []).forEach(x => E.push({ status: 'fehlt', zeile: '', feature: t(x.feature) + (x.quelle ? ' (' + t(x.quelle) + ')' : ''), befund: t(x.befund), vorschlag: t(x.vorschlag), quelle: 'Claude' }));
    const ungeprueft = S.plan.werkzeuge.filter(w => !E.some(e => new RegExp('(^|\\D)' + w.pos + '(\\D|$)').test(e.zeile)));
    ungeprueft.forEach(w => E.push({ status: 'offen', zeile: 'Pos. ' + w.pos, feature: w.name, befund: 'Claude hat zu dieser Pos. kein Prüfergebnis geliefert.', vorschlag: 'Gegenprüfung wiederholen oder von Hand prüfen', quelle: 'Claude' }));
    const ord = { falsch: 0, fehlt: 1, offen: 2, ok: 3 }; E.sort((a, b) => ord[a.status] - ord[b.status]);
    return { ergebnis: t(j.ergebnis), eintraege: E };
  };
})();
