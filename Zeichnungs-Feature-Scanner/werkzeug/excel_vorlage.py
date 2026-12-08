# Erzeugt die Walter-Projekt-Excel im Aufbau vom 03.12.2026 (Beispieldaten). Aufruf: python3 werkzeug/excel_vorlage.py [Projekt-Nr.] [Ausgabe.xlsx] [CutView-Nr.] [Kunden-Nr.] [--leer]  (--leer = leere Vorlage ohne Beispielzeilen)  -> „Projekt <Nr.>.xlsx“
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont

F="Calibri"; INK="151816"; SEC="5D655F"; TER="A3ADA5"; GRP="F4F5F3"; LINE="E8EBE7"; HL="D4D9D3"   # Farbtöne wie Artefakt „Projektstart Mac-Cowork“ (08.12.2026)
BLUE="0069AB"; GREEN="3C8326"; AMBER="B98900"; RED="D20A42"; INP="EEF4FA"
thin=Side(style="thin",color=LINE)
def fnt(**k): k.setdefault("name",F); k.setdefault("size",10); k.setdefault("color",INK); return Font(**k)
def fill(c): return PatternFill("solid",fgColor=c)
def rule(f,**k): return FormulaRule(formula=[f],**k)

H=11; D0=12; END=300   # Kopfzeile, erste Datenzeile
COLS=[("B","Pos.",8),("C","SAP",10),("D","Stk.",8),("E","Gr.",7),("F","Typ",12),("G","Bestellbezeichnung",36),
      ("H","GPS-Daten",42),("I","Schnittdaten",17),("J","Auswahl",17),("K","kW · Nm",17),("L","Standzeit\nmin",10),
      ("M","Bemerkungen",28),("N","✦",7),("O","✦ Arbeitsschritte",28),("P","je\nWkz.",9),("Q","Min.-\nmenge",10),("R","Menge\nmanuell",11)]
CENTER=set("BDELNPQR")

def rng(c): return f"${c}${D0}:${c}${END}"

def kopf(ws,title,sub):
    ws.sheet_view.showGridLines=False; ws.sheet_view.zoomScale=100
    ws.column_dimensions["A"].width=2
    for c,_,w in COLS: ws.column_dimensions[c].width=w
    ws.row_dimensions[1].height=30
    ws["B1"]=title; ws["B1"].font=fnt(size=18,bold=True)
    ws["B2"]=sub; ws["B2"].font=fnt(size=10,color=SEC)
    ws.row_dimensions[H].height=30
    for c,t,_ in COLS:
        x=ws[f"{c}{H}"]; x.value=t.upper() if "\n" not in t else t.upper()
        x.font=fnt(size=8,bold=True,color="8A928B")
        x.alignment=Alignment(horizontal="center" if c in CENTER else "left",vertical="bottom",wrap_text=True)
        x.border=Border(bottom=Side(style="thin",color=HL))
    ws["P10"]="MENGE"; ws["P10"].font=fnt(size=8,bold=True,color=BLUE)
    for c in "PQR": ws[f"{c}10"].border=Border(bottom=Side(style="thin",color=BLUE))

def dformel(r):
    plz=f'COUNTIFS({rng("B")},$E{r},{rng("J")},"Platzhalter*")>0'
    halter=f'(SUMIFS({rng("R")},{rng("E")},$E{r},{rng("F")},"WP-Halter")+COUNTIFS({rng("E")},$E{r},{rng("F")},"WP-Halter",{rng("R")},"")*Saetze*Faktor_WP)'
    fak=f'IF($F{r}="Bohrer",Faktor_Bohrer,IF($F{r}="Fräser",Faktor_Fraeser,IF($F{r}="WP-Halter",Faktor_WP,Faktor_Sonst)))'
    calc=f'IF($F{r}="Wendeplatte",$P{r}*{halter}*Plattensaetze,$P{r}*Saetze*{fak})'
    return f'IF({plz},0,ROUNDUP(IF($R{r}<>"",$R{r},{calc})/MAX(1,$Q{r}),0)*MAX(1,$Q{r}))'

def leer_vorbereiten(ws,archiv=False):
    """Leere Vorlage: Formeln und Formate in allen Datenzeilen, Gruppen per bedingter Formatierung."""
    for r in range(D0,END+1):
        ws[f"D{r}"].value=f'=IF($B{r}="","",IF($E{r}="",1,{"0" if archiv else dformel(r)}))'
        for c,_,_ in COLS:
            x=ws[f"{c}{r}"]; x.font=fnt(color="3F4641"); x.alignment=Alignment(horizontal="center" if c in CENTER else "left",vertical="center")
        ws[f"D{r}"].font=fnt(bold=True); ws[f"D{r}"].number_format='0;-0;"–"'
        ws[f"B{r}"].font=fnt(color=SEC); ws[f"C{r}"].font=fnt(color=SEC); ws[f"E{r}"].font=fnt(size=9,color=TER); ws[f"F{r}"].font=fnt(size=9,color=SEC)
        ws[f"G{r}"].font=fnt(); ws[f"H{r}"].font=Font(name="Consolas",size=9,color=INK); ws[f"I{r}"].number_format='"●  "@'; ws[f"O{r}"].font=fnt(color=BLUE)
        ws.row_dimensions[r].height=20

def zeilen(ws,rows):
    r=D0; groups=[]
    for x in rows:
        isg=x.get("g",False)
        ws.row_dimensions[r].height=20 if not (x.get("bem") and x.get("ai")) else 20
        v={"B":x["pos"],"C":x["sap"],"D":x["stk"],"E":x.get("gr"),"F":x.get("typ"),"G":x["name"],"H":x.get("gps"),
           "I":x.get("st"),"N":x.get("man") or "☐","J":x.get("wahl"),"K":x.get("kw"),"L":x.get("sz"),
           "P":x.get("je"),"Q":x.get("moq"),"R":x.get("manu")}
        if not isg:
            v["N"]=x.get("man") or "☐"
            plz=f'COUNTIFS({rng("B")},$E{r},{rng("J")},"Platzhalter*")>0'
            halter=f'(SUMIFS({rng("R")},{rng("E")},$E{r},{rng("F")},"WP-Halter")+COUNTIFS({rng("E")},$E{r},{rng("F")},"WP-Halter",{rng("R")},"")*Saetze*Faktor_WP)'
            fak=f'IF($F{r}="Bohrer",Faktor_Bohrer,IF($F{r}="Fräser",Faktor_Fraeser,IF($F{r}="WP-Halter",Faktor_WP,Faktor_Sonst)))'
            calc=f'IF($F{r}="Wendeplatte",$P{r}*{halter}*Plattensaetze,$P{r}*Saetze*{fak})'
            v["D"]=f'=IF({plz},0,ROUNDUP(IF($R{r}<>"",$R{r},{calc})/MAX(1,$Q{r}),0)*MAX(1,$Q{r}))'
        for c,_,_ in COLS:
            cell=ws[f"{c}{r}"]; cell.value=v.get(c)
            cell.font=fnt(bold=isg and c in "BCDG", color=INK if (isg or c in "GD") else "3F4641")
            cell.alignment=Alignment(horizontal="center" if c in CENTER else "left",vertical="center",indent=2 if (c=="G" and not isg) else 0)
            cell.border=Border(bottom=thin)
            if isg:
                cell.fill=fill(GRP)
                if r>D0: cell.border=Border(top=Side(style="thin",color=HL),bottom=thin)
        ws[f"C{r}"].font=fnt(bold=isg,color=SEC)
        ws[f"B{r}"].font=fnt(bold=isg,color=SEC)
        ws[f"E{r}"].font=fnt(size=9,color=TER)
        ws[f"F{r}"].font=fnt(size=9,color=SEC)
        ws[f"H{r}"].font=Font(name="Consolas",size=9,color=INK)
        pz=str(x.get("wahl") or "").startswith("Platzhalter")
        if x.get("bem"): ws[f"M{r}"].value=x["bem"]
        if x.get("ai"): ws[f"O{r}"].value="✦ "+x["ai"]
        ws[f"O{r}"].font=fnt(color=BLUE)
        ws[f"I{r}"].number_format='"●  "@'
        ws[f"D{r}"].number_format='0;-0;"–"'
        if not isg: ws[f"D{r}"].font=fnt(bold=True)
        if x.get("manu") is not None: ws[f"R{r}"].font=fnt(bold=True,color=BLUE)
        if isg: groups.append(r)
        r+=1
    return r-1

def regeln(ws,last):
    A=f"B{D0}:R{END}"
    cf=ws.conditional_formatting
    cf.add(f"I{D0}:I{END}",rule(f'$I{D0}="GPS geprüft"',font=Font(color=GREEN)))
    cf.add(f"I{D0}:I{END}",rule(f'$I{D0}="Katalogwerte"',font=Font(color=BLUE)))
    cf.add(f"I{D0}:I{END}",rule(f'$I{D0}="Richtwerte"',font=Font(color=AMBER)))
    cf.add(f"I{D0}:I{END}",rule(f'$I{D0}="Manuell eingefügt"',font=Font(color=SEC)))
    cf.add(f"N{D0}:N{END}",rule(f'$N{D0}="☑"',font=Font(color=BLUE,bold=True)))
    # Übergruppe = Pos. eingetragen und Gr. leer; Gr. befüllt = Unterposition (egal welche Pos.-Nummer)
    istg=f'$E{D0}=""'
    grp=lambda f=None: dict(fill=PatternFill(bgColor=GRP),font=f or Font(bold=True),border=Border(top=Side(style="thin",color=HL),bottom=thin))
    for z in (f"B{D0}:L{END}",f"N{D0}:R{END}"): cf.add(z,rule(f'AND($B{D0}<>"",{istg})',**grp()))
    cf.add(f"M{D0}:M{END}",rule(f'AND($B{D0}<>"",{istg},NOT(EXACT(LEFT(TRIM($M{D0}),1),"G")))',**grp(Font(color=INK))))
    cf.add(f"B{D0}:R{END}",rule(f'$B{D0}<>""',border=Border(bottom=thin)))
    cf.add(f"G{D0}:G{END}",rule(f'AND($B{D0}<>"",NOT({istg}))',font=Font(color=INK)))
    # G = vom Nutzer geprüft und freigegeben: „G“ allein oder „G / Bemerkung“ (großes G, danach Leerzeichen oder /)
    gok=f'AND($B{D0}<>"",$E{D0}="",EXACT(LEFT(TRIM($M{D0}),1),"G"),OR(LEN(TRIM($M{D0}))=1,MID(TRIM($M{D0}),2,1)=" ",MID(TRIM($M{D0}),2,1)="/"))'
    cf.add(f"M{D0}:M{END}",rule(gok,fill=PatternFill(bgColor="E6F4EA"),font=Font(color="1E5E2E"),stopIfTrue=True))
    cf.add(f"J{D0}:J{END}",rule(f'$J{D0}="Sonder"',font=Font(color=RED,bold=True)))
    plz=f'OR(LEFT($J{D0},11)="Platzhalter",AND($E{D0}<>"",COUNTIFS($B${D0}:$B${END},$E{D0},$J${D0}:$J${END},"Platzhalter*")>0))'
    for A2 in (f"B{D0}:M{END}",f"O{D0}:R{END}"): cf.add(A2,rule(plz,font=Font(italic=True,color=TER)))
    cf.add(f"N{D0}:N{END}",rule(plz.replace("$J{D0}","$J"+str(D0)),font=Font(color=TER)))
    alt=f'OR($J{D0}="wird nicht mehr gebraucht",AND($E{D0}<>"",COUNTIFS($B${D0}:$B${END},$E{D0},$J${D0}:$J${END},"wird nicht mehr gebraucht")>0))'
    for A2 in (f"B{D0}:M{END}",f"O{D0}:R{END}"): cf.add(A2,rule(alt,font=Font(strike=True,color=TER)))
    # Validierungen
    for col,lst,tit,msg in [
        ("I",'"Richtwerte,Katalogwerte,GPS geprüft,Manuell eingefügt"',"Schnittdaten",""),
        ("N",'"☐,☑"',"✦ geändert","☑ = SKORTOOL prüft diese Position bei Punkt D neu."),
        ("J",'"Standard,aus Katalog,Sonder,wird nicht mehr gebraucht,Platzhalter (in PPT ausgeblendet)"',"Werkzeugauswahl","„wird nicht mehr gebraucht“: SKORTOOL verschiebt die Gruppe ins Archiv und fragt nach neuer Pos.-Nummerierung."),
        ("F",'"Bohrer,Fräser,WP-Halter,Wendeplatte,Aufnahme,Sonstiges"',"Typ","Bestimmt die Mengenformel. Igelfräser = WP-Halter, Stk. der Platte = alle Plattensitze.")]:
        dv=DataValidation(type="list",formula1=lst,allow_blank=True,showInputMessage=bool(msg),showErrorMessage=True,promptTitle=tit,prompt=msg,errorTitle="Ungültig",error="Bitte aus der Liste wählen.")
        ws.add_data_validation(dv); dv.add(f"{col}{D0}:{col}{END}")
    dvm=DataValidation(allow_blank=True,showInputMessage=True,promptTitle="Bemerkung · G = geprüft",prompt="Nur in der Gruppenzeile: „G“ am Anfang = Gruppe zur Bearbeitung von dir geprüft (grün, zählt im Fortschritt). Komponenten gehören zur Gruppe, dort kein G. Bemerkung mit /, z. B. „G / Werkzeug passt“. Ändert SKORTOOL die Gruppe, nimmt es das G heraus.")
    ws.add_data_validation(dvm); dvm.add(f"M{D0}:M{END}")
    for col,tit,msg in [("P","Stk. je Werkzeug","Wie viele je Werkzeug: Bohrer/Halter meist 1, Wendeplatte = Plattensitze (Igelfräser: alle Sitze)."),("Q","Mindestbestellmenge","Stk. wird auf ein Vielfaches davon aufgerundet (z. B. Platten 10)."),
                        ("R","Menge manuell","Leer = Formel. Eine Zahl ersetzt die gerechnete Menge (Stk.) dieser Zeile (bei WP-Haltern auch für die Platten).")]:
        dv=DataValidation(type="whole",operator="greaterThanOrEqual",formula1="0",allow_blank=True,showInputMessage=True,promptTitle=tit,prompt=msg)
        ws.add_data_validation(dv); dv.add(f"{col}{D0}:{col}{END}")
    for c in "PQR":
        for r in range(D0,last+1):
            if ws[f"B{r}"].value is not None and ws[f"E{r}"].value is not None: ws[f"{c}{r}"].fill=fill(INP)
    ws.freeze_panes=f"A{D0}"
    ws.auto_filter.ref=f"B{H}:R{last}"
    ws.page_setup.orientation="landscape"; ws.page_setup.fitToWidth=1; ws.page_setup.fitToHeight=0
    ws.sheet_properties.pageSetUpPr.fitToPage=True
    ws.print_title_rows=f"{H}:{H}"

G="5168847"
rows=[
 dict(g=1,pos=10,sap=5168847,stk=1,name="Planfräsen Oberseite (OP10)",gps="Z 5 · vc 250 · fz 0,15 · ap 2,0 · ae 40",st="GPS geprüft",man="☐",wahl="Standard",kw="GPS  7,8 kW · 118 Nm",sz=45),
 dict(pos=11,sap="[SAP]",stk=None,je=1,gr=10,typ="WP-Halter",name="Planfräser Ø63, Z5",moq=1),
 dict(pos=12,sap="[SAP]",stk=None,je=5,gr=10,typ="Wendeplatte",name="Wendeschneidplatte (5 Sitze)",moq=10),
 dict(pos=13,sap="[SAP]",stk=None,je=1,gr=10,typ="Aufnahme",name="Aufnahme SK40",moq=1),
 dict(g=1,pos=20,sap=5168847,stk=1,name="Bohren Ø8,5 für M10 (OP10)",gps="Z 2 · vc 90 · fn 0,20",st="Katalogwerte",man="☑",wahl="aus Katalog",kw="CV  2,1 kW · 12 Nm",sz=30,bem="Kunde will fn kleiner",ai="fn auf 0,15 senken, Standzeit prüfen"),
 dict(pos=21,sap="[SAP]",stk=None,je=1,gr=20,typ="Bohrer",name="VHM-Bohrer Ø8,5, 5×D",moq=1),
 dict(pos=22,sap="[SAP]",stk=None,je=1,gr=20,typ="Aufnahme",name="Hydrodehnspannfutter",moq=1,manu=2),
 dict(g=1,pos=30,sap=5168847,stk=1,name="Stufe Ø12/Ø18 in einem Zug (OP20)",gps="Z 2 · vc 70 · fn 0,12",st="Manuell eingefügt",man="☐",wahl="Sonder",bem="Zeichnung folgt",ai="Sonderzeichnung anfragen"),
 dict(pos=31,sap="[SAP]",stk=None,je=1,gr=30,typ="Bohrer",name="Sonder-Stufenbohrer",moq=2),
 dict(g=1,pos=40,sap=5168847,stk=1,name="Schulter schruppen, Igelfräser (OP20)",gps="Z 4 · vc 180 · fz 0,12 · ap 40 · ae 12",st="GPS geprüft",man="☐",wahl="Standard",kw="GPS  14,5 kW · 290 Nm",sz=25,bem="G / Igelfräser passt"),
 dict(pos=41,sap="[SAP]",stk=None,je=1,gr=40,typ="WP-Halter",name="Igelfräser Ø50, 4 Reihen",moq=1),
 dict(pos=42,sap="[SAP]",stk=None,je=24,gr=40,typ="Wendeplatte",name="Wendeschneidplatte (alle 24 Sitze)",moq=10),
 dict(g=1,pos=50,sap=5168847,stk=1,name="Entgraten Kontur (OP20)",st="Richtwerte",man="☐",wahl="Platzhalter (in PPT ausgeblendet)",bem="nicht in PPT"),
 dict(pos=51,sap="[SAP]",stk=None,je=1,gr=50,typ="Fräser",name="Entgratfräser 90°",moq=1),
]
archiv=[
 dict(g=1,pos=35,sap=5168847,stk=1,name="Gewindefräsen M10 (OP20)",gps="Z 3 · vc 120 · fz 0,05",st="GPS geprüft",man="☐",wahl="wird nicht mehr gebraucht",bem="archiviert 03.12.2026 – durch Gewindeformen ersetzt"),
 dict(pos=36,sap="[SAP]",stk=None,je=1,gr=35,typ="Fräser",name="Gewindefräser M10",moq=1),
]

import sys
ARG=[a for a in sys.argv[1:] if a!="--leer"]
PROJ=ARG[0] if len(ARG)>0 and ARG[0] else "xxxx"
AUS=ARG[1] if len(ARG)>1 and ARG[1] else f"Projekt {PROJ}.xlsx"
CV=ARG[2] if len(ARG)>2 else ""   # CutView-Datei-Nr., leer = keine CutView
KD=ARG[3] if len(ARG)>3 else ""   # Kunden-Nr. (nur Nummer), leer = keine
LEER="--leer" in sys.argv   # leere Vorlage ohne Beispielzeilen
if LEER: rows=[]; archiv=[]
wb=Workbook(); ws=wb.active; ws.title="Tabelle1"
# Kennzeichen: SKORTOOL erkennt daran in Schritt 4, dass die Excel aus dieser Vorlage stammt (Excel behält Namen und Stichwörter beim Speichern)
wb.defined_names["SKORTOOL_Vorlage"]=DefinedName("SKORTOOL_Vorlage",attr_text='"SKORTOOL-Excel-Vorlage 1"')
wb.properties.keywords="SKORTOOL-Excel-Vorlage"; wb.properties.creator="SKORTOOL"
kopf(ws,"Werkzeugempfehlung","Projekt "+PROJ)
if CV: ws["B3"]="CutView "+CV; ws["B3"].font=fnt(size=10,color=SEC)
if KD: ws["B4"]="Kunden-Nr. "+KD; ws["B4"].font=fnt(size=10,color=SEC)

# Einstellungen (links)
sets=[("Saetze","Werkzeugsätze",3,"Anzahl kompletter Sätze"),
      ("Faktor_Bohrer","Bohrer je Satz",2,"Alternativmenge Bohrer"),
      ("Faktor_Fraeser","Fräser je Satz",1,"Alternativmenge VHM-/HSS-Fräser"),
      ("Faktor_WP","WP-Halter je Satz",1,"Grundhalter für Wendeplatten"),
      ("Plattensaetze","Plattensätze je Halter",1,"Bestückungen je Halter"),
      ("Faktor_Sonst","Aufnahmen / Sonstiges je Satz",1,"")]
for i,(nm,lab,val,hint) in enumerate(sets):
    r=5+i; ws.row_dimensions[r].height=17
    ws.merge_cells(f"B{r}:E{r}")
    ws[f"B{r}"]=lab; ws[f"B{r}"].font=fnt(color=INK); ws[f"B{r}"].alignment=Alignment(vertical="center")
    c=ws[f"F{r}"]; c.value=val; c.font=fnt(bold=True,color=BLUE); c.fill=fill(INP); c.alignment=Alignment(horizontal="center",vertical="center")
    c.border=Border(bottom=Side(style="thin",color="FFFFFF"))
    wb.defined_names[nm]=DefinedName(nm,attr_text=f"Tabelle1!$F${r}")
    if hint: ws[f"G{r}"]=hint; ws[f"G{r}"].font=fnt(size=9,color=TER); ws[f"G{r}"].alignment=Alignment(vertical="center",indent=1)
# G ist breit; Eingabefeld schmaler wirken lassen: Text links ausrichten
dvn=DataValidation(type="whole",operator="greaterThanOrEqual",formula1="0",allow_blank=False,showErrorMessage=True,error="Ganze Zahl ≥ 0")
ws.add_data_validation(dvn); dvn.add("F5:F10")

last=zeilen(ws,rows) if rows else D0
if LEER:
    leer_vorbereiten(ws)
    # Beispiel zum Überschreiben: Übergruppe 10 mit drei Komponenten, danach Übergruppe 20
    bsp=[(10,5168847,None,None,"Beispiel – Planfräsen Oberseite (OP10)",None,None,"Beispiel, überschreiben"),
         (11,"[SAP]",10,"WP-Halter","Beispiel – Planfräser Ø63, Z5",1,1,None),
         (12,"[SAP]",10,"Wendeplatte","Beispiel – Wendeschneidplatte (5 Sitze)",5,10,None),
         (13,"[SAP]",10,"Aufnahme","Beispiel – Aufnahme SK40",1,1,None),
         (20,5168847,None,None,"Beispiel – nächste Gruppe (OP20)",None,None,"Beispiel, überschreiben")]
    for i,(b,c,e,f,g,pj,q,m) in enumerate(bsp):
        r=D0+i
        for k,v in zip("BCEFGPQM",(b,c,e,f,g,pj,q,m)): ws[f"{k}{r}"].value=v
        ws[f"N{r}"].value="☐"
        if e is not None: ws[f"G{r}"].alignment=Alignment(vertical="center",indent=2)
regeln(ws,last)

# Übersicht: kompakter Block I:K (drei gleich breite Spalten), oben Freigabe-Balken, darunter 3 × 3 Kacheln
ws["Q2"]='=SUMPRODUCT((C12:C300=5168847)*(E12:E300="")*(LEFT(J12:J300,11)<>"Platzhalter")*(J12:J300<>"wird nicht mehr gebraucht"))'; ws["Q2"].font=fnt(size=8,color="FFFFFF")   # Hilfswert: aktive Gruppen
ws["R2"]='=IF(Q2=0,0,Q3/Q2)'; ws["R2"].font=fnt(size=8,color="FFFFFF")    # Hilfswert: Anteil
ws["Q3"]='=SUMPRODUCT((C12:C300=5168847)*(E12:E300="")*(LEFT(J12:J300,11)<>"Platzhalter")*(J12:J300<>"wird nicht mehr gebraucht")*EXACT(LEFT(TRIM(M12:M300),1),"G")*(((LEN(TRIM(M12:M300))=1)+(MID(TRIM(M12:M300),2,1)=" ")+(MID(TRIM(M12:M300),2,1)="/"))>0))'; ws["Q3"].font=fnt(size=8,color="FFFFFF")  # Hilfswert: Gruppen mit G
ws["I2"]="FREIGABE MIT G"; ws["I2"].font=fnt(size=8,bold=True,color="8A928B"); ws["I2"].alignment=Alignment(vertical="bottom")
ws.merge_cells("J2:K2")
ws["J2"]='=TEXT(R2,"0 %")&"  ·  "&Q3&" von "&Q2&" Gruppen"'
ws["J2"].font=fnt(size=9,bold=True,color=SEC); ws["J2"].alignment=Alignment(horizontal="right",vertical="bottom")
ws.merge_cells("I3:K3")
ws["I3"]='=REPT("█",ROUND(R2*54,0))&REPT("░",54-ROUND(R2*54,0))'
ws["I3"].font=Font(name="Consolas",size=9,color=TER); ws["I3"].alignment=Alignment(vertical="center",shrink_to_fit=True)
cf=ws.conditional_formatting
for z in ("I3:K3","J2:K2"):
    cf.add(z,rule("$R$2>=1",font=Font(color=GREEN),stopIfTrue=True))
    cf.add(z,rule("$R$2>=0.5",font=Font(color=AMBER),stopIfTrue=True))
    cf.add(z,rule("$Q$2>0",font=Font(color=RED),stopIfTrue=True))
ws.row_dimensions[3].height=18
ws["I4"]="ÜBERSICHT"; ws["I4"].font=fnt(size=8,bold=True,color="8A928B"); ws["I4"].alignment=Alignment(vertical="bottom")
kpis=[["=COUNTIF(C12:C300,5168847)","Gruppen"],['=COUNTIF(I12:I300,"GPS geprüft")',"GPS geprüft"],['=COUNTIF(I12:I300,"Katalogwerte")',"Katalogwerte"],
      ['=COUNTIF(I12:I300,"Richtwerte")',"Richtwerte"],['=COUNTIF(J12:J300,"Sonder")',"Sonder"],["=Q3","G geprüft"],
      ['=COUNTIF(N12:N300,"☑")',"✦ geändert"],["=Saetze","Werkzeugsätze"],['=COUNTIF(Archiv!C12:C300,5168847)','=IF(COUNTIF(Archiv!C12:C300,5168847)>0,"Archiv · Pos. neu?","Archiv")']]
weiss=Side(style="thick",color="FFFFFF")
for i,(f,lab) in enumerate(kpis):
    c="IJK"[i%3]; r=5+2*(i//3)
    z,t=ws[f"{c}{r}"],ws[f"{c}{r+1}"]
    z.value=f; t.value=lab
    z.font=fnt(size=15,bold=True,color=GREEN if lab=="G geprüft" else (RED if lab=="Sonder" else INK)); t.font=fnt(size=8.5,color=SEC)
    for x in (z,t): x.fill=fill(GRP); x.alignment=Alignment(horizontal="left",vertical="center",indent=1)
    z.border=Border(left=weiss,right=weiss,top=weiss); t.border=Border(left=weiss,right=weiss,bottom=weiss)
for r in (5,7,9): ws.row_dimensions[r].height=22
for r in (6,8,10): ws.row_dimensions[r].height=15

# Archiv
ar=wb.create_sheet("Archiv"); ar.sheet_properties.tabColor=TER
kopf(ar,"Archiv","Nicht mehr gebrauchte Werkzeuge · alte Pos. bleibt · nicht in PPT/CutView, nicht bestellt")
la=zeilen(ar,archiv) if archiv else D0
if LEER: leer_vorbereiten(ar,True)
for r in range(D0,la+1):
    if ar[f"E{r}"].value is not None: ar[f"D{r}"].value=0
regeln(ar,la)

# Legende
lg=wb.create_sheet("Legende"); lg.sheet_view.showGridLines=False
for c,w in (("A",2),("B",26),("C",30),("D",80)): lg.column_dimensions[c].width=w
lg["B1"]="Legende"; lg["B1"].font=fnt(size=18,bold=True)
L=[("Spalte / Feld","Wert","Bedeutung"),
 ("Pos.","10, 20 … / 11, 12 …","Übergruppen in Zehnerschritten (10, 20 …), Unterpositionen darunter (11, 21, 35 …). Ob eine Zeile Übergruppe ist, entscheidet nur Gr.: leer = Übergruppe (grau, fett, Stk. 1), befüllt = Unterposition. Leere Zeilen bleiben weiß."),
 ("Gr.","Pos. der Gruppe","Zeigt, zu welcher Gruppe eine Komponente gehört (für Formeln und Archiv)."),
 ("Typ","Bohrer, Fräser, WP-Halter, Wendeplatte, Aufnahme, Sonstiges","Bestimmt die Mengenformel. Igelfräser = WP-Halter; bei der Platte steht unter je Wkz. die Zahl aller Plattensitze."),
 ("GPS-Daten","leer / „Z … · vc … · fz/fn … · ap … · ae …“","Leer = noch keine GPS-Werte. Bei Fräsern und Bohrern steht die Zähnezahl Z vorne, bei Fräsern am Ende die Eingriffsbreite ae (mm)."),
 ("Schnittdaten","Richtwerte · Katalogwerte · GPS geprüft","Herkunft der Schnittwerte; füllt SKORTOOL."),
 ("","Manuell eingefügt","Sie haben die Werte selbst eingetragen; SKORTOOL lässt sie stehen."),
 ("✦ geändert","☐ / ☑","☑ = SKORTOOL prüft diese Position bei Punkt D neu. Nur Sie setzen den Haken (von Hand)."),
 ("Auswahl","Standard · aus Katalog · Sonder","Sonder ist rot."),
 ("","wird nicht mehr gebraucht","SKORTOOL verschiebt die Gruppe samt Komponenten ins Blatt „Archiv“ und fragt danach, ob die Pos.-Nummern neu vergeben werden sollen."),
 ("","Platzhalter (in PPT ausgeblendet)","Bleibt in der Liste (grau kursiv), wird nicht bestellt und in der PPT ausgeblendet."),
 ("kW · Nm","GPS … / CV …","Schnittleistung und Drehmoment, Quelle GPS oder CutView davor."),
 ("Standzeit min","Zahl","Standzeit je Schneide bzw. Werkzeug in Minuten (aus GPS, Katalog oder CutView)."),
 ("Bemerkungen","Freitext · G / …","Normale Bemerkungen. „G“ am Anfang (z. B. „G / Werkzeug passt“) nur in der Gruppenzeile = Werkzeuggruppe zur Bearbeitung von Ihnen geprüft und freigegeben, Zelle wird hellgrün. Komponenten gehören zur Gruppe und bekommen kein G (zählt dort nicht). Nur Sie setzen das G. Ändert SKORTOOL später etwas an der Gruppe, nimmt es das G heraus, der Text nach / bleibt."),
 ("Freigabe mit G","Balken über der Übersicht","Anteil der aktiven Gruppen (ohne Platzhalter und Archiv) mit G: unter 50 % rot, ab 50 % gelb, 100 % grün."),
 ("✦ Arbeitsschritte","Freitext","Arbeitsschritte und Hinweise für SKORTOOL (blau), kommen nicht in die PPT."),
 ("Werkzeugsätze","Einstellung","Anzahl kompletter Sätze; alle Mengen rechnen damit."),
 ("… je Satz","Einstellung","Alternativmenge je Typ (z. B. 2 Bohrer je Satz als Reserve)."),
 ("Stk.","Gruppe: immer 1 · Komponente: Formel","Bestellmenge, fertig für Copy & Paste ins SAP (Block Pos. / SAP / Stk. / Gr.). Bohrer/Fräser/Halter/Aufnahme: je Wkz. × Sätze × Faktor des Typs. Wendeplatte: je Wkz. (Plattensitze) × Halter der Gruppe × Plattensätze. Dann auf Min.-menge aufgerundet."),
 ("je Wkz.","Zahl","Stück je Werkzeug; bei Wendeplatten die Plattensitze, beim Igelfräser alle Sitze."),
 ("Menge manuell","Zahl oder leer","Ersetzt die gerechnete Menge der Zeile (wird noch auf Min.-menge aufgerundet). Bei einem WP-Halter zählen die Platten dann mit dieser Halterzahl."),
 ("Min.-menge","Zahl","Mindestbestellmenge; Stk. wird auf ein Vielfaches davon aufgerundet."),
]
for i,row in enumerate(L):
    for j,v in enumerate(row):
        c=lg.cell(row=3+i,column=2+j,value=v)
        c.font=fnt(size=8 if i==0 else 10,bold=(i==0 or j==0),color="8A928B" if i==0 else INK)
        c.alignment=Alignment(vertical="center",wrap_text=True); c.border=Border(bottom=thin)
    lg.row_dimensions[3+i].height=44 if len(row[2])>160 else (30 if len(row[2])>80 else 18)
wb.save(AUS)
