# Teilen-Fassung der Walter-Projekt-Excel für Kollegen: nur B bis M (Bemerkungen), Mengen als Werte,
# keine Claude-Spalten (N–R), kein Archiv, alles gesperrt (Filter erlaubt).
# Aufruf: python3 werkzeug/excel_teilen.py "Projekt 1234.xlsx" ["Projekt 1234 (Teilen).xlsx"] [Kennwort]
# Mengen: aus den in Excel gespeicherten Werten; fehlen sie (Datei nie in Excel gespeichert), rechnet LibreOffice nach.
import os, re, shutil, subprocess, sys, tempfile
from openpyxl import load_workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, Protection
from openpyxl.worksheet.datavalidation import DataValidationList
from openpyxl.formatting.formatting import ConditionalFormattingList

H, D0, END = 11, 12, 300
INTERN = "NOPQR"
INK = "1D1D1F"; SEC = "6E6E73"; GRP = "F5F5F7"; LINE = "ECECF0"


def werte(src):
    """Gerechnete Werte (data_only). Fehlen sie, Kopie mit LibreOffice neu rechnen lassen."""
    w = load_workbook(src, data_only=True)
    ws = w["Tabelle1"]
    fehlt = any(ws[f"D{r}"].value is None and ws[f"E{r}"].value is not None for r in range(D0, END + 1))
    if not fehlt:
        return w
    so = shutil.which("soffice") or shutil.which("libreoffice")
    if not so:
        sys.exit("Mengen fehlen (Datei einmal in Excel öffnen und speichern) und LibreOffice ist nicht da.")
    tmp = tempfile.mkdtemp()
    subprocess.run([so, "--headless", "--calc", "--convert-to", "xlsx", "--outdir", tmp, src], check=True, capture_output=True)
    return load_workbook(os.path.join(tmp, os.path.basename(src)), data_only=True)


def teilen(src, dst=None, kennwort=None):
    if not dst:
        b = os.path.splitext(src)[0]
        dst = re.sub(r"( V\d+)?$", "", b) + " (Teilen).xlsx"
    wv = werte(src)
    wb = load_workbook(src)
    ws, vs = wb["Tabelle1"], wv["Tabelle1"]

    # Archiv und Legende raus, kurze Legende neu
    for n in ("Archiv", "Legende"):
        if n in wb.sheetnames:
            del wb[n]
    for n in list(wb.defined_names):
        del wb.defined_names[n]

    # alle Formeln in Tabelle1 durch Werte ersetzen (Mengen, Übersicht)
    for row in ws.iter_rows(min_row=1, max_row=END):
        for c in row:
            if isinstance(c.value, str) and c.value.startswith("="):
                c.value = vs[c.coordinate].value

    # Einstellungen B5:G10 weg, nur noch die Zahl der Sätze als Text
    saetze = vs["F5"].value
    for m in list(ws.merged_cells.ranges):
        if m.min_row in (5, 6, 7, 8, 9, 10) and m.min_col <= 7:
            ws.unmerge_cells(str(m))
    for r in range(5, 11):
        for c in "BCDEFG":
            ws[f"{c}{r}"].value = None; ws[f"{c}{r}"].fill = PatternFill(); ws[f"{c}{r}"].border = Border()
    ws["B5"] = f"Bestellmengen für {saetze} Werkzeugsätze"; ws["B5"].font = Font(name="Calibri", size=10, color=SEC)
    ws["B6"] = "Nur zum Lesen · geschützt"; ws["B6"].font = Font(name="Calibri", size=9, color="AEAEB2")
    ws["H7"] = None; ws["H8"] = None; ws["N7"] = None; ws["N4"] = None
    for r in (7, 8, 9, 10):
        ws.row_dimensions[r].height = 6

    # interne Spalten N–R leeren und ausblenden, interne Kachel weg
    for m in list(ws.merged_cells.ranges):
        if m.min_col >= 14:
            ws.unmerge_cells(str(m))
    for r in range(1, END + 1):
        for c in INTERN:
            x = ws[f"{c}{r}"]; x.value = None; x.fill = PatternFill(); x.border = Border()
    for c in INTERN:
        ws.column_dimensions[c].hidden = True
        ws.column_dimensions[c].outline_level = 0

    # Dropdowns, Eingabemeldungen (sprechen von Claude) und Regeln der internen Spalten entfernen
    ws.data_validations = DataValidationList()
    alt = ws.conditional_formatting; neu = ConditionalFormattingList()
    for cf in alt:
        rng = str(cf.sqref)
        if rng[0] in INTERN:
            continue
        rng = re.sub(r":R(\d+)", r":M\1", rng)
        for rule in cf.rules:
            neu.add(rng, rule)
    ws.conditional_formatting = neu
    ws.auto_filter.ref = f"B{H}:M{ws.max_row}"
    ws.print_area = f"B1:M{ws.max_row}"

    # alles sperren, Filtern und Sortieren erlaubt; Mappe gegen Ein-/Ausblenden von Blättern schützen
    for row in ws.iter_rows(min_row=1, max_row=END, max_col=18):
        for c in row:
            c.protection = Protection(locked=True)
    ws.protection.sheet = True; ws.protection.autoFilter = False; ws.protection.sort = False
    ws.protection.formatColumns = True; ws.protection.formatRows = True
    if kennwort:
        ws.protection.password = kennwort
    wb.security.lockStructure = True
    if kennwort:
        wb.security.workbookPassword = kennwort

    lg = wb.create_sheet("Legende"); lg.sheet_view.showGridLines = False
    lg.column_dimensions["A"].width = 2; lg.column_dimensions["B"].width = 18; lg.column_dimensions["C"].width = 80
    lg["B1"] = "Legende"; lg["B1"].font = Font(name="Calibri", size=18, bold=True)
    zeilen = [("Pos. / SAP / Stk. / Gr.", "Block für Copy & Paste ins SAP. Gruppe (5168847) Stk. 1, Komponenten mit fertiger Bestellmenge."),
              ("Schnittdaten", "● GPS geprüft (grün) · Katalogwerte (blau) · Richtwerte (gelb) · Manuell eingefügt (grau)"),
              ("Auswahl", "Standard · aus Katalog · Sonder (rot) · Platzhalter (grau kursiv, wird nicht bestellt)"),
              ("Bemerkungen", "Hellgrün mit „G“ am Anfang = Werkzeug zur Bearbeitung geprüft und freigegeben."),
              ("Schutz", "Diese Fassung ist nur zum Lesen. Änderungen bitte an den Ersteller.")]
    for i, (a, b) in enumerate(zeilen):
        lg.cell(row=3 + i, column=2, value=a).font = Font(name="Calibri", size=10, bold=True, color=INK)
        c = lg.cell(row=3 + i, column=3, value=b); c.font = Font(name="Calibri", size=10, color=INK); c.alignment = Alignment(wrap_text=True, vertical="center")
        for k in (2, 3):
            lg.cell(row=3 + i, column=k).border = Border(bottom=Side(style="thin", color=LINE))
        lg.row_dimensions[3 + i].height = 20
    lg.protection.sheet = True
    if kennwort:
        lg.protection.password = kennwort
    wb.active = 0
    wb.save(dst)
    return dst


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__ or "Aufruf: excel_teilen.py Quelle.xlsx [Ziel.xlsx] [Kennwort]")
    print(teilen(a[0], a[1] if len(a) > 1 and a[1] else None, a[2] if len(a) > 2 else None))
