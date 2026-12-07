/* Arbeitsordner statt Anhängen (Schritt 1) und „vereinfacht übergeben“ (Schritt 3).
   Ordner: Der Browser liest nur Namen und Größen der Dateien, nichts wird geöffnet oder hochgeladen. Claude holt sich die Unterlagen
   am PC des Anwenders selbst und arbeitet dort. Deshalb gibt es dafür keine Schwärzung, nur die Regel zu Kundennamen.
   Reine Funktionen ohne DOM. */
'use strict';
(function () {
  const PFAD = /^([A-Za-z]:[\\/]|\\\\[^\\]|~?\/)/;
  FS.arb = S => S.arb || {};
  FS.arbPfad = S => { const p = String(FS.arb(S).pfad || '').trim().replace(/^"(.*)"$/, '$1').slice(0, 260); return PFAD.test(p) ? p : ''; };
  FS.arbName = S => String(FS.arb(S).name || '').trim();
  FS.arbDa = S => !!(FS.arbPfad(S) || FS.arbName(S));
  /* nur der Ordner, nichts angehängt: dann braucht es keine Schwärzung */
  FS.nurOrdner = S => FS.arbDa(S) && !S.pdf && !S.stepAnon;
  FS.ARB_MAX = 80;
  const groesse = b => b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  FS.arbListe = function (S) {
    const l = FS.arb(S).liste || []; if (!l.length) return '';
    return l.slice(0, FS.ARB_MAX).map(d => '- ' + d.p + ' (' + groesse(d.s) + ')').join('\n') + (l.length > FS.ARB_MAX ? `\n- … und ${l.length - FS.ARB_MAX} weitere Dateien` : '');
  };
  FS.arbText = function (S) {
    if (!FS.arbDa(S)) return '';
    const p = FS.arbPfad(S), n = FS.arbName(S), l = FS.arbListe(S);
    return `ARBEITSORDNER AN MEINEM PC (nicht angehängt)
${p ? 'Pfad: ' + p : `Ordner „${n}“. Den vollständigen Pfad kennt der Browser nicht: such den Ordner an meinem PC, und findest du ihn nicht eindeutig, frag mich einmal nach dem Pfad.`}
Die Unterlagen zu diesem Bauteil liegen in diesem Ordner. Hol dir die Infos dort selbst (Zeichnung, STEP, Ablauf, Excel, PPT, was da ist), über deinen Zugriff auf meinen PC (Ordnerzugriff, Remote Control oder Computer Use). Hast du keinen Zugriff, sag es mir in der ersten Antwort. Neue Dateien und neue Fassungen speicherst du in denselben Ordner, überschreib nichts.
${l ? `Inhalt, wie ihn SKORTOOL gelistet hat (nur Namen, nichts geöffnet):\n${l}\n` : ''}KUNDENDATEN (verbindlich): Die Dateien im Ordner sind nicht geschwärzt. Lies sie, aber übernimm kundenbezogene Angaben (Kunde, Firma, Ansprechpartner, Bauteilname des Kunden, Zeichnungs- und Projektnummer des Kunden) nicht in neue Dateien, Dateinamen, Chat-Antworten oder an den Sandvik-Claude. Sprich von „Bauteil“ und nimm Platzhalter wie [KUNDE].`;
  };

  /* ---- Vereinfacht übergeben: nur freie Anweisungen, keine Vorgabenfelder ---- */
  FS.einfachAuftrag = function (S) {
    const n = FS.zeichnungSeiten(S), na = FS.ablaufSeiten(S), nr = FS.referenzSeiten(S), t = String(S.einfachText || '').trim();
    const anbei = [n ? `die geschwärzte Zeichnung (Zeichnung_geschwaerzt.pdf, ${n} ${n === 1 ? 'Seite' : 'Seiten'})` : '', S.stepAnon ? 'das STEP-Modell ohne Kundendaten (Bauteil_anonym.step)' : '', na ? `der bestehende Ablauf, geschwärzt (Ablauf_geschwaerzt.pdf)` : '', nr ? 'eine Referenz, geschwärzt (Referenz_geschwaerzt.pdf)' : ''].filter(Boolean);
    const ws = S.werkstoff ? 'Werkstoff: ' + S.werkstoff + (S.zustand ? ' (' + S.zustand + ')' : '') + (S.iso ? ', ISO ' + S.iso : '') + '.\n' : '';
    return `Auftrag aus SKORTOOL, vereinfacht übergeben. Dieser Chat gehört nur zu diesem Bauteil.

${anbei.length ? 'Anbei: ' + anbei.join(', ') + '. Kundendaten darin sind absichtlich entfernt, frag nicht danach und rate sie nicht.' : 'Keine Datei angehängt.'}
${FS.arbDa(S) ? '\n' + FS.arbText(S) + '\n' : ''}
${FS.projNr(S) ? 'Projekt-Nr. ' + FS.projNr(S) + '.\n' : ''}${ws}
MEINE ANWEISUNGEN
${t || 'Keine eigenen Anweisungen. Analysiere die Unterlagen, erkenne die Features selbst und lege eine Walter-Werkzeugempfehlung als Projekt-Excel an (Skill walter-projektliste-excel). Was nicht angegeben ist, entscheidest du und nennst es unter Annahmen.'}

Halte dich an meine Anweisungen. Was dort nicht steht, entscheidest du selbst und nennst es kurz als Annahme. Werkzeuge nur Walter, Standard vor Sonder. Bestellbezeichnungen und SAP-Nummern auf walter-tools.com prüfen (Skill walter-werkzeug-pruefen), nichts raten, Schnittdaten nur aus Walter GPS.
${FS.dateinamen(S)}${FS.etappen('')}`;
  };
  /* der Auftrag, der in Schritt 3 übergeben wird */
  FS.auftrag = S => S.einfach ? FS.einfachAuftrag(S) : FS.gesamtAuftrag(S);
})();
