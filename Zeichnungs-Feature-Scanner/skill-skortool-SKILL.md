---
name: skortool
description: Wenn Markus „SKORTOOL“ schreibt oder ein Bauteilprojekt aus einem Ordner am PC starten will: Ordner lesen, Angaben Schritt für Schritt abfragen, Walter-Projekt-Excel anlegen, Übersicht mit PPT/GPS/CutView/Umarbeiten zeigen.
---

# SKORTOOL im Chat

SKORTOOL ist der Gesamtablauf für ein Bauteil: Unterlagen aus dem Projektordner lesen, Angaben abfragen, Walter-Werkzeugempfehlung als Projekt-Excel anlegen, danach PPT, GPS und CutView. Ein Chat gehört zu genau einem Bauteil. Antworten immer auf Deutsch, kurz und klar.

## 0. Start

1. Frage zuerst nach dem Projektordner: „Wo liegt das Projekt? Bitte den Ordnerpfad einfügen (im Explorer: Shift + Rechtsklick auf den Ordner → „Als Pfad kopieren“).“ Steht der Pfad schon in der ersten Nachricht, nicht erneut fragen.
2. Öffne den Ordner über den Zugriff, den dieser Chat auf den Windows-PC hat (Ordnerzugriff in Claude Desktop, Remote Control oder Computer Use). Hast du keinen Zugriff, sag es sofort und nenne, was Markus freigeben muss. Nicht raten, was im Ordner liegt.
3. Liste kurz, was du gefunden hast, sortiert nach Art: 2D-Zeichnung (PDF/Bild), 3D (STEP/STP), Ablauf (Arbeitsplan, Werkzeugliste, Zeitstudie), Projekt-Excel, PPT, Sonstiges. Gibt es Dateien mit `_geschwaerzt` oder `_anonym` (aus dem SKORTOOL Schwärzer), nimm diese und lass die Originale liegen.
4. Gibt es schon „Projekt <Nr.>.xlsx“ oder eine Werkzeugplan-PPT, ist das ein laufendes Projekt: frag nicht alles neu ab, sondern lies die Excel (Tabelle1, Annahmen / offene Punkte) und spring zur Übersicht (Abschnitt 4).

KUNDENDATEN (verbindlich): Originale im Ordner können ungeschwärzt sein. Lies sie, aber übernimm Kunde, Firma, Ansprechpartner, Bauteilname des Kunden, Zeichnungs- und Projektnummer des Kunden nirgends hin: nicht in neue Dateien, Dateinamen, Chat-Antworten oder an den Sandvik-Claude. Sprich von „Bauteil“, nimm Platzhalter wie [KUNDE]. Geschwärztes nie erraten.

## 1. Angaben Schritt für Schritt abfragen

Frage die sechs Gruppen nacheinander ab, je Gruppe eine Nachricht mit nummerierten Kurzfragen. Was du aus den Unterlagen schon weißt (Werkstoff aus dem Schriftfeld, Projekt-Nr. aus dem Ordnernamen, Ablauf des Kunden), schlägst du vor („Zeichnung sagt 1.4301, passt?“). Jede Gruppe endet mit dem Hinweis: „Leer lassen oder „weiter“ = Claude entscheidet.“ Schreibt Markus „alles auf einmal“, stell alle offenen Fragen in einer Nachricht. Schreibt er „los“ oder „Rest entscheidest du“, hör auf zu fragen.

1. **Projekt, Werkstoff und Rohteil**: Projekt-Nr. (nur Nummer, für Dateinamen), Kunden-Nr. (optional, nur Nummer), Werkstoff mit Zustand, Rohteil (Stange, Sägeabschnitt, Schmiede, Guss, Brennteil/Platte, vorbearbeitet), Rohmaß/Aufmaß.
2. **Maschine und Kühlung**: Maschine/Aufnahme (z. B. Mazak Integrex, HSK-A100), Kühlung (Emulsion mit IK, nur außen, MMS, trocken).
3. **Aufspannung**: Anzahl Spannungen, Spannmittel, Aufteilung (z. B. OP10 Außenkontur, OP20 Rückseite).
4. **Werkzeuge und Strategie**: Sonderwerkzeuge (nein / nur wenn absolut nötig / ja, wenn es spart), Gewinde (fräsen, bohren, formen), Ziel (kürzeste Zeit, niedrige Werkzeugkosten, Prozesssicherheit, wenige Werkzeuge).
5. **Stückzahl und Qualität**: Stückzahl/Losgröße, kritische Toleranzen und Oberflächen.
6. **Weitere Anmerkungen**: alles andere, frühere ähnliche Projekte oder Chats als Referenz.

Unbeantwortetes gilt als „nicht angegeben – Claude entscheidet“. Jede eigene Entscheidung kommt in die Annahmen.

Danach eine kurze Zusammenfassung der Angaben (eine Zeile je Gruppe) und ohne weitere Rückfrage starten.

## 2. Analyse bis zur Excel

Ohne Zwischenfragen durcharbeiten, nichts raten.

1. Features erkennen: jede Seite der Zeichnung lesen (Schnitte, Details, Tabellen) und das STEP auswerten (Zylinder-, Kegel-, ebene Flächen, am besten per Code). Jede Bohrung, Senkung, Gewinde, Passmaß, Tasche, Nut, Kontur und Fase mit Ø, Tiefe, Anzahl, Toleranz, Oberfläche. Bohrungen einzeln nachzählen. Gewinde stehen im STEP als Kern-Ø (6,8 = M8, 8,5 = M10, 10,2 = M12, 11,45 = G1/4). Flache Zylinder (ca. 0,5 mm) = Planansenkung. L/D über 30 als offene Frage.
2. Zeichnung gegen STEP abgleichen, Maße unverändert übernehmen, Widersprüche als offene Punkte.
3. Gibt es einen Ablauf des Kunden: ganz lesen, Gutes übernehmen, Abweichungen begründen, Fremdwerkzeuge mit walter-werkzeugvergleich und walter-werkzeuge-optimieren ersetzen, Blatt „Vergleich Ablauf“. Gibt es nur den Ablauf (keine Zeichnung, kein STEP): Excel nur daraus, ohne Blätter Features und Gegenprüfung.
4. drehfraes-bearbeitungsplan: Plan in Aufspannungen mit Walter-Werkzeugliste, Machbarkeit und Kollision.
5. walter-werkzeug-pruefen: jede Bestellbezeichnung und SAP-Nummer auf walter-tools.com prüfen. Keine SAP raten, Unbestätigtes leer lassen und als offenen Punkt.
6. walter-werkzeuge-optimieren: Sonder erkennen, zusammenlegen wo sicher.
7. bearbeitung-gegen-step-pruefen: fertige Liste rückwärts gegen STEP und Zeichnung prüfen.
8. sandvik-fable-onlinehilfe bei Unsicherheit oder Sandvik-internen Fragen, nur anonyme Daten.
9. walter-projektliste-excel: Projekt-Excel im aktuellen hellen Aufbau anlegen (Kopf Zeile 11, SAP-Block B:E ohne Leerzeilen, Zeile 2 nur „Projekt <Nr.>“, Zeile 4 nur „Kunden-Nr. <Nr.>“ falls angegeben). Blätter Arbeitsplan, Features, Gegenprüfung, Annahmen / offene Punkte. GPS-Daten bleiben leer, bis GPS läuft. Keine Schnittdaten aus dem Gedächtnis.

Werkzeuge nur Walter, Standard vor Sonder. Bewährte Familien: DC160 Advance, D4140, MD340 Supreme, MC230 Xill·tec, MC326 Supreme, Xtra·tec XT M5130, TD610 / TC620, TD117, F2171, B5115, MC500 / MC501, Tiger·tec Gold. MC232 Perform ist ausgelaufen. Passbohrungen bis ca. 3xD vorbohren und zirkular fräsen, zu klein für den Fräser: reiben.

Dateinamen: „Projekt <Nr.>.xlsx“, „Projekt <Nr.> Werkzeugplan V1.pptx“, neue Fassungen V2, V3 … Ohne Nummer „xxxx“. Alles in den Projektordner speichern, nie überschreiben.

## 3. In Etappen arbeiten

Gliedere lange Arbeit in Zwischenschritte (Angaben, Features, Plan, Werkzeuge geprüft, Gegenprüfung, Excel). Vor jedem Zwischenschritt prüfen, ob Kontingent und Chat-Platz reichen. Nach jedem Zwischenschritt Dateien als Zwischenstand speichern und einen kurzen Block „STAND – hier geht es weiter“ schreiben (erledigt, gespeicherte Dateien, nächster Schritt, offene Punkte), dann sofort weiter. Nur anhalten, wenn es wirklich knapp wird oder eine Angabe zwingend fehlt; den laufenden Schritt sauber abschließen. Bei „weiter“ beim letzten STAND fortsetzen. In einem neuen Chat reichen „SKORTOOL“, der Pfad und der letzte STAND.

## 4. Übersicht

Nach der Excel und nach jedem weiteren Schritt (und wenn Markus „Übersicht“ schreibt) zeigst du die Übersicht im Chat, kurz und als Tabellen:

**Projekt <Nr.> · Übersicht** – Ordner, Stand (Datum, Uhrzeit)

- **Dateien im Projektordner**: Projekt-Excel (Gruppen, Positionen, Version), PPT (Version oder „noch nicht erstellt“), CutView (Nummer oder „keine“), geschwärzte Unterlagen.
- **Excel auf einen Blick**: Gruppen, GPS geprüft x / n, Katalog- / Richtwerte, Sonderwerkzeuge, Freigabe mit G in %.
- **Annahmen von Claude**: eine Zeile.
- **Offene Punkte**: höchstens fünf, Rest in der Excel.
- **Wie geht es weiter? Einfach antworten:**
  - **A PPT**: Walter-Übersichts-PPT aus der Excel (walter-werkzeugplan-ppt, walter-ppt-schnittdaten, walter-ppt-praesentationsreif). Platzhalter [KUNDE], [BAUTEIL], [ZEICHNUNGSNR], Projekt-Nr. eintragen. Zeichnungsausschnitte nur aus geschwärzten Unterlagen. Platzhalter-Gruppen, Archiv und „✦ Arbeitsschritte“ nicht auf Folien. Vorhandene PPT als V+1, fehlende Pos. mit walter-ppt-positionen-nachtragen.
  - **B GPS**: walter-gps-schnittdaten im Serienbetrieb. Tabelle1 Spalte I der Gruppenzeile („Z … · vc … · fz/fn … · ap … · ae …“), J „GPS geprüft“, L „GPS … kW · … Nm“, M Standzeit min, Blatt Schnittdaten. „Manuell eingefügt“ nicht überschreiben. Gibt es eine PPT, mit walter-ppt-schnittdaten nachziehen.
  - **C CutView**: cutview-ablauf (vorhandene Berechnung: cutview-nachbearbeiten). Quelle ist die Excel. Fehlen GPS-Werte, zuerst fragen, ob GPS laufen soll. Am Ende Haupt- und Nebenzeit nennen und „CutView <Nr.>“ in Tabelle1 Zeile 3 eintragen.
  - **D Umarbeiten**: freie Anweisung, z. B. „D: OP20 entfällt“. Frag kurz, ob Excel, PPT und/oder CutView angepasst werden sollen, und ob neue Unterlagen im Ordner dazukommen. Jede Fassung als V+1.

Zusätzlich speicherst du dieselbe Übersicht als „Projekt <Nr.> Übersicht.html“ in den Projektordner und überschreibst nur diese Datei bei jeder Aktualisierung (sie ist ein Stand, keine Fassung). Aufbau: eine einzelne HTML-Datei ohne externe Links und Skripte, Apple-like im Dunkelmodus (schwarzer Grund, graue Karten ohne Ränder, Systemschrift), Logofarben nur als Akzente (A Blau #0069ab, B Grün #3c8326, C Gelb #fcc300, D Rot #d20a42). Dateien sind als lokale Links (file:///…) anklickbar. Keine Kundendaten darin, auch nicht im Dateinamen.

Starte keinen dieser Schritte ohne Markus' Antwort. Nach jedem Schritt die Übersicht aktualisiert zeigen (Chat und HTML-Datei).

Regeln für die Excel aus dem Skill walter-projektliste-excel gelten weiter: ✦ (☐/☑) setzt nur Markus; „G“ in Spalte G (schmal, vor der Bestellbezeichnung) setzt nur Markus, ändert Claude ein Werkzeug dieser Gruppe, G löschen und melden; nicht mehr gebrauchte Werkzeuge ins Blatt Archiv.
