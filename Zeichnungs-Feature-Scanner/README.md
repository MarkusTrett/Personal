# Zeichnungs-Feature-Scanner

Eine einzelne HTML-Datei, die eine Bauteilzeichnung (PDF) und ein Modell (STEP/STP) lokal im Browser liest,
Kundendaten schwärzt, Bohrungen, Gewinde, Passungen, Senkungen und Taschen auflistet und daraus einen
Rohentwurf für Arbeitsplan und Walter-Werkzeugliste macht.

**Datei zum Benutzen:** `dist/Zeichnungs-Feature-Scanner.html` herunterladen und doppelklicken (Edge oder Chrome).

## Ablauf

1. **Laden** – PDF und STEP hineinziehen. Der Werkstoff wird abgefragt (Vorschlag aus der Zeichnung).
2. **Schwärzen** – Firma, Adresse, Namen, Zeichnungs- und Projektnummer und Logos werden vorgeschlagen.
   Alles Weitere mit der Maus als Rechteck aufziehen. Beim Speichern werden die Seiten zu Bildern, unter den
   Balken bleibt nichts übrig. Aus der STEP-Datei werden Dateiname, Autor, Organisation und alle Namen entfernt.
3. **Features** – Maßtexte der Zeichnung und Zylinder/Böden/Fasen aus dem STEP, gegeneinander abgeglichen
   (Anzahl, Tiefe, Kernloch-Ø zu Gewinde).
4. **Claude** – „Claude starten“ zeigt zuerst, was hinausgeht (geschwärztes Bild und anonyme Feature-Liste)
   und verlangt eine Freigabe. Danach gibt es zwei Wege. **Gesamtablauf am PC:** speichert Bild, anonyme STEP
   und Excel-Entwurf und kopiert den Auftrag für Claude am Windows-PC. Dort laufen die Skills
   drehfraes-bearbeitungsplan, walter-werkzeug-pruefen (walter-tools.com), walter-werkzeuge-optimieren,
   bearbeitung-gegen-step-pruefen, sandvik-fable-onlinehilfe und walter-projektliste-excel. **Schnellanalyse:**
   Claude antwortet direkt im Artefakt, ohne Website und ohne Skills. Die Antwort wird jeweils wieder eingefügt.
5. **Ausgabe** – Projekt-Excel im Aufbau der Walter-Projektliste (Tabelle1: Pos, SAP Nummer, Gruppennummer,
   Bestellbezeichnung, Bemerkungen; GPS-Werte stehen in den Bemerkungen der Gruppenzeile; dazu Arbeitsplan, Schnittdaten, Features, Prüfung STEP, Gegenprüfung).
   **Gegenprüfung:** Die fertige Liste wird rückwärts gegen Zeichnung und STEP geprüft: jede Zeile gegen ein
   Feature (Durchmesser, Tiefe, Anzahl, Werkzeug passt) und jedes Feature gegen die Liste. Das machen feste
   Regeln (immer) und ein zweiter Auftrag an Claude (nach der Freigabe).
   Drei Knöpfe kopieren den fertigen Auftrag für Claude am Windows-PC: „GPS-Daten in Excel einfügen“
   (`walter-gps-schnittdaten`), „Ablauf in CutView erstellen“ (`cutview-ablauf`) und „PPT generieren“
   (`walter-werkzeugplan-ppt`, `walter-ppt-praesentationsreif`). Kundendaten für die PPT sind optional und
   gehen nie in die Analyse; ohne Haken setzt Claude nur Platzhalter, die man in PowerPoint selbst ersetzt.

## Datenschutz

- Die lokale Datei enthält pdf.js und lädt nichts nach. Eine Content-Security-Policy (`connect-src 'none'`)
  verbietet dem Browser jede Verbindung.
- An Claude gehen nur das geschwärzte Bild und die anonyme Feature-Liste, nie Dateinamen, Schriftfeld oder
  STEP-Kopfdaten.

## 3D-Formate

| Format | Stand |
|---|---|
| STEP (`.step`, `.stp`) | wird gelesen, exakte Geometrie (Durchmesser, Tiefen, Anzahl) |
| IGES (`.igs`, `.iges`) | exakte Geometrie, aber noch nicht eingebaut: als STEP exportieren |
| STL, OBJ, 3MF | nur Dreiecksnetze, Maße wären nur Näherungen: werden nicht gelesen |
| 3D-PDF | Maße stecken im 3D-Modell: am PC in Acrobat lesen (Skill `3d-pdf-acrobat-lesen`) |
| SolidWorks, Inventor, CATIA, Parasolid u. a. | im CAD-System als STEP exportieren |

## Grenzen

- Nur Vektor-PDFs mit echtem Text. Gescannte Zeichnungen und 3D-PDFs liefern keine Maßtexte (Schwärzen von
  Hand und STEP-Auswertung gehen trotzdem).
- Die Texterkennung versteht die Zeichnung nicht. Zuordnungen sind Vorschläge, der Abgleich mit dem STEP
  und Claude helfen beim Prüfen.
- Tiefen und „durch“ aus dem STEP sind aus der Außenkontur abgeschätzt. Taschen werden nur erkannt, wenn sie
  einen ebenen Boden und Eckradien haben.
- Bestellcodes sind Kandidaten und mit dem Skill `walter-werkzeug-pruefen` zu bestätigen. SAP-Nummern werden
  nie geraten.

## Aufbau

```
src/            Oberfläche (index.html, app.css) und Logik (js/)
vendor/         pdf.js 3.11.174 (Apache-2.0)
beispiel/       erfundene Zeichnung „Musterbau GmbH“ und passendes STEP
werkzeug/       beispiele_erzeugen.py, bauen.py, test.js
dist/           fertige Einzeldateien (lokal und für das Claude-Artefakt)
```

Neu bauen: `python3 werkzeug/bauen.py`. Tests der Logik: `node werkzeug/test.js`.
