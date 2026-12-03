/* Aufträge für Claude: Angaben des Anwenders, Gesamtauftrag für den eigenen Chat, Starttext, Folgeaufträge PPT / GPS / CutView.
   Der Scanner erkennt keine Features mehr und baut keinen Plan: das macht Claude im Chat aus Zeichnung und STEP.
   Reine Funktionen ohne DOM. */
'use strict';
(function () {
  /* ---- Angaben des Anwenders für Claude: Felder, fehlende Angaben, Text für den Auftrag ---- */
  FS.OFFEN = 'nicht angegeben – Claude entscheidet';
  /* Gruppen in der Reihenfolge, in der man ein Bauteil plant: was liegt vor, worauf wird gefertigt, wie wird gespannt, womit, worauf kommt es an */
  FS.GRUPPEN = [['teil', 'Werkstoff und Rohteil'], ['masch', 'Maschine und Kühlung'], ['spann', 'Aufspannung'], ['wkz', 'Werkzeuge und Strategie'], ['qual', 'Stückzahl und Qualität'], ['frei', 'Weitere Anmerkungen']];
  FS.VORGABEN = [
    { g: 'teil', k: 'rohteil', l: 'Rohteil', o: ['Stange / Vollmaterial', 'Sägeabschnitt', 'Schmiedeteil', 'Gussteil', 'Brennteil / Platte', 'vorbearbeitet'], frag: 1 },
    { g: 'teil', k: 'rohmass', l: 'Rohmaß / Aufmaß', ph: 'z. B. Ø125 x 25, 3 mm Aufmaß je Seite', breit: 1 },
    { g: 'masch', k: 'maschine', l: 'Maschine / Aufnahme', ph: 'z. B. Mazak Integrex, HSK-A100', frag: 1 },
    { g: 'masch', k: 'kuehlung', l: 'Kühlung', o: ['Emulsion mit Innenkühlung', 'Emulsion nur außen', 'MMS', 'trocken'], frag: 1 },
    { g: 'spann', k: 'spannAnz', l: 'Anzahl Spannungen', o: ['1', '2', '3', '4 oder mehr'], frag: 1 },
    { g: 'spann', k: 'spannmittel', l: 'Spannmittel', ph: 'z. B. Dreibackenfutter' },
    { g: 'spann', k: 'spannAuf', l: 'Aufteilung der Spannungen', ph: 'z. B. OP10 Außenkontur und Vorderseite, OP20 Rückseite und Bohrbild', frag: 1, breit: 1 },
    { g: 'wkz', k: 'sonder', l: 'Sonderwerkzeuge', o: ['nein, nur Katalogwerkzeuge', 'nur wenn absolut nötig', 'ja, wenn es Zeit oder Werkzeuge spart'], frag: 1 },
    { g: 'wkz', k: 'gewinde', l: 'Gewinde herstellen', o: ['fräsen', 'bohren', 'formen'], frag: 1 },
    { g: 'wkz', k: 'ziel', l: 'Ziel der Auslegung', o: ['kürzeste Bearbeitungszeit', 'niedrige Werkzeugkosten', 'höchste Prozesssicherheit', 'möglichst wenige Werkzeuge'], frag: 1, breit: 1 },
    { g: 'qual', k: 'stueck', l: 'Stückzahl / Losgröße', ph: 'z. B. 500 Stk. im Jahr, Lose zu 50', frag: 1, breit: 1 },
    { g: 'qual', k: 'schwerpunkt', l: 'Schwerpunkte bei Toleranz und Oberfläche', ph: 'z. B. Ø30 H7 und Ra 0,8 sind kritisch', breit: 1 },
    { g: 'frei', k: 'frei', l: 'Weitere Anmerkungen', lang: 1, breit: 1, ph: 'Alles, was Claude sonst wissen soll. Bitte keine Kundendaten.' },
  ];
  FS.vorgabeWert = (S, k) => String((S.vorgaben || {})[k] || '').trim();
  FS.vorgabenFehlt = S => FS.VORGABEN.filter(f => f.frag && !FS.vorgabeWert(S, f.k));
  FS.vorgabenDaten = function (S) { const o = {}; FS.VORGABEN.forEach(f => { const v = FS.vorgabeWert(S, f.k); if (v || !f.lang) o[f.l] = v || FS.OFFEN; }); return o; };
  FS.projNr = S => String(S.projnr || '').trim().replace(/[\\/:*?"<>|]/g, '');
  FS.kundenNr = S => String(S.kundennr || '').trim();
  FS.projName = S => 'Projekt ' + (FS.projNr(S) || 'xxxx');
  const werkstoff = S => (S.werkstoff ? S.werkstoff + (S.zustand ? ' (' + S.zustand + ')' : '') + (S.iso ? ', ISO-Gruppe ' + S.iso : '') : FS.OFFEN.replace('Claude entscheidet', 'aus der Zeichnung lesen, sonst nachfragen'));
  FS.vorgabenText = function (S) {
    const d = FS.vorgabenDaten(S), offen = Object.values(d).filter(v => v === FS.OFFEN).length;
    return `ANGABEN DES ANWENDERS (verbindlich, sie gehen vor den Standardregeln in diesem Auftrag):
- Projekt-Nr.: ${FS.projNr(S) || 'noch keine (Platzhalter xxxx)'}
${FS.kundenNr(S) ? '- Kunden-Nr.: ' + FS.kundenNr(S) + '\n' : ''}- Werkstoff: ${werkstoff(S)}
${Object.keys(d).map(k => '- ' + k + ': ' + d[k].replace(/\s*\n\s*/g, ' / ')).join('\n')}
${offen ? `Wo „${FS.OFFEN}“ steht, entscheide selbst, was für Bauteil, Werkstoff und Fertigung am sinnvollsten ist. Frag dazu nicht nach. Nenne jede dieser Entscheidungen mit kurzer Begründung in der Liste „Annahmen“.` : 'Alle Angaben sind gemacht. Weichst du trotzdem von einer ab, begründe das in der Liste „Annahmen“.'}
Sonderwerkzeuge: Bei „nein“ nur Katalogwerkzeuge einplanen und Features, die damit nicht gehen, als offenen Punkt nennen. Bei „nur wenn absolut nötig“ jedes Sonderwerkzeug in den Bemerkungen begründen. Die Aufteilung der Spannungen und das Rohteil bestimmen die OPs und das Aufmaß (Schmiede- und Gussteile: Schruppen der Roh-Haut einplanen).`;
  };

  /* ---- Zählhilfe aus dem STEP: nur Zahlen, keine Namen. Geht als Anhang im Auftrag mit, die Features bestimmt Claude selbst. ---- */
  FS.stepInventar = function (st) {
    if (!st) return null;
    return { rohteil_vorschlag: st.rohteil, abmessungen_mm: st.mass, kreuzbohrungen: st.kreuz,
      bohrungen: st.bohrungen.map(g => ({ d: g.d, anzahl: g.n, durch: g.durch, tiefe: g.durch ? undefined : g.tiefe, l_zu_d: g.ld, achse: g.achse, lochkreis: g.lk || undefined, senkungen: g.senk.length ? g.senk : undefined, kernloch_fuer: g.gewinde || undefined })),
      aussendurchmesser: st.aussen.map(a => ({ d: a.d, laenge: a.laenge, achse: a.achse })), taschen_absaetze: st.boeden.map(b => ({ art: b.art, l: b.l, b: b.b, tiefe: b.tiefe, eckradius: b.eckradius, anzahl: b.n, achse: b.achse })),
      fasen: st.fasen.map(f => ({ laenge: f.laenge, winkel: Math.round(f.winkel), d: f.dmax, innen: f.innen })), innenradien: [...new Set(st.radien.filter(r => r.innen).map(r => r.r))] };
  };

  /* ---- Der Gesamtauftrag: reist als Auftrag_Claude.txt und in der Zwischenablage in den eigenen Chat ---- */
  FS.NAECHSTE = `A) PPT erstellen: Walter-Übersichts-PPT aus der Excel (Skills walter-werkzeugplan-ppt, walter-ppt-schnittdaten, walter-ppt-praesentationsreif).
B) GPS-Schnittdaten holen und in die Excel eintragen (Skill walter-gps-schnittdaten).
C) Ablauf in CutView 5 eintragen: Werkzeuge, Arbeitsplan, Zeitberechnung (Skill cutview-ablauf).`;
  FS.EXCEL_AUFBAU = `EXCEL-AUFBAU (Skill walter-projektliste-excel, hell und schlicht):
Tabelle1: Zeile 1 „Werkzeugempfehlung“, Zeile 2 nur „Projekt <Nr.>“, Zeile 3 „CutView <Nr.>“ sobald es eine CutView-Berechnung gibt (sonst leer), Zeile 4 „Kunden-Nr. <Nr.>“ nur wenn ich sie angebe (nur die Nummer), sonst keine Kunden-, Bauteil- oder Werkstoffangaben in der Excel. Darunter Einstellungen (F5 Werkzeugsätze, darunter Bohrer, Fräser und WP-Halter je Satz, Plattensätze je Halter, Aufnahmen/Sonstiges je Satz; als Namen Saetze, Faktor_Bohrer, Faktor_Fraeser, Faktor_WP, Plattensaetze, Faktor_Sonst) und Übersicht, Kopfzeile in Zeile 11, Daten ab Zeile 12. Spalten: B Pos., C SAP, D Stk., E Gr., F Typ (Bohrer, Fräser, WP-Halter, Wendeplatte, Aufnahme, Sonstiges), G Bestellbezeichnung, H GPS-Daten, I Schnittdaten (Richtwerte, Katalogwerte, GPS geprüft, Manuell eingefügt), J Auswahl (Standard, aus Katalog, Sonder, wird nicht mehr gebraucht, Platzhalter (in PPT ausgeblendet)), K kW · Nm, L Standzeit min, M Bemerkungen, N ✦ (☐/☑), O ✦ für Claude, P je Wkz., Q Min.-menge, R Menge manuell. I, J, N und F als Dropdown.
- Je Werkzeug eine fette Gruppenzeile (C 5168847, D immer 1), darunter die Komponenten mit Gr. = Pos. der Gruppe. Pos. in Zehnerschritten. Keine Leerzeilen zwischen Gruppen, B:E wird per Copy & Paste ins SAP übernommen.
- Stk. der Komponenten ist die fertige Bestellmenge als Formel: je Wkz. × Werkzeugsätze × Faktor des Typs, Wendeplatten je Wkz. (Plattensitze, beim Igelfräser alle) × Halter der Gruppe × Plattensätze, aufgerundet auf die Min.-menge. Menge manuell ersetzt die Rechnung.
- Schnittdaten setzt du: Richtwerte, Katalogwerte, nach GPS „GPS geprüft“. GPS-Daten als „Z … · vc … · fz/fn … · ap …“ (Z bei Fräsern und Bohrern), Leistung und Drehmoment in K mit Quelle („GPS“ oder „CV“), Standzeit in Minuten in L. Eigene Hinweise in „✦ für Claude“.
- Bemerkung (M) mit „G“ am Anfang, z. B. „G / Werkzeug passt“: Diese Position habe ich selbst geprüft und freigegeben (Zelle per bedingter Formatierung hellgrün, Eingabemeldung erklärt es). Das G setze nur ich. Änderst du an so einer Position etwas am Werkzeug (Bestellbezeichnung, SAP, Komponenten), nimm das G samt „ / “ heraus, der Text danach bleibt, und nenn es mir.
- Spalten N bis R sind intern und als Gruppe ausblendbar; zum Teilen gibt es eine eigene Fassung „<Projekt> (Teilen).xlsx“ ohne diese Spalten (erstelle ich nur auf Auftrag). Eingabefelder sind für einen Blattschutz entsperrt, das Kennwort setze ich selbst.
- ✦ in N setzt nur ich: in jeder Zeile ☐, du setzt nie ☑. Werkzeuge, die nicht mehr gebraucht werden, kommen ins Blatt Archiv.
- Hell, Apple-like, wenig Farbe; Platzhalter grau kursiv, Sonder rot.`;
  FS.teilenAuftrag = function (S) {
    const n = FS.projName(S);
    return `Teilen-Fassung der Projekt-Excel für Kollegen erstellen.
${FS.rahmenKurz(S)}${FS.excelQuelle(S)}
Bitte:
1. Nimm die neueste Projekt-Excel und speichere daraus eine Kopie „${n} (Teilen).xlsx“ in denselben Ordner. Die Hauptdatei bleibt unverändert.
2. In der Kopie: Stk. (D) und die Übersicht als Werte statt Formeln, Spalten N bis R (✦, ✦ für Claude, je Wkz., Min.-menge, Menge manuell) leeren und ausblenden, interne Kachel „✦ manuell geändert“ und Einstellungen B5:F10 entfernen (stattdessen „Bestellmengen für <n> Werkzeugsätze“), Blätter Archiv und Legende durch eine kurze Legende ohne Claude-Hinweise ersetzen, Dropdowns und Eingabemeldungen entfernen.
3. Blattschutz für Tabelle1 und Legende sowie Arbeitsmappenschutz einschalten, Filtern und Sortieren erlaubt. Ein Kennwort setze ich selbst, setz keins, außer ich nenne dir eins.
Am schnellsten mit dem Generator aus dem Skill walter-projektliste-excel: python3 excel_teilen.py "${n}.xlsx" (Mengen kommen aus den in Excel gespeicherten Werten). Geht das am PC nicht, die Schritte per Computer Use in Excel machen.
4. Kurz melden: Dateiname, Anzahl Positionen, und dass die Claude-Spalten wirklich leer sind. Hinweis an mich: Excel-Schutz verhindert nur versehentliches Ändern, die Teilen-Fassung enthält deshalb gar keine internen Daten.`;
  };
  FS.dateinamen = S => `DATEINAMEN: Excel „${FS.projName(S)}.xlsx“, PPT „${FS.projName(S)} Werkzeugplan V1.pptx“, neue Fassungen als V2, V3 …${FS.projNr(S) ? '' : ' Die Projekt-Nr. kenne ich noch nicht, nimm xxxx, ich benenne um.'}`;
  FS.zeichnungSeiten = S => S.pdf ? S.pdf.pages.filter(p => p.art !== 'ablauf' && p.art !== 'referenz').length : 0;
  FS.ablaufSeiten = S => S.pdf ? S.pdf.pages.filter(p => p.art === 'ablauf').length : 0;
  FS.referenzSeiten = S => S.pdf ? S.pdf.pages.filter(p => p.art === 'referenz').length : 0;
  /* ---- Ausgangspunkt: bestehende Chats, aus denen das Projekt entstanden ist, und Referenz am PC des Anwenders ---- */
  FS.herkunft = function (S) {
    const h = S.herkunft || {}, roh = String(h.chats || '').split(/[\s,;]+/).filter(Boolean);
    const chats = [...new Set(roh.map(FS.chatLinkPruefen).filter(Boolean))];
    return { chats, falsch: roh.filter(x => !FS.chatLinkPruefen(x)), ordner: String(h.ordner || '').trim(), datei: String(h.datei || '').trim(), aehnlich: String(h.aehnlich || '').trim().replace(/\s*\n\s*/g, ' / ') };
  };
  FS.herkunftDa = S => { const h = FS.herkunft(S); return !!(h.chats.length || h.ordner || h.datei || h.aehnlich || FS.referenzSeiten(S)); };
  FS.herkunftText = function (S) {
    const h = FS.herkunft(S); if (!FS.herkunftDa(S)) return '';
    const t = ['AUSGANGSPUNKT UND REFERENZ'];
    if (h.chats.length) t.push(`Dieses Projekt ist aus ${h.chats.length === 1 ? 'diesem Chat' : 'diesen Chats'} entstanden:
${h.chats.map(c => '- ' + c).join('\n')}
Lies ${h.chats.length === 1 ? 'ihn' : 'sie'} zuerst über die Suche in früheren Chats und übernimm, was dort schon geklärt ist: Entscheidungen, Werkzeuge, Annahmen und offene Punkte. Was dort entschieden wurde, gilt, außer es widerspricht den Angaben oben. Kannst du einen Chat nicht öffnen, bitte mich einmal, die wichtigen Teile hier einzufügen.`);
    const nr = FS.referenzSeiten(S);
    if (nr) t.push(`Angehängt ist eine ähnliche Referenz, geschwärzt (Referenz_geschwaerzt.pdf, ${nr} ${nr === 1 ? 'Seite' : 'Seiten'})${h.aehnlich && !h.datei ? '. Ähnlich ist: ' + h.aehnlich : ''}. Kundendaten darin sind absichtlich entfernt, rate sie nicht.`);
    if (h.ordner || h.datei) t.push(`Referenz an meinem Windows-PC${h.ordner ? ': Ordner ' + h.ordner : ''}.${h.ordner ? ' Dort liegen frühere, ähnliche Projekte (Excel, PPT, CutView). Sieh nach, wenn ein Bauteil oder eine Bearbeitung ähnlich ist.' : ''}${h.datei ? ` Besonders ähnlich ist ${h.datei}${h.ordner ? ' in diesem Ordner' : ''}${h.aehnlich ? ': ' + h.aehnlich : ''}.` : ''}`);
    else if (h.aehnlich && !nr) t.push('Ähnliches früheres Projekt: ' + h.aehnlich + '. Frag mich einmal, wo die Dateien dazu liegen.');
    if (h.ordner || h.datei) t.push('KUNDENNAMEN IN DER REFERENZ (verbindlich): Die Projekte im Referenzordner darfst du lesen und nutzen, Werkzeuge, Abläufe, Arbeitspläne und Schnittdaten sind kein Problem. Kundenbezogene Namen darin (Kunde, Firma, Ansprechpartner, Projektname, Projekt- und Zeichnungsnummer, Bauteilbenennung des Kunden) übernimmst du nicht: nicht in neue Dateien, nicht in den Chat, nicht in Dateinamen und nicht an den Sandvik-Claude. Sprich von „Referenzprojekt“ statt den Namen zu nennen.');
    if (h.ordner || h.datei || h.aehnlich || nr) t.push('Nimm die Referenz als Vorlage für Aufbau, Strategie und Werkzeugwahl. Übernimm Maße, Anzahlen, Werkzeuge und Schnittdaten nur, wo sie zu diesem Bauteil passen, und prüfe Übernommenes wie alles andere (SAP auf walter-tools.com, Schnittdaten aus GPS). Nenne in den Annahmen, was du aus der Referenz übernommen hast. Ändere an der Referenz nichts.');
    return '\n\n' + t.join('\n');
  };

  /* ---- Arbeiten in Etappen: Kontingent und Kontext reichen oft nicht für alles auf einmal ---- */
  FS.etappen = (was) => `

IN ETAPPEN ARBEITEN (Kontingent und Kontext)
Das wird viel Arbeit und braucht viele Tokens. Arbeite trotzdem selbstständig und ohne Rückfrage durch, bis alles fertig ist. Halte dich dabei daran:
- Gliedere die Arbeit in Zwischenschritte${was ? ' (' + was + ')' : ''}. Nach jedem Zwischenschritt sicherst du den Stand: geänderte Dateien als Zwischenstand speichern und im Chat einen kurzen Block „STAND – hier geht es weiter“ schreiben (erledigt, gespeicherte Dateien, nächster Schritt, offene Punkte). Danach machst du sofort mit dem nächsten Zwischenschritt weiter, ohne auf mich zu warten.
- Prüfe vor jedem Zwischenschritt, ob dein Kontingent und der Platz in diesem Chat dafür noch reichen. Halte nur an, wenn es wirklich knapp wird oder eine Angabe zwingend fehlt. Dann schließt du den laufenden Zwischenschritt sauber ab, statt mittendrin aufzuhören, und sagst es mir.
- Schreibe ich nach einem Abbruch „weiter“, machst du beim letzten STAND weiter, nicht von vorn. Muss ich in einen neuen Chat wechseln, reichen dort der letzte STAND-Block und die Zwischendateien.`;
  FS.gesamtAuftrag = function (S) {
    const n = FS.zeichnungSeiten(S), na = FS.ablaufSeiten(S), inv = FS.stepInventar(S.step); const nurAblauf = !n && !S.stepAnon && na > 0;
    const nref = FS.referenzSeiten(S); const anbei = [n ? `die geschwärzte Zeichnung als PDF (Zeichnung_geschwaerzt.pdf, ${n} ${n === 1 ? 'Seite' : 'Seiten'}, nur Bilder, kein Text)` : '', S.stepAnon ? 'das STEP-Modell ohne Kundendaten (Bauteil_anonym.step)' : '', na ? `der bestehende Ablauf des Kunden, ebenfalls geschwärzt (Ablauf_geschwaerzt.pdf, ${na} ${na === 1 ? 'Seite' : 'Seiten'})` : '', nref ? `eine ähnliche Referenz, geschwärzt (Referenz_geschwaerzt.pdf, ${nref} ${nref === 1 ? 'Seite' : 'Seiten'})` : ''].filter(Boolean);
    return `Starte den Gesamtablauf für dieses Bauteil. Dieser Chat gehört nur zu diesem Bauteil.

Anbei: ${anbei.join(' und ') || 'keine Datei'}.
${n && S.stepAnon ? '' : nurAblauf ? 'Es gibt weder Zeichnung noch STEP. Die Excel-Ausarbeitung entsteht nur aus dem bestehenden Ablauf.\n' : (n ? 'Es gibt kein STEP-Modell. Anzahlen und Tiefen kommen nur aus der Zeichnung, was dort nicht eindeutig ist, bleibt offen.\n' : 'Es gibt keine Zeichnung. Passungen, Gewinde, Toleranzen und Oberflächen sind nicht bekannt und bleiben offen.\n')}${na ? `BESTEHENDER ABLAUF: Der angehängte Ablauf (Arbeitsplan, Werkzeugliste oder Zeitstudie des Kunden) ist der Ausgangsstand. Lies ihn ${nurAblauf ? 'ganz' : 'vor Schritt 1 ganz'}: Aufspannungen, Reihenfolge, Werkzeuge mit Schnittdaten und Zeiten. Übernimm, was gut ist, und begründe jede Abweichung. Für Fremdwerkzeuge darin den passenden Walter-Ersatz suchen (Skills walter-werkzeugvergleich und walter-werkzeuge-optimieren). Lege in der Excel ein Blatt „Vergleich Ablauf“ an (Pos. alt, Werkzeug alt, Walter neu, Änderung, Begründung). Was im Ablauf fehlt oder nicht zur Zeichnung passt, kommt auf die Liste der offenen Punkte.
` : ''}Kunde, Bauteilname, Zeichnungs- und Projektnummer sind absichtlich entfernt: ${nurAblauf ? 'im Ablauf geschwärzt.' : `in der Zeichnung${na ? ' und im Ablauf' : ''} geschwärzt, im STEP geleert.`} Frag nicht danach, suche nicht danach und versuche nicht, Geschwärztes zu erraten.

${FS.vorgabenText(S)}${FS.herkunftText(S)}

${nurAblauf ? `TEIL 1: EXCEL-AUSARBEITUNG NUR AUS DEM BESTEHENDEN ABLAUF
Es gibt keine Zeichnung und kein STEP. Grundlage ist allein der angehängte Ablauf. Arbeite ohne Zwischenfragen bis zur fertigen Excel durch. Rate nichts.
1. Ablauf vollständig lesen: Aufspannungen, Reihenfolge, Bearbeitungen, Werkzeuge (Bezeichnung, Hersteller, Ø, Schneidenzahl, Länge), Schnittdaten und Zeiten. Übernimm Maße und Anzahlen unverändert. Was nicht im Ablauf steht (z. B. Tiefen, Toleranzen, Oberflächen), bleibt offen und kommt auf die Liste der offenen Punkte.
2. Skill walter-werkzeugvergleich: für jedes Fremdwerkzeug den passenden Walter-Ersatz finden. Walter-Werkzeuge im Ablauf auf Nachfolger und Alternativen prüfen.
3. Skill walter-werkzeuge-optimieren: den ganzen Prozess durchgehen, Sonderwerkzeuge erkennen, Werkzeuge zusammenlegen, wo es sicher geht. Jede Änderung gegenüber dem Ablauf begründen.
4. Skill walter-werkzeug-pruefen: jede Bestellbezeichnung und jede SAP-Nummer auf walter-tools.com im Browser prüfen. Nichts aus dem Gedächtnis, keine SAP-Nummer raten. Was sich nicht bestätigen lässt, bleibt leer und kommt auf die Liste der offenen Punkte.
5. Skill sandvik-fable-onlinehilfe: bei Unsicherheit, wiederholten Fehlern oder Sandvik-internen Fragen den Sandvik-Claude zu Rate ziehen. Dorthin nur anonyme Daten geben.
6. Skill walter-projektliste-excel: das geprüfte Ergebnis als Projekt-Excel im neuen Aufbau anlegen (siehe EXCEL-AUFBAU unten). Dazu die Blätter Arbeitsplan (Nr., OP, Bearbeitung, Anzahl, Pos., Bemerkung), Vergleich Ablauf (Pos. alt, Werkzeug alt, Walter neu, Änderung, Begründung) und Annahmen / offene Punkte. Ohne Geometrie gibt es kein Blatt Features und keine Gegenprüfung. GPS-Daten (Spalte H) bleiben leer, bis GPS gelaufen ist. Schnittdaten aus dem Ablauf nur im Blatt Vergleich Ablauf als „alt“ nennen.` : `TEIL 1: ANALYSE BIS ZUR EXCEL MIT ABLAUF
Es gibt keine vorbereitete Feature-Liste. Du erkennst die Features selbst und arbeitest ohne Zwischenfragen bis zur fertigen Excel durch. Rate nichts.
1. Features erkennen. Lies jede Seite der Zeichnung${n > 1 ? ' (alle ' + n + ' Seiten, auch Schnitte, Details und Tabellen)' : ''} und werte das STEP aus (Zylinder-, Kegel- und ebene Flächen, am besten per Code). Erfasse jede Bohrung, Senkung, jedes Gewinde, jedes Passmaß, jede Tasche, Nut, Kontur und Fase mit Durchmesser, Tiefe, Anzahl, Toleranz und Oberfläche. Zähle jede Bohrung einzeln nach, bevor du eine Anzahl schreibst. Gewinde stehen im STEP als Kern-Ø (6,8 = M8, 8,5 = M10, 10,2 = M12, 11,45 = G1/4 …). Sehr flache Zylinder (ca. 0,5 mm) sind Planansenkungen. L/D über 30 als offene Frage markieren.
2. Zeichnung gegen STEP abgleichen. Übernimm Durchmesser, Tiefen und Anzahlen unverändert und runde nichts. Wo sich beide widersprechen oder etwas nicht sicher lesbar ist, schreib es als offenen Punkt auf.
3. Skill drehfraes-bearbeitungsplan: Bearbeitungsplan in Aufspannungen (OP10, OP20 …) mit Walter-Werkzeugliste, Machbarkeit und Kollision prüfen. Jedes Feature braucht einen Arbeitsschritt mit Werkzeug, jedes Passmaß ein Fertigwerkzeug.
4. Skill walter-werkzeug-pruefen: jede Bestellbezeichnung und jede SAP-Nummer auf walter-tools.com im Browser prüfen. Nichts aus dem Gedächtnis, keine SAP-Nummer raten. Was sich nicht bestätigen lässt, bleibt leer und kommt auf die Liste der offenen Punkte.
5. Skill walter-werkzeuge-optimieren: den ganzen Prozess durchgehen, Sonderwerkzeuge erkennen, Werkzeuge zusammenlegen, wo es sicher geht.
6. Skill bearbeitung-gegen-step-pruefen: die fertige Liste rückwärts gegen STEP und Zeichnung prüfen (fehlende Bearbeitungen, Durchmesser, Tiefen, Anzahl).
7. Skill sandvik-fable-onlinehilfe: bei Unsicherheit, wiederholten Fehlern oder Sandvik-internen Fragen den Sandvik-Claude zu Rate ziehen. Dorthin nur anonyme Daten geben.
8. Skill walter-projektliste-excel: das geprüfte Ergebnis als Projekt-Excel im neuen Aufbau anlegen (siehe EXCEL-AUFBAU unten). Dazu die Blätter Arbeitsplan (Nr., OP, Bearbeitung, Feature, Anzahl, Pos., Bemerkung), Features, Gegenprüfung und Annahmen / offene Punkte. GPS-Daten (Spalte H) bleiben leer, bis GPS gelaufen ist. Gib keine Schnittdaten aus dem Gedächtnis an.`}

Werkzeuge: nur Walter, Standard vor Sonder. Bewährte Familien als Startpunkt: Bohren VHM DC160 Advance, Wendeplattenbohrer D4140, Fräsen VHM MD340 Supreme / MC230 Xill·tec / MC326 Supreme, Eckfräser Xtra·tec XT M5130, Gewindefräser TD610 / TC620, Gewindebohrer TD117, Reibahle F2171, Feinbohren B5115, Fasen MC500 / MC501, Drehen Tiger·tec Gold. MC232 Perform ist ausgelaufen. Passbohrungen bis ca. 3xD vorbohren und zirkular fräsen, zu klein für den Fräser: reiben.

${FS.EXCEL_AUFBAU}
${FS.dateinamen(S)}

TEIL 2: WENN DIE EXCEL MIT DEM ABLAUF STEHT
Gib mir die Excel, dazu kurz: erkannte Features, Annahmen, offene Punkte und was du auf walter-tools.com geprüft hast. Frag mich dann genau einmal, womit es weitergeht:
${FS.NAECHSTE}
Starte keinen dieser Schritte ohne meine Antwort. Nach jedem erledigten Schritt bietest du die übrigen wieder an. Dafür gilt:
- PPT: Kundendaten kennst du nicht. Setze die Platzhalter [KUNDE], [BAUTEIL], [ZEICHNUNGSNR]${FS.projNr(S) ? ', als Projekt-Nr. ' + FS.projNr(S) : ', [PROJEKTNR]'}, ich ersetze sie selbst in PowerPoint. Zeichnungsausschnitte nur aus der geschwärzten Zeichnung.
- GPS: Werte in Tabelle1 Spalte H der Gruppenzeile („Z … · vc … · fz/fn … · ap …“), Schnittdaten (I) auf „GPS geprüft“, Leistung und Drehmoment in Spalte K („GPS  … kW · … Nm“), Standzeit in min in Spalte L, dazu ein Blatt Schnittdaten. Gibt es schon eine PPT, die Werte mit walter-ppt-schnittdaten auch dort eintragen.
- CutView: braucht Schnittdaten. Fehlen die GPS-Werte noch, frag mich, ob zuerst GPS laufen soll.
${FS.etappen((FS.herkunftDa(S) ? 'Chats und Referenz gelesen, ' : '') + (nurAblauf ? 'Ablauf gelesen, Walter-Ersatz gefunden, Werkzeuge geprüft, Excel fertig' : 'Features erkannt, Plan mit Aufspannungen, Werkzeuge geprüft, Gegenprüfung, Excel fertig'))}
${inv ? `
ANHANG: ZÄHLHILFE AUS DEM STEP
Vom Scanner lokal aus der Geometrie gelesen, ungeprüft, nur Zahlen. Nimm sie zum Gegenzählen. Maßgeblich sind Zeichnung und STEP selbst.
${JSON.stringify(inv)}` : ''}`;
  };

  /* ---- Neuer Claude-Chat: kurzer Starttext für claude.ai/new?q=…, der lange Auftrag reist als Datei und in der Zwischenablage mit ---- */
  FS.chatStart = function (S, dateien) {
    return `Feature-Scanner: neues Bauteil${S.werkstoff ? ', Werkstoff ' + S.werkstoff : ''}. Dieser Chat ist die Sammelstelle für dieses Bauteil.
${FS.herkunft(S).chats.length ? 'Das Projekt ist aus ' + (FS.herkunft(S).chats.length === 1 ? 'einem früheren Chat' : FS.herkunft(S).chats.length + ' früheren Chats') + ' entstanden, die Links stehen im Auftrag.\n' : ''}Dieser Chat soll mit Opus und Denkaufwand „Hoch“ laufen. Bist du ein anderes Modell, sag mir das in der ersten Zeile, damit ich umstelle.

Bevor du anfängst: Bitte mich hier im Chat, dir diese Dateien anzuhängen, und warte, bis sie da sind:
${dateien.map(d => '- ' + d).join('\n')}
${FS.zeichnungSeiten(S) || S.stepAnon ? 'Die Zeichnung ist geschwärzt, im STEP-Modell sind die Kundendaten entfernt.' : 'Der Ablauf ist geschwärzt. Es gibt keine Zeichnung und kein STEP, die Excel entsteht nur aus dem Ablauf.'} Fehlt danach noch eine Datei, frag gezielt nach genau dieser. Sind alle schon an dieser Nachricht angehängt, frag nicht noch einmal.
Der vollständige Auftrag steht in Auftrag_Claude.txt. Lies ihn ganz, sag mir kurz, welche Dateien angekommen sind, und arbeite ihn dann ab: ${FS.zeichnungSeiten(S) || S.stepAnon ? 'Features selbst erkennen, Ablauf und Werkzeuge festlegen, Excel anlegen.' : 'Ablauf lesen, Walter-Werkzeuge festlegen, Excel anlegen.'}
Arbeite selbstständig bis zum Ende durch. Schreib nach jedem Zwischenschritt einen kurzen Block „STAND – hier geht es weiter“ und mach ohne Rückfrage weiter, damit wir nach einem Abbruch dort weitermachen können.
Sobald die Excel mit dem Ablauf steht, fragst du mich, ob es mit PPT, GPS-Schnittdaten oder CutView weitergeht. Kundendaten sind absichtlich entfernt, frag nicht danach.`;
  };
  FS.chatUrl = text => 'https://claude.ai/new?q=' + encodeURIComponent(text);

  /* ---- Folgeaufträge für denselben Chat. Sie beziehen sich auf die Excel, die Claude dort angelegt hat. ---- */
  const kopfzeile = S => `${FS.projNr(S) ? 'Projekt-Nr. ' + FS.projNr(S) + ' (Dateinamen „' + FS.projName(S) + ' …“). ' : ''}Werkstoff: ${werkstoff(S)}.${FS.vorgabeWert(S, 'maschine') ? ' Maschine: ' + FS.vorgabeWert(S, 'maschine') + '.' : ''}`;
  FS.KD_FELDER = [['kunde', '[KUNDE]'], ['teil', '[BAUTEIL]'], ['zng', '[ZEICHNUNGSNR]'], ['proj', '[PROJEKTNR]']];
  FS.pptAuftrag = function (S) {
    const kd = S.kd || {}, mit = !!kd.mit && FS.KD_FELDER.some(f => kd[f[0]]);
    const kopf = mit
      ? 'Kopfdaten für Titelfolie und Fußzeile: ' + [['Kunde', kd.kunde], ['Bauteil', kd.teil], ['Zeichnungs-Nr.', kd.zng], ['Projekt-Nr.', kd.proj]].filter(x => x[1]).map(x => x[0] + ' ' + x[1]).join(', ') + '.'
      : (FS.projNr(S) ? 'Projekt-Nr. ' + FS.projNr(S) + ' auf Titelfolie und Fußzeile. Kunde, Bauteilname und Zeichnungsnummer kennst du nicht. Setze dafür genau diese Platzhalter ein: [KUNDE], [BAUTEIL], [ZEICHNUNGSNR].' : 'Kunde, Bauteilname, Zeichnungs- und Projektnummer kennst du nicht. Setze dafür überall genau diese Platzhalter ein: [KUNDE], [BAUTEIL], [ZEICHNUNGSNR], [PROJEKTNR].') + ' Frag nicht danach und rate nichts, ich ersetze sie selbst in PowerPoint.';
    return `Weiter mit der PPT. Erstelle die Walter-Übersichts-PPT zu diesem Bauteil. Nutze die Skills walter-werkzeugplan-ppt, walter-ppt-schnittdaten und danach walter-ppt-praesentationsreif.

${FS.rahmenKurz(S)}${FS.excelQuelle(S)} Gebraucht werden Tabelle1, Arbeitsplan und Gegenprüfung, dazu die geschwärzte Zeichnung.
${kopfzeile(S)}
${kopf}
${FS.pptVorhanden(S) ? FS.pptVorhanden(S) + ' Fehlende Positionen mit dem Skill walter-ppt-positionen-nachtragen ergänzen, vorhandene Folien nur anpassen, wo sich etwas geändert hat.\n' : ''}${FS.gpsDa(S) ? 'Der GPS-Lauf ist gemacht. Die Werte stehen in der Excel (Tabelle1 Spalte H und Blatt Schnittdaten). Trage sie mit dem Skill walter-ppt-schnittdaten in die Schnittdaten-Tabellen aller T-Folien ein.' : 'Stehen in der Excel schon GPS-Werte (Tabelle1 Spalte H, Blatt Schnittdaten), dann mit dem Skill walter-ppt-schnittdaten eintragen. Sonst die Schnittdaten-Tabellen leer lassen, nichts schätzen. Sie werden nach dem GPS-Lauf gefüllt.'}

Bitte:
1. ${FS.bestand(S).ppt ? 'Die angehängte PPT als Ausgangsstand nehmen' : (FS.herkunft(S).ordner ? 'Als Vorlage eine passende Projekt-PPT aus dem Referenzordner ' + FS.herkunft(S).ordner + ' nehmen' : 'Als Vorlage meine letzte Projekt-PPT nehmen (frag mich nach dem Ordner, falls unklar)')} und als neue Version speichern, nichts überschreiben.
2. Je Pos. eine Folie „Pos xx / Kurztitel“ im Layout aus dem Skill: Produktbilder von walter-tools.com, Stückliste, Schnittdaten-Tabelle (Param./Wert: Dc, Z, vc, fz bzw. fn) mit den gerundeten Werten, Kasten Bearbeitung/Aufspannung/Hinweis. GPS-Originale nur in die Notizen.
3. Zeichnungsausschnitt je Werkzeug aus der geschwärzten Zeichnung.
4. Werkzeugübersicht (Pos | Bearbeitung | Aufsp. | Werkzeug) und am Ende den Fehlercheck aus walter-ppt-praesentationsreif.
5. Aus Tabelle1 nicht auf Folien: Gruppen mit Auswahl „Platzhalter (in PPT ausgeblendet)“ oder „wird nicht mehr gebraucht“ (Blatt Archiv) und die Spalte „✦ für Claude“.
6. Offene Punkte aus der Excel als Liste nennen. Danach wieder anbieten, was noch fehlt (GPS, CutView).${FS.etappen('je ein paar Folien')}`;
  };
  FS.gpsAuftrag = function (S) {
    return `Weiter mit GPS. Hole die Schnittdaten aus Walter GPS. Nutze den Skill walter-gps-schnittdaten im Serienbetrieb.

${FS.rahmenKurz(S)}${FS.excelQuelle(S)} Gebraucht werden Tabelle1 und Arbeitsplan.
${kopfzeile(S)}

Bitte:
1. Für jede Pos. die Schnittdaten aus Walter GPS holen: Suche nach Bestellcode, Werkstoff wie oben, Aufgabe und Parameter aus dem Arbeitsplan. Runden und Katalogabgleich wie im Skill. Bestellcodes, die noch nicht bestätigt sind, zuerst mit walter-werkzeug-pruefen klären.
2. Werte in die Excel schreiben (Skill walter-projektliste-excel): in Tabelle1 Spalte H der Gruppenzeile („Z … · vc … · fz/fn … · ap …“, Z bei Fräsern und Bohrern), Schnittdaten (I) auf „GPS geprüft“, Leistung und Drehmoment in Spalte K („GPS  … kW · … Nm“), Standzeit in min in Spalte L, dazu ein Blatt Schnittdaten mit GPS-Original und gerundetem Wert je Pos. Zeilen mit Schnittdaten „Manuell eingefügt“ nicht überschreiben, sondern Abweichungen nur nennen.
${FS.bestand(S).ppt ? '3. Die vorhandene PPT (hänge ich an) gleich mit aktualisieren: Skill walter-ppt-schnittdaten, Schnittdaten-Tabellen auf allen T-Folien, als neue Version (V+1) speichern.' : '3. Gibt es zu diesem Bauteil schon eine PPT, dann die Werte gleich auch dort eintragen: Skill walter-ppt-schnittdaten, Schnittdaten-Tabellen auf allen T-Folien, als neue Version speichern. Gibt es noch keine, diesen Punkt überspringen.'}${FS.cvNummer(S) ? '\n   Die CutView-Berechnung Datei-Nr. ' + FS.cvNummer(S) + ' gibt es schon. Sag mir am Ende, welche Werte sich gegenüber CutView geändert haben, damit ich sie dort nachziehe oder du sie mit cutview-nachbearbeiten änderst.' : ''}
4. Nenne mir Pos., bei denen GPS nichts liefert oder eine Meldung zeigt. Danach wieder anbieten, was noch fehlt (PPT, CutView).${FS.etappen('je ein paar Pos.')}`;
  };
  FS.cutviewAuftrag = function (S) {
    const cv = FS.cutviewVorhanden(S);
    return `Weiter mit CutView. ${cv ? 'Bearbeite die vorhandene CutView-Berechnung in CutView 5. Nutze den Skill cutview-nachbearbeiten, für fehlende Teile cutview-ablauf.' : 'Erstelle den Bearbeitungsablauf in CutView 5. Nutze den Skill cutview-ablauf.'}
${FS.rahmenKurz(S)}${cv ? cv + '\n' : ''}
Quelle ist die Projekt-Excel, nicht die PPT: Blatt Arbeitsplan (OP, Anzahl, Bearbeitung, Pos.), Blatt Schnittdaten (Dc, z, Tiefe, vc, f je Pos.) und Tabelle1 (Bestellbezeichnungen, SAP). ${FS.excelQuelle(S)}
${kopfzeile(S)}
${FS.gpsDa(S) ? 'Schnittdaten: die gerundeten GPS-Werte aus der Excel verwenden.' : 'Achtung: Fehlen in der Excel noch GPS-Schnittdaten, frag mich, ob zuerst der GPS-Lauf kommen soll oder ob CutView-Vorschläge genommen werden.'}

Bitte:
1. Die Rückfragen aus dem Skill einmal gebündelt stellen (Schnittdaten, Entgraten einbeziehen, Annahmen eintragen).
2. ${cv ? 'Zuerst die Unterschiede zwischen Excel und der vorhandenen Berechnung als Liste zeigen (Werkzeuge, Arbeitsplan, Schnittdaten), dann in CutView ändern. Bestehendes, das passt, stehen lassen.' : 'Zuerst den Entwurf als Excel zeigen (Seite, Anzahl, Bearbeitung, CutView-Typ, D1, L/Tiefe, Wkzg, Hinweis), dann in CutView anlegen: Werkzeuge mit Bearb-ID, d, z_eff, Schneidstoff, vc, fz; danach den Arbeitsplan.'}
3. Anzahlen und Tiefen nicht ändern. Sie sind gegen Zeichnung und STEP geprüft (Blatt Gegenprüfung). Was dort als offen oder falsch steht, vor dem Eintragen mit mir klären.
4. Am Ende „Kontrollieren“ und die Zeitberechnung laufen lassen und mir Hauptzeit, Nebenzeit und Auffälligkeiten nennen.
5. Die CutView-Datei-Nr. ${FS.cvNummer(S) ? '(' + FS.cvNummer(S) + ') ' : ''}in die Projekt-Excel eintragen: Tabelle1 Zeile 3 unter der Projekt-Nr. als „CutView <Nr.>“ (Skill walter-projektliste-excel), als neue Version speichern. Kennst du die Nummer nicht, frag mich danach. Danach wieder anbieten, was noch fehlt (PPT, GPS).${FS.etappen('Werkzeuge, dann Arbeitsplan, dann Zeitberechnung')}`;
  };
})();
