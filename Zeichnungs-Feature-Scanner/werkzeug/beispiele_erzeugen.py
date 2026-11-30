#!/usr/bin/env python3
"""Erzeugt die erfundenen Beispieldaten für den Zeichnungs-Feature-Scanner.

  beispiel/Flansch_MB-4711-03.pdf   Vektor-Zeichnung mit Schriftfeld ("Musterbau GmbH")
  beispiel/Flansch_MB-4711-03.step  passendes STEP-Modell mit Kundendaten im Kopf

Alle Namen, Nummern und Adressen sind frei erfunden.
Benötigt: reportlab, pillow, cadquery  (pip install reportlab pillow cadquery)
"""
import io, math, os, re, sys

HIER = os.path.dirname(os.path.abspath(__file__))
ZIEL = os.path.join(HIER, "..", "beispiel")
NAME = "Flansch_MB-4711-03"

# ---- Geometrie (mm), gilt für Zeichnung und Modell -------------------------
D_AUSSEN, DICKE = 120.0, 20.0
D_MITTE = 30.0                       # Ø30 H7 durch
LK_SCHRAUBEN, N_SCHRAUBEN = 90.0, 6  # 6x Ø6,6 durch, Senkung Ø11 T6,4
D_DURCH, D_SENK, T_SENK = 6.6, 11.0, 6.4
LK_INNEN = 60.0                      # 2x M8 (Kernloch Ø6,8 T15) bei 0°/180°, Ø8 H7 T10 bei 90°
D_KERN, T_KERN, T_GEW = 6.8, 15.0, 12.0
D_STIFT, T_STIFT = 8.0, 10.0
TASCHE = dict(b=26.0, h=12.0, t=5.0, r=4.0, x=0.0, y=-38.0)
D_RADIAL, T_RADIAL, W_RADIAL = 5.0, 25.0, 30.0   # Radialbohrung bei 30°, auf halber Dicke


def step_erzeugen(pfad):
    import cadquery as cq
    k = cq.Workplane("XY").circle(D_AUSSEN / 2).extrude(DICKE)
    k = k.faces(">Z").edges("%CIRCLE").chamfer(1.0)
    k = k.faces(">Z").workplane().hole(D_MITTE)
    k = (k.faces(">Z").workplane().polarArray(LK_SCHRAUBEN / 2, 0, 360, N_SCHRAUBEN)
          .cboreHole(D_DURCH, D_SENK, T_SENK))
    k = (k.faces(">Z").workplane().pushPoints([(LK_INNEN / 2, 0), (-LK_INNEN / 2, 0)])
          .hole(D_KERN, T_KERN))
    k = k.faces(">Z").workplane().pushPoints([(0, LK_INNEN / 2)]).hole(D_STIFT, T_STIFT)
    k = (k.faces(">Z").workplane().center(TASCHE["x"], TASCHE["y"])
          .rect(TASCHE["b"], TASCHE["h"]).cutBlind(-TASCHE["t"]))
    k = k.edges("|Z").edges(cq.selectors.BoxSelector(
        (TASCHE["x"] - 14, TASCHE["y"] - 7, DICKE - 6), (TASCHE["x"] + 14, TASCHE["y"] + 7, DICKE + 1))).fillet(TASCHE["r"])
    w = math.radians(W_RADIAL)
    ra = D_AUSSEN / 2
    bohr = (cq.Workplane("XY").circle(D_RADIAL / 2).extrude(T_RADIAL + 2)
            .rotate((0, 0, 0), (0, 1, 0), 90)            # Achse nach +X
            .translate((ra - T_RADIAL, 0, DICKE / 2))
            .rotate((0, 0, 0), (0, 0, 1), W_RADIAL))
    k = k.cut(bohr)
    cq.exporters.export(k, pfad)
    # Kundendaten in den Kopf schreiben, damit das Anonymisieren etwas zu tun hat
    t = open(pfad, encoding="utf-8", errors="replace").read()
    t = re.sub(r"FILE_NAME\(.*?\);", "FILE_NAME('K:/Kunden/Musterbau_GmbH/MB-4711-03_Flansch_DN30.stp',"
               "'2026-11-12T09:41:00',('M. Mustermann'),('Musterbau GmbH'),"
               "'Beispiel-CAD 2026','Beispiel-CAD 2026','E. Beispiel');", t, count=1, flags=re.S)
    t = re.sub(r"FILE_DESCRIPTION\(.*?\);", "FILE_DESCRIPTION(('Flansch DN30 fuer Musterbau GmbH, Projekt 4711'),'2;1');", t, count=1, flags=re.S)
    t = re.sub(r"PRODUCT\(\s*'[^']*',\s*'[^']*',\s*'[^']*'", "PRODUCT('MB-4711-03','Flansch DN30 Musterbau','Kundenteil Musterbau GmbH'", t)
    open(pfad, "w", encoding="utf-8").write(t)


def logo_png():
    from PIL import Image, ImageDraw
    im = Image.new("RGB", (240, 120), "white")
    d = ImageDraw.Draw(im)
    d.rectangle([4, 4, 235, 115], outline=(0, 70, 140), width=6)
    d.polygon([(30, 95), (30, 25), (60, 60), (90, 25), (90, 95)], outline=(0, 70, 140), width=8)
    d.ellipse([120, 25, 200, 95], outline=(220, 120, 0), width=10)
    b = io.BytesIO(); im.save(b, "PNG"); b.seek(0)
    return b


def pdf_erzeugen(pfad):
    from reportlab.pdfgen import canvas
    from reportlab.lib.units import mm
    from reportlab.lib.utils import ImageReader
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    font = "Helvetica"
    for kand in ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "C:/Windows/Fonts/DejaVuSans.ttf"):
        if os.path.exists(kand):
            pdfmetrics.registerFont(TTFont("Zeichnung", kand)); font = "Zeichnung"; break
    tief = "\u21a7" if font == "Zeichnung" else "T"
    B, H = 420, 297
    c = canvas.Canvas(pfad, pagesize=(B * mm, H * mm))
    c.setTitle("MB-4711-03 Flansch DN30"); c.setAuthor("M. Mustermann"); c.setSubject("Musterbau GmbH")

    def lin(x1, y1, x2, y2, w=0.35, dash=None):
        c.setLineWidth(w * mm); c.setDash(dash or []); c.line(x1 * mm, y1 * mm, x2 * mm, y2 * mm)
    def kreis(x, y, r, w=0.35, dash=None):
        c.setLineWidth(w * mm); c.setDash(dash or []); c.circle(x * mm, y * mm, r * mm)
    def txt(x, y, s, g=3.5, rot=0, mitte=False):
        c.saveState(); c.translate(x * mm, y * mm); c.rotate(rot); c.setFont(font, g * mm / 0.7 * 0.72)
        (c.drawCentredString if mitte else c.drawString)(0, 0, s); c.restoreState()
    def hinweis(x1, y1, x2, y2, s, g=3.5):
        lin(x1, y1, x2, y2, 0.18); lin(x2, y2, x2 + 4, y2, 0.18); txt(x2 + 5, y2 - 1.2, s, g)

    # Rahmen
    c.setLineWidth(0.5 * mm); c.rect(10 * mm, 10 * mm, (B - 20) * mm, (H - 20) * mm)

    # ---- Draufsicht -----------------------------------------------------
    mx, my = 110, 180
    kreis(mx, my, D_AUSSEN / 2, 0.5); kreis(mx, my, D_AUSSEN / 2 - 1, 0.25)
    kreis(mx, my, D_MITTE / 2, 0.5)
    kreis(mx, my, LK_SCHRAUBEN / 2, 0.13, [8, 2, 1, 2]); kreis(mx, my, LK_INNEN / 2, 0.13, [8, 2, 1, 2])
    lin(mx - 66, my, mx + 66, my, 0.13, [8, 2, 1, 2]); lin(mx, my - 66, mx, my + 66, 0.13, [8, 2, 1, 2])
    for i in range(N_SCHRAUBEN):
        a = math.radians(i * 360 / N_SCHRAUBEN)
        x, y = mx + LK_SCHRAUBEN / 2 * math.cos(a), my + LK_SCHRAUBEN / 2 * math.sin(a)
        kreis(x, y, D_DURCH / 2, 0.35); kreis(x, y, D_SENK / 2, 0.35)
    for sx in (1, -1):
        x = mx + sx * LK_INNEN / 2
        kreis(x, my, D_KERN / 2, 0.35)
        c.setLineWidth(0.18 * mm); c.setDash([]); c.arc((x - 4) * mm, (my - 4) * mm, (x + 4) * mm, (my + 4) * mm, 10, 270)
    kreis(mx, my + LK_INNEN / 2, D_STIFT / 2, 0.35)
    t = TASCHE
    c.setLineWidth(0.35 * mm); c.setDash([])
    c.roundRect((mx + t["x"] - t["b"] / 2) * mm, (my + t["y"] - t["h"] / 2) * mm, t["b"] * mm, t["h"] * mm, t["r"] * mm)
    w = math.radians(W_RADIAL); ra = D_AUSSEN / 2
    for o in (-D_RADIAL / 2, D_RADIAL / 2):       # Radialbohrung verdeckt
        ox, oy = -o * math.sin(w), o * math.cos(w)
        lin(mx + ra * math.cos(w) + ox, my + ra * math.sin(w) + oy,
            mx + (ra - T_RADIAL) * math.cos(w) + ox, my + (ra - T_RADIAL) * math.sin(w) + oy, 0.18, [3, 1.5])
    # Schnittverlauf
    lin(mx - 72, my, mx - 64, my, 0.7); lin(mx + 64, my, mx + 72, my, 0.7)
    txt(mx - 76, my + 2, "A", 5); txt(mx + 73, my + 2, "A", 5)

    hinweis(mx + 45 * math.cos(math.radians(60)) + 3, my + 45 * math.sin(math.radians(60)) + 3, mx + 48, my + 62, "6x Ø6,6 durch", 3.5)
    txt(mx + 53, my + 55.5, "Senkung Ø11 T6,4", 3.5)
    txt(mx + 53, my + 50.2, "LK Ø90 ±0,1", 3.5)
    hinweis(mx - 30 - 2.5, my + 2.5, mx - 62, my + 52, "", 3.5)
    txt(mx - 100, my + 57, "2x M8-6H %s12" % tief, 3.5)
    txt(mx - 100, my + 51.5, "Kernloch Ø6,8 %s15" % tief, 3.5)
    hinweis(mx + 3, my + 33, mx + 14, my + 70, "Ø8 H7 T10", 3.5)
    hinweis(mx + 8, my + 13, mx - 30, my + 72, "", 3.5)
    txt(mx - 62, my + 73, "Ø30 H7", 3.5); txt(mx - 45, my + 73, "Ra 0,8", 3.0)
    hinweis(mx + 10, my - 43, mx + 40, my - 68, "Tasche 26x12 T5", 3.5)
    txt(mx + 45, my - 74.5, "R4", 3.5)
    hinweis(mx + 52 * math.cos(w), my + 52 * math.sin(w), mx + 68, my + 22, "Ø5 T25 radial", 3.5)
    txt(mx, my - 80, "LK Ø60", 3.5, mitte=True)
    txt(mx - 20, my - 88, "Draufsicht", 3.0)

    # ---- Schnitt A-A ------------------------------------------------------
    sx0, sy0 = 250, 215            # links unten des Schnitts
    c.setLineWidth(0.5 * mm); c.setDash([]); c.rect(sx0 * mm, sy0 * mm, D_AUSSEN * mm, DICKE * mm)
    cx = sx0 + D_AUSSEN / 2
    for dx in (-D_MITTE / 2, D_MITTE / 2):
        lin(cx + dx, sy0, cx + dx, sy0 + DICKE, 0.5)
    for s in (-1, 1):              # Durchgangsbohrung + Senkung bei 0°/180°
        bx = cx + s * LK_SCHRAUBEN / 2
        for dx in (-D_DURCH / 2, D_DURCH / 2): lin(bx + dx, sy0, bx + dx, sy0 + DICKE - T_SENK, 0.35)
        for dx in (-D_SENK / 2, D_SENK / 2): lin(bx + dx, sy0 + DICKE - T_SENK, bx + dx, sy0 + DICKE, 0.35)
        lin(bx - D_SENK / 2, sy0 + DICKE - T_SENK, bx + D_SENK / 2, sy0 + DICKE - T_SENK, 0.35)
        gx = cx + s * LK_INNEN / 2
        for dx in (-D_KERN / 2, D_KERN / 2): lin(gx + dx, sy0 + DICKE - T_KERN, gx + dx, sy0 + DICKE, 0.35)
        for dx in (-4, 4): lin(gx + dx, sy0 + DICKE - T_GEW, gx + dx, sy0 + DICKE, 0.18)
        lin(gx - D_KERN / 2, sy0 + DICKE - T_KERN, gx + D_KERN / 2, sy0 + DICKE - T_KERN, 0.35)
    c.setLineWidth(0.13 * mm)      # Schraffur
    for i in range(0, 140, 4):
        for a, b in ((0, 6), (20, 26), (34, 41), (79, 86), (94, 100), (114, 120)):
            x1 = sx0 + max(a, min(b, i - 20)); x2 = sx0 + max(a, min(b, i))
            if x2 > x1: c.line(x1 * mm, (sy0 + (x1 - sx0) - (i - 20)) * mm, x2 * mm, (sy0 + (x2 - sx0) - (i - 20)) * mm)
    lin(cx, sy0 - 6, cx, sy0 + DICKE + 6, 0.13, [8, 2, 1, 2])
    txt(cx, sy0 + DICKE + 12, "Schnitt A-A", 4, mitte=True)
    lin(sx0 - 12, sy0, sx0 - 2, sy0, 0.18); lin(sx0 - 12, sy0 + DICKE, sx0 - 2, sy0 + DICKE, 0.18); lin(sx0 - 9, sy0, sx0 - 9, sy0 + DICKE, 0.18)
    txt(sx0 - 10.5, sy0 + 2, "20 ±0,05", 3.5, rot=90)
    lin(sx0, sy0 - 12, sx0, sy0 - 2, 0.18); lin(sx0 + D_AUSSEN, sy0 - 12, sx0 + D_AUSSEN, sy0 - 2, 0.18); lin(sx0, sy0 - 9, sx0 + D_AUSSEN, sy0 - 9, 0.18)
    txt(cx - 30, sy0 - 8, "Ø120 h11", 3.5, mitte=True)
    hinweis(sx0 + D_AUSSEN, sy0 + DICKE, sx0 + D_AUSSEN + 8, sy0 + DICKE + 8, "1x45°", 3.5)
    hinweis(cx + 15, sy0 + DICKE, cx + 24, sy0 + DICKE + 20, "0,5x45°", 3.5)
    c.setLineWidth(0.25 * mm); c.rect((sx0 + 20) * mm, (sy0 - 26) * mm, 34 * mm, 7 * mm)
    lin(sx0 + 28, sy0 - 26, sx0 + 28, sy0 - 19, 0.25); lin(sx0 + 46, sy0 - 26, sx0 + 46, sy0 - 19, 0.25)
    txt(sx0 + 21.5, sy0 - 24.3, "\u22a5" if font == "Zeichnung" else "_|_", 3.5); txt(sx0 + 30, sy0 - 24.3, "0,02", 3.5); txt(sx0 + 48.5, sy0 - 24.3, "A", 3.5)
    txt(sx0 + 70, sy0 - 24.3, "Rz 6,3", 3.5)

    # ---- Hinweise ---------------------------------------------------------
    hy = 78
    for i, s in enumerate(["Allgemeintoleranzen ISO 2768-mK", "Werkstoff: C45 (1.0503), normalgeglüht",
                           "Oberflächen allgemein Rz 25", "Alle Kanten gebrochen 0,2x45°",
                           "Gewinde nach DIN 13, Senkungen für Zylinderschrauben ISO 4762 - M6"]):
        txt(20, hy - i * 6, s, 3.2)

    # ---- Schriftfeld (erfundene Kundendaten) ------------------------------
    fx, fy, fb, fh = B - 10 - 190, 10, 190, 62
    c.setLineWidth(0.5 * mm); c.setDash([]); c.rect(fx * mm, fy * mm, fb * mm, fh * mm)
    for y in (fy + 14, fy + 28, fy + 42): lin(fx, y, fx + fb, y, 0.25)
    lin(fx + 62, fy, fx + 62, fy + fh, 0.25); lin(fx + 130, fy, fx + 130, fy + 42, 0.25)
    c.drawImage(ImageReader(logo_png()), (fx + 3) * mm, (fy + 44.5) * mm, 30 * mm, 15 * mm)
    txt(fx + 36, fy + 54, "Musterbau GmbH", 3.4); txt(fx + 36, fy + 49.5, "Industriestraße 12", 2.4); txt(fx + 36, fy + 46, "12345 Musterstadt", 2.4)
    txt(fx + 65, fy + 56, "Kunde: Musterbau GmbH", 3.2)
    txt(fx + 65, fy + 51, "Tel. +49 123 456789-0  ·  www.musterbau-gmbh.example", 2.4)
    txt(fx + 65, fy + 46.5, "konstruktion@musterbau-gmbh.example", 2.4)
    def feld(x, y, titel, wert, g=3.4):
        txt(x + 2, y + 10, titel, 2.0); txt(x + 2, y + 3.5, wert, g)
    feld(fx, fy + 28, "Gezeichnet", "M. Mustermann"); feld(fx + 62, fy + 28, "Benennung", "Flansch DN30", 4.2); feld(fx + 130, fy + 28, "Datum", "12.11.2026")
    feld(fx, fy + 14, "Geprüft", "E. Beispiel"); feld(fx + 62, fy + 14, "Zeichnungs-Nr.", "MB-4711-03", 4.2); feld(fx + 130, fy + 14, "Projekt", "P-2026-0815")
    feld(fx, fy, "Maßstab", "1:1"); feld(fx + 62, fy, "Werkstoff", "C45 (1.0503)"); feld(fx + 130, fy, "Blatt", "1 / 1")
    txt(20, 14, "Schutzvermerk ISO 16016 beachten. Weitergabe nur mit Genehmigung der Musterbau GmbH.", 2.2)
    c.showPage(); c.save()


if __name__ == "__main__":
    os.makedirs(ZIEL, exist_ok=True)
    pdf_erzeugen(os.path.join(ZIEL, NAME + ".pdf")); print("PDF  ok")
    try:
        step_erzeugen(os.path.join(ZIEL, NAME + ".step")); print("STEP ok")
    except ImportError:
        sys.exit("cadquery fehlt: pip install cadquery")
