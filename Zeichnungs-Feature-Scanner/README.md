# Zeichnungs-Feature-Scanner

Eine einzelne HTML-Datei, die eine Bauteilzeichnung (PDF, auch mehrseitig, oder Bilder) und ein Modell
(STEP/STP) lokal im Browser liest, Kundendaten schwärzt und beides zusammen mit den Angaben des Anwenders
für Claude bereitlegt. Features erkennt der Scanner nicht mehr selbst: das macht Claude in einem eigenen Chat.

**Datei zum Benutzen:** `dist/Zeichnungs-Feature-Scanner.html` herunterladen und doppelklicken (Edge oder Chrome).

## Ablauf

1. **Hochladen** – Zeichnung und STEP hineinziehen. Mehrseitige PDFs, mehrere PDFs und Bilder (PNG, JPG)
   werden hintereinander gehängt. Der Werkstoff wird abgefragt (Vorschlag aus der Zeichnung).
2. **Schwärzen** – Firma, Adresse, Namen, Zeichnungs- und Projektnummer und Logos werden je Seite
   vorgeschlagen. Alles Weitere mit der Maus als Rechteck aufziehen. Beim Speichern werden die Seiten zu
   Bildern, unter den Balken bleibt nichts übrig. Aus der STEP-Datei werden Dateiname, Autor, Organisation
   und alle Namen entfernt.
3. **An Claude** – Werkstoff und zusätzliche Angaben (Rohteil, Spannungen, Sonderwerkzeuge, Maschine …).
   „Prüfen und an Claude übergeben“ fragt Fehlendes einmal ab, zeigt jede geschwärzte Seite und den ganzen
   Auftrag und verlangt eine Freigabe. Danach werden `Zeichnung_geschwaerzt.pdf`, `Bauteil_anonym.step` und
   `Auftrag_Claude.txt` gespeichert, der Auftrag kopiert und ein Link auf einen neuen Claude-Chat gezeigt.
   Dort erkennt Claude die Features selbst und arbeitet mit den Skills drehfraes-bearbeitungsplan,
   walter-werkzeug-pruefen, walter-werkzeuge-optimieren, bearbeitung-gegen-step-pruefen,
   sandvik-fable-onlinehilfe und walter-projektliste-excel bis zur Excel mit dem Ablauf.
4. **Weiterbearbeitung** – Sobald die Excel steht, fragt Claude im Chat, ob es mit PPT, GPS-Schnittdaten oder CutView
   weitergeht. Drei Knöpfe kopieren den ausführlichen Auftrag dafür (`walter-werkzeugplan-ppt`,
   `walter-gps-schnittdaten`, `cutview-ablauf`). Kundendaten für die PPT sind optional und gehen nie in die
   Analyse; ohne Haken setzt Claude nur Platzhalter, die man in PowerPoint selbst ersetzt.

Farben in der Reihenfolge des Logos: Schwarz (Kopfband), Blau, Gelb, Rot, Grün (Schritte 1 bis 4), Schwarz.

## Datenschutz

- Die lokale Datei enthält pdf.js und lädt nichts nach. Eine Content-Security-Policy (`connect-src 'none'`)
  verbietet dem Browser jede Verbindung. Der Scanner sendet auch als Artefakt selbst nichts.
- An Claude gehen nur die geschwärzte Zeichnung (Bilder ohne Text), das STEP ohne Kopfdaten und Namen, die
  Angaben des Anwenders und eine Zählhilfe mit reinen Zahlen aus der STEP-Geometrie.

## 3D-Formate

| Format | Stand |
|---|---|
| STEP (`.step`, `.stp`) | wird gelesen und von Kundendaten bereinigt, die Geometrie bleibt |
| IGES (`.igs`, `.iges`) | exakte Geometrie, aber noch nicht eingebaut: als STEP exportieren |
| STL, OBJ, 3MF | nur Dreiecksnetze, Maße wären nur Näherungen: werden nicht gelesen |
| 3D-PDF | Maße stecken im 3D-Modell: am PC in Acrobat lesen (Skill `3d-pdf-acrobat-lesen`) |
| SolidWorks, Inventor, CATIA, Parasolid u. a. | im CAD-System als STEP exportieren |

## Grenzen

- Schwärz-Vorschläge gibt es nur bei Vektor-PDFs mit echtem Text. Gescannte Zeichnungen, Bilder und 3D-PDFs
  werden von Hand geschwärzt.
- Die Vorschläge sind eine Hilfe, keine Garantie. Vor der Übergabe jede Seite im Freigabe-Fenster ansehen.
- Der Scanner kann keinen Chat anlegen und keine Dateien anhängen. Er speichert die Dateien und öffnet den
  Link, angehängt wird von Hand.

## Aufbau

```
src/            Oberfläche (index.html, app.css) und Logik (js/)
vendor/         pdf.js 3.11.174 (Apache-2.0)
beispiel/       erfundene Zeichnung „Musterbau GmbH“ und passendes STEP
werkzeug/       beispiele_erzeugen.py, bauen.py, test.js
dist/           fertige Einzeldateien (lokal und für das Claude-Artefakt)
```

Neu bauen: `python3 werkzeug/bauen.py`. Tests der Logik: `node werkzeug/test.js`.
