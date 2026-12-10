#!/usr/bin/env python3
"""Baut aus src/ die fertigen Einzeldateien.

  dist/Zeichnungs-Feature-Scanner.html  zum Herunterladen und Doppelklicken. Enthält pdf.js, Beispiel und eine
                                        Content-Security-Policy, die jede Netzwerkverbindung verbietet.
  dist/artifact.html                    dieselbe App für die Veröffentlichung als Claude-Artefakt (dort gibt es
                                        den direkten Knopf zu Claude).
"""
import base64, glob, os

W = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(W, "..")
lies = lambda *p: open(os.path.join(R, *p), encoding="utf-8").read()
b64 = lambda *p: base64.b64encode(open(os.path.join(R, *p), "rb").read()).decode()
sicher = lambda js: js.replace("</script", "<\\/script")

css, body = lies("src", "app.css") + lies("src", "theme-hell.css"), lies("src", "index.html")
thema = "<script>\n" + lies("src", "theme.js") + "</script>\n"
PLEX = '<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">\n'
app = "\n".join(lies(f) for f in sorted(glob.glob(os.path.join(R, "src", "js", "*.js"))))
app = app.replace("if (typeof module !== 'undefined') module.exports = FS;", "")
pdfjs = sicher(lies("vendor", "pdfjs-3.11.174", "pdf.min.js"))
worker = sicher(lies("vendor", "pdfjs-3.11.174", "pdf.worker.min.js"))
daten = ("window.FS_BEISPIEL_PDF='%s';window.FS_BEISPIEL_STEP='%s';window.FS_VORLAGE_XLSX='%s';" %
         (b64("beispiel", "Flansch_MB-4711-03.pdf"), b64("beispiel", "Flansch_MB-4711-03.step"), b64("vorlage", "SKORTOOL-Excel-Vorlage.xlsx")))

inhalt = ("<title>SKORTOOL</title>\n"
          '<meta name="claude:viewport-fit-sides" content="cover">\n'
          "<style>\n" + css + "</style>\n" + thema + body +
          "\n<script>/* pdf.js 3.11.174, Apache-2.0, Mozilla */\n" + pdfjs + "</script>\n"
          "<script>/* pdf.js Worker, läuft im Hauptfenster */\n" + worker + "</script>\n"
          "<script>" + daten + "</script>\n<script>\n" + sicher(app) + "\n</script>\n")

CSP = ("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; "
       "font-src data:; connect-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'")
lokal = ('<!doctype html>\n<html lang="de"><head><meta charset="utf-8">\n'
         '<meta http-equiv="Content-Security-Policy" content="%s">\n'
         '<meta name="viewport" content="width=device-width,initial-scale=1">\n'
         "<style>[hidden]{display:none!important}img{max-width:100%%}</style>\n</head><body>\n%s</body></html>\n") % (CSP, inhalt)

# SKORTOOL Schwärzer: dieselbe App mit Zusatz aus src/schwaerzer/, ohne Claude-Übergabe und ohne Excel-Vorlage
sw_js = lies("src", "schwaerzer", "70-schwaerzer.js")
sw_app = "\n".join(lies(f) for f in sorted(glob.glob(os.path.join(R, "src", "js", "*.js"))) if not f.endswith("60-ui.js"))
sw_app = sw_app + "\n" + sw_js + "\n" + lies("src", "js", "60-ui.js")
sw_app = sw_app.replace("if (typeof module !== 'undefined') module.exports = FS;", "")
sw_daten = ("window.FS_SCHWAERZER=true;window.FS_BEISPIEL_PDF='%s';window.FS_BEISPIEL_STEP='%s';" %
            (b64("beispiel", "Flansch_MB-4711-03.pdf"), b64("beispiel", "Flansch_MB-4711-03.step")))
sw_inhalt = ("<title>SKORTOOL Schwärzer</title>\n"
             '<meta name="claude:search" content="Werkzeug zum Schwärzen von Kundendaten in Zeichnungen, Arbeitsplänen und STEP-Modellen direkt im Browser. Man lädt Dateien, prüft vorgeschlagene Schwärzungen und lädt alles als ZIP herunter. Aufbau wie eine Laufkarte: links Schritt-Karten, rechts Projekt-Nr., Dateien und Vorschau, grau und schlicht, abends automatisch dunkel. Auch Anonymisierer oder Redaktionswerkzeug.">\n'
             '<meta name="claude:viewport-fit-sides" content="cover">\n'
             "<style>\n" + css + lies("src", "schwaerzer", "schwaerzer.css") + "</style>\n" + thema + body.replace("<h1>SKORTOOL</h1>", "<h1>SKORTOOL Schwärzer</h1>") +
             "\n<script>/* pdf.js 3.11.174, Apache-2.0, Mozilla */\n" + pdfjs + "</script>\n"
             "<script>/* pdf.js Worker, läuft im Hauptfenster */\n" + worker + "</script>\n"
             "<script>" + sw_daten + "</script>\n<script>\n" + sicher(sw_app) + "\n</script>\n")
sw_lokal = lokal.replace(inhalt, sw_inhalt)

os.makedirs(os.path.join(R, "dist"), exist_ok=True)
for name, text in (("Zeichnungs-Feature-Scanner.html", lokal), ("artifact.html", PLEX + inhalt),
                   ("SKORTOOL-Schwaerzer.html", sw_lokal), ("schwaerzer-artifact.html", PLEX + sw_inhalt)):
    open(os.path.join(R, "dist", name), "w", encoding="utf-8").write(text)
    print(name, round(len(text.encode()) / 1e6, 2), "MB")
