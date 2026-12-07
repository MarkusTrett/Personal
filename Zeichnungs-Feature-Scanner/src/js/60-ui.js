/* Oberfläche: Hochladen, Schwärzen mit der Maus, Angaben für Claude, Freigabe und Übergabe in einen eigenen Chat, Folgeaufträge */
'use strict';
(function () {
  const $ = id => document.getElementById(id), esc = FS.esc;
  const SW = !!window.FS_SCHWAERZER, REF = SW ? 'Sonstiges' : 'Referenz';   // SKORTOOL Schwärzer: nur laden, schwärzen, herunterladen
  /* ---- Lange Hinweise: erster Satz sichtbar, Rest hinter „Mehr“ ---- */
  const kurzOffen = new Set();
  function kurzBauen(el, kopfHtml, restHtml) {
    const k = el.id || el.dataset.kurzId; const offen = kurzOffen.has(k);
    if (!restHtml.trim()) { el.innerHTML = kopfHtml; return; }
    el.innerHTML = kopfHtml + ' <span class="kr"' + (offen ? '' : ' hidden') + '>' + restHtml + '</span><button type="button" class="mehrbtn">' + (offen ? 'Weniger' : 'Mehr') + '</button>';
    el.querySelector('.mehrbtn').onclick = e => { e.preventDefault(); e.stopPropagation(); const r = el.querySelector('.kr'); r.hidden = !r.hidden; e.target.textContent = r.hidden ? 'Mehr' : 'Weniger'; if (r.hidden) kurzOffen.delete(k); else kurzOffen.add(k); };
  }
  function teilen(html) {                                     // fette Kopfzeile oder erster Satz
    const b = /^\s*(<b>[\s\S]*?<\/b>)([\s\S]*)$/.exec(html); if (b) return [b[1], b[2]];
    const m = /^([\s\S]*?[.!?])\s+([\s\S]+)$/.exec(html); return m ? [m[1], m[2]] : [html, ''];
  }
  function kurzSetzen(el, text) { const [k, r] = teilen(esc(text)); kurzBauen(el, k, r); }
  const S = FS.S = { pdf: null, dateien: [], stepName: '', page: 0, zoom: 1, fit: true, boxes: [], bid: 1, did: 1, step: null, stepAnon: null, zinfo: {},
    projnr: '', kundennr: '', gesperrt: false, neuFrei: false, werkstoff: '', zustand: '', iso: '', beispiel: false, vorgaben: {}, schritt: 1, ansicht: 'pdf', selBox: null, uebergeben: false, gpsBenutzt: false, best: { chat: '', ordner: '', excel: null, ppt: null, cv: '' }, herkunft: { chats: '', ordner: '', datei: '', aehnlich: '' }, dD: { text: '', ziele: { excel: true, ppt: false, cv: false }, neu: false }, arb: { name: '', pfad: '', liste: [] }, einfach: false, einfachText: '', rot: { a: -0.6, b: 1.05 } };
  const lokal = !(window.claude && typeof window.claude.use === 'function');
  const store = { get: k => { try { return localStorage.getItem('fs.' + k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem('fs.' + k, v); } catch (e) { /* ohne Speicher geht es auch */ } } };

  let toastT; FS.toast = (t, ms = 3800) => { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, ms); };
  const b64 = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const istPdf = f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
  const istBild = f => /\.(png|jpe?g|webp)$/i.test(f.name) || /^image\/(png|jpeg|webp)$/.test(f.type);
  const istStep = f => /\.(step|stp|p21)$/i.test(f.name);
  const istXlsx = f => /\.(xlsx|xlsm)$/i.test(f.name), istPptx = f => /\.pptx$/i.test(f.name);

  /* ================= Hochladen ================= */
  let warSchon = false;                                       // es gab schon eine Übergabe, der Stand wurde danach geändert
  function neuerStand() { if (S.gesperrt) return; S.uebergeben = false; S.gpsBenutzt = false; }
  function seitenAnhaengen(pages, name, art) {                // mehrere PDFs und Bilder werden hintereinander gehängt; ein bestehender Ablauf ebenso, aber als eigene Datei
    if (!S.pdf) S.pdf = { pages: [] }; art = art === 'ablauf' || art === 'referenz' ? art : 'zeichnung';
    const d = { id: S.did++, name, n: pages.length, art }; S.dateien.push(d);
    pages.forEach(p => { p.nr = S.pdf.pages.length + 1; p.datei = d.id; p.art = art; p.phrasen.forEach(ph => { ph.page = p.nr; }); S.pdf.pages.push(p); FS.zeichnungLesen(p.phrasen); });   // setzt „istMass“, damit Maße nicht als Kundendaten gelten
    autoBoxen(pages); neuerStand();
  }
  async function ladeZeichnung(f) { seitenAnhaengen((istPdf(f) ? await FS.pdfLaden(await f.arrayBuffer()) : await FS.bildLaden(f)).pages, f.name); }
  function ladeStep(text, name) { const an = FS.stepAnonymisieren(text); S.step = FS.stepLesen(an.text); S.stepAnon = an; S.stepName = name; neuerStand(); }
  function leeren() { warSchon = false; S.pdf = null; S.dateien = []; S.step = null; S.stepAnon = null; S.stepName = ''; S.boxes = []; S.page = 0; S.selBox = null; S.zinfo = {}; S.beispiel = false; S.arb = { name: '', pfad: '', liste: [] }; if ($('arbPfad')) $('arbPfad').value = ''; neuerStand(); }
  function zeichnungWeg(id) {
    const alt = S.pdf.pages, neu = alt.filter(p => p.datei !== id), map = new Map(); neu.forEach((p, i) => map.set(p.nr, i + 1));
    S.boxes = S.boxes.filter(b => map.has(b.page)); S.boxes.forEach(b => { b.page = map.get(b.page); });
    neu.forEach((p, i) => { p.nr = i + 1; p.phrasen.forEach(ph => { ph.page = p.nr; }); });
    S.dateien = S.dateien.filter(d => d.id !== id); S.pdf = neu.length ? { pages: neu } : null; S.page = Math.min(S.page, Math.max(0, neu.length - 1)); S.fit = true; neuerStand();
    if (!S.pdf && S.step) S.ansicht = 'step';
  }
  const zSeiten = () => S.pdf ? S.pdf.pages.filter(p => p.art !== 'ablauf' && p.art !== 'referenz') : [], aSeiten = () => S.pdf ? S.pdf.pages.filter(p => p.art === 'ablauf') : [], rSeiten = () => S.pdf ? S.pdf.pages.filter(p => p.art === 'referenz') : [];
  const seitenName = p => (p.art === 'ablauf' ? 'Ablauf, ' : p.art === 'referenz' ? REF + ', ' : '') + 'Seite ' + p.nr;
  async function ladeAblauf(f, art) {                         // bestehender Ablauf des Kunden oder Referenz: PDF, Bild, Excel oder CSV
    let r;
    if (istPdf(f)) r = await FS.pdfLaden(await f.arrayBuffer());
    else if (istBild(f)) r = await FS.bildLaden(f);
    else if (istXlsx(f)) r = FS.tabellenSeiten(await FS.xlsxTabellen(await f.arrayBuffer()));
    else if (/\.(csv|txt)$/i.test(f.name)) r = FS.tabellenSeiten(FS.csvTabelle(await f.text()));
    else throw new Error('Format geht nicht. Bitte PDF, Bild, Excel (.xlsx) oder CSV.');
    seitenAnhaengen(r.pages, f.name, art || 'ablauf');
  }
  async function ablaufDateien(list, art) {
    const fs = [...list]; if (!fs.length) return;
    if (S.beispiel) { leeren(); setMat('', '', ''); }
    const ref = art === 'referenz'; FS.toast(ref ? (SW ? 'Lese Dateien …' : 'Lese Referenz …') : 'Lese Ablauf …', 60000); await new Promise(r => setTimeout(r, 30));
    const fehler = [], vorher = S.pdf ? S.pdf.pages.length : 0;
    for (const f of fs) { try { await ladeAblauf(f, art); } catch (e) { console.error(e); fehler.push(f.name + ': ' + (e.message || e)); } }
    if (S.pdf && S.pdf.pages.length > vorher) { S.ansicht = 'pdf'; S.page = vorher; S.fit = true; S.scrollZu = true; }
    await alles(); $('toast').hidden = true;
    if (fehler.length) FS.toast('Nicht gelesen: ' + fehler.join(' · '), 9000);
    else if (ref && SW) FS.toast('Angehängt. In Schritt 2 wird es wie die Zeichnung geschwärzt.', 6000);
    else if (ref) { S.schritt = 2; listen(); FS.toast('Referenz angehängt. Jetzt hier schwärzen: Kunde, Projekt- und Zeichnungsnummer, Namen.', 8000); }
    else FS.toast('Ablauf angehängt. In Schritt 2 wird er wie die Zeichnung geschwärzt.', 6000);
  }
  function infoLesen() {                                      // nur der Werkstoff-Vorschlag aus dem Zeichnungstext; Features erkennt Claude
    S.zinfo = {}; if (!S.pdf) return;
    const alle = []; zSeiten().forEach(p => alle.push(...p.phrasen)); S.zinfo = FS.zeichnungLesen(alle).info;
  }
  async function dateien(list) {
    let fs = [...list]; if (!fs.length) return;
    if (SW) { const tab = fs.filter(f => istXlsx(f) || /\.(csv|txt)$/i.test(f.name)); if (tab.length) { await ablaufDateien(tab); fs = fs.filter(f => !tab.includes(f)); if (!fs.length) return; } fs = fs.filter(f => !istPptx(f)); if (!fs.length) return; }
    const office = SW ? [] : fs.filter(f => istXlsx(f) || istPptx(f)); if (office.length) { schritt(4); for (const f of office) await bestandLaden(f); fs = fs.filter(f => !office.includes(f)); if (!fs.length) return; }
    const zs = fs.filter(f => istPdf(f) || istBild(f)), stps = fs.filter(istStep), stp = stps[0];
    if (!zs.length && !stp) {
      const n = fs[0].name.toLowerCase(), T = [[/\.(tiff?|bmp|gif|heic)$/, 'Dieses Bildformat geht nicht. Bitte die Zeichnung als PDF, PNG oder JPG speichern.'], [/\.(igs|iges)$/, 'IGES ist noch nicht eingebaut. Bitte im CAD als STEP exportieren.'], [/\.(stl|obj|3mf)$/, 'STL, OBJ und 3MF sind nur Dreiecksnetze ohne exakte Maße. Bitte ein STEP verwenden.'], [/\.(sldprt|sldasm|ipt|iam|catpart|catproduct|x_t|x_b|prt|asm|par|psm|jt|sat|3dm|f3d|dwg|dxf)$/, 'Native CAD-Dateien kann der Browser nicht lesen. Bitte im CAD als STEP exportieren.']].find(x => x[0].test(n));
      FS.toast(T ? T[1] : 'Bitte eine Zeichnung (PDF, PNG, JPG) oder eine STEP-/STP-Datei wählen.', 8000); $('fmt').open = true; return;
    }
    if (S.beispiel) { leeren(); setMat('', '', ''); }
    FS.toast('Lese Dateien …', 60000);
    await new Promise(r => setTimeout(r, 30));
    const fehler = [], vorher = S.pdf ? S.pdf.pages.length : 0;
    for (const f of zs) { try { await ladeZeichnung(f); } catch (e) { console.error(e); fehler.push(f.name + ': ' + (e.message || e)); } }
    if (stp) { try { ladeStep(await stp.text(), stp.name); } catch (e) { console.error(e); fehler.push(stp.name + ': ' + (e.message || e)); } }
    infoLesen(); if (!S.pdf && S.step) S.ansicht = 'step'; if (zs.length && S.pdf) { S.ansicht = 'pdf'; S.page = Math.min(vorher, S.pdf.pages.length - 1); S.fit = true; S.scrollZu = true; }
    await alles(); $('toast').hidden = true;
    if (fehler.length) { FS.toast('Nicht gelesen: ' + fehler.join(' · '), 9000); return; }
    if (stps.length > 1) FS.toast('Es geht nur ein STEP-Modell. Verwendet wird ' + stp.name + '.', 7000);
    const neu = S.pdf ? S.pdf.pages.slice(vorher) : [];
    if (neu.length && neu.every(x => x.gescannt)) FS.toast('Diese Zeichnung enthält keinen Text (gescannt, Bild oder 3D-PDF). Es gibt keine Vorschläge: bitte von Hand schwärzen.', 9000);
    if (neu.length && !S.werkstoff && !SW) werkstoffFragen();
  }
  async function beispielLaden() {
    leeren(); S.beispiel = true;
    seitenAnhaengen((await FS.pdfLaden(b64(window.FS_BEISPIEL_PDF).buffer)).pages, 'Beispiel_Flansch.pdf');
    ladeStep(new TextDecoder().decode(b64(window.FS_BEISPIEL_STEP)), 'Beispiel_Flansch.step');
    setMat('C45 (1.0503)', 'normalgeglüht', 'P'); S.ansicht = 'pdf'; infoLesen(); await alles();
  }
  function setMat(w, z, iso) { S.werkstoff = w; S.zustand = z; S.iso = iso != null && iso !== '' ? iso : FS.isoGruppe(w); $('mat').value = w; $('matZ').value = z; $('iso').value = S.iso; matHint(); }
  function matHint() { $('matHint').textContent = S.werkstoff ? (S.iso ? `ISO-Gruppe ${S.iso}. Stimmt das nicht, bitte ändern.` : 'ISO-Gruppe nicht erkannt, bitte wählen.') : 'Noch kein Werkstoff angegeben. Er bestimmt die Werkzeugsorte und später die GPS-Schnittdaten.'; }
  function werkstoffFragen() {
    const vor = (S.zinfo && S.zinfo.werkstoff) || store.get('mat');
    $('dMat').value = vor || ''; $('dMatZ').value = S.zustand || '';
    $('matDlgHint').textContent = S.zinfo && S.zinfo.werkstoff ? `In der Zeichnung steht „${S.zinfo.werkstoff}“. Bitte bestätigen oder ändern und den Zustand ergänzen.` : 'In der Zeichnung habe ich keinen Werkstoff gefunden. Er bestimmt die Werkzeugsorte und später die GPS-Schnittdaten.';
    $('matDlg').hidden = false; $('dMat').focus();
  }

  /* ================= Schwärzen ================= */
  function addBox(page, x, y, w, h, grund, quelle, text, aktiv = true) { const b = { id: S.bid++, page, x, y, w, h, grund, quelle, text: text || '', aktiv }; S.boxes.push(b); return b; }
  function autoBoxen(pages) {                                 // Vorschläge für diese Seiten neu suchen, von Hand Gezogenes bleibt
    const nrs = new Set(pages.map(p => p.nr));
    S.boxes = S.boxes.filter(b => !nrs.has(b.page) || b.quelle === 'manuell');
    const begr = $('begriffe').value.split(/[,;]/);
    pages.forEach(p => {
      FS.kundendatenFinden(p.phrasen, begr).forEach(t => addBox(p.nr, t.p.x - 2, t.p.y - 2, t.p.w + 4, t.p.hgt + 4, t.grund, 'auto', t.p.text));
      p.bilder.filter(b => b.w * b.h < 0.25 * p.w * p.h).forEach(b => addBox(p.nr, b.x - 1, b.y - 1, b.w + 2, b.h + 2, 'Bild/Logo', 'bild', 'Bild oder Logo'));
    });
  }
  function schriftfeld() {
    const p = S.pdf.pages[S.page], hits = S.boxes.filter(b => b.page === p.nr && b.quelle !== 'manuell' && b.quelle !== 'feld' && b.y > p.h * 0.45);
    if (hits.length < 2) { FS.toast('Schriftfeld nicht sicher erkannt. Bitte mit der Maus ein Rechteck aufziehen.'); return; }
    const x0 = Math.min(...hits.map(b => b.x)) - 8, y0 = Math.min(...hits.map(b => b.y)) - 8, x1 = Math.max(...hits.map(b => b.x + b.w)) + 8, y1 = Math.max(...hits.map(b => b.y + b.h)) + 8;
    S.boxes = S.boxes.filter(b => !(b.quelle === 'feld' && b.page === p.nr));
    addBox(p.nr, Math.max(0, x0), Math.max(0, y0), Math.min(p.w, x1) - Math.max(0, x0), Math.min(p.h, y1) - Math.max(0, y0), 'Schriftfeld', 'feld', 'Ganzes Schriftfeld');
    geaendert(); alles();
  }
  const geaendert = () => { if (!S.gesperrt) S.uebergeben = false; };          // nach jeder Änderung am Schwärzen gilt eine frühere Übergabe nicht mehr
  const aktivAuf = nr => S.boxes.filter(b => b.aktiv && b.page === nr).length;

  /* ================= Ansicht: alle Blätter und der Ablauf untereinander zum Durchscrollen, links Vorschaubilder ================= */
  const stage = $('stage'), blaetterEl = $('blaetter'), thumbsEl = $('thumbs');
  let bauSchluessel = '', renderLauf = 0;
  const seitenSkala = p => S.fit ? Math.max(0.2, (stage.clientWidth - 40) / p.w) : S.zoom;
  async function zeichne() {
    const hat = !!S.pdf, hatS = !!S.step, pdfAn = S.ansicht !== 'step';
    const tPdf = pdfAn && !hat, tStep = (!pdfAn && !hatS) || (tPdf && !hatS);
    const zu = S.gesperrt && !S.neuFrei; $('leerZu').hidden = !zu || !(tPdf || tStep);
    $('leer').hidden = zu || !(tPdf || tStep); $('upPdf').hidden = !tPdf; $('upAbl').hidden = !tPdf; $('upStep').hidden = !tStep;
    stage.hidden = thumbsEl.hidden = !pdfAn || !hat; $('v3d').hidden = pdfAn || !hatS;
    $('vbody').classList.toggle('mitThumbs', pdfAn && hat && S.pdf.pages.length > 1);
    $('pgNav').hidden = !pdfAn || !hat || S.pdf.pages.length < 2; $('zoomBar').hidden = !pdfAn || !hat; $('d3Bar').hidden = pdfAn || !hatS;
    const na = aSeiten().length, nz = zSeiten().length;
    $('vPdfN').textContent = nz ? ' ' + nz : ''; $('vAblN').textContent = na ? ' ' + na : '';
    if (!pdfAn) { tabsZeigen(); if (hatS) { info3d(); zeichne3d(); } hint(); return; }
    if (!hat) { blaetterEl.innerHTML = ''; thumbsEl.innerHTML = ''; bauSchluessel = ''; tabsZeigen(); hint(); return; }
    const key = S.pdf.pages.map(p => p.datei + ':' + p.nr).join(',') + '|' + (S.fit ? 'fit' + stage.clientWidth : S.zoom.toFixed(3));
    if (key !== bauSchluessel) await aufbauen(key); else alleOverlays();
    if (S.scrollZu) { S.scrollZu = false; const el = blaetterEl.children[S.page]; if (el) stage.scrollTo({ top: el.offsetTop - 12, behavior: 'smooth' }); }
    seiteMelden(); hint();
  }
  async function aufbauen(key) {
    bauSchluessel = key; const lauf = ++renderLauf, dpr = Math.min(window.devicePixelRatio || 1, 2);
    blaetterEl.innerHTML = ''; thumbsEl.innerHTML = ''; let gruppe = '';
    S.pdf.pages.forEach((p, i) => {
      const art = p.art === 'ablauf' ? 'Ablauf' : p.art === 'referenz' ? REF : 'Zeichnung';
      if (art !== gruppe) { gruppe = art; thumbsEl.insertAdjacentHTML('beforeend', `<div class="tgrp">${art}</div>`); }
      const k = seitenSkala(p), b = document.createElement('div'); b.className = 'blatt' + (p.art === 'ablauf' || p.art === 'referenz' ? ' abl' : ''); b.dataset.i = i;
      b.style.width = Math.round(p.w * k) + 'px'; b.style.height = Math.round(p.h * k) + 'px';
      b.innerHTML = `<canvas class="cv"></canvas><canvas class="ov" data-i="${i}"></canvas><span class="pn"></span>`; blaetterEl.appendChild(b);
      thumbsEl.insertAdjacentHTML('beforeend', `<button class="tb${p.art === 'ablauf' ? ' abl' : ''}" data-p="${i}" aria-label="${seitenName(p)}"><canvas></canvas><span>${p.art === 'ablauf' ? 'A' : p.art === 'referenz' ? 'R' : ''}${p.nr}</span><b></b></button>`);
    });
    alleOverlays(true);
    for (let i = 0; i < S.pdf.pages.length; i++) {                 // nacheinander rendern, sichtbare Seite zuerst wäre schöner, so bleibt es einfach
      if (lauf !== renderLauf) return;
      const p = S.pdf.pages[i], b = blaetterEl.children[i], cv = b.querySelector('.cv'), ov = b.querySelector('.ov'), k = seitenSkala(p);
      await FS.seiteRendern(p, k * dpr, cv); if (lauf !== renderLauf) return;
      cv.style.width = ov.style.width = b.style.width; cv.style.height = ov.style.height = b.style.height; ov.width = cv.width; ov.height = cv.height; overlay(i);
      const t = thumbsEl.querySelector(`[data-p="${i}"] canvas`); if (t) { const tw = 120, th = Math.round(tw * p.h / p.w); t.width = tw; t.height = th; t.getContext('2d').drawImage(cv, 0, 0, tw, th); }
    }
  }
  function alleOverlays(nurText) {
    if (!S.pdf) return;
    S.pdf.pages.forEach((p, i) => {
      const b = blaetterEl.children[i]; if (!b) return; const n = aktivAuf(p.nr);
      b.querySelector('.pn').textContent = `${seitenName(p)}${n ? ' · ' + stellen(n) + ' geschwärzt' : ''}`;
      const t = thumbsEl.querySelector(`[data-p="${i}"] b`); if (t) { t.textContent = n || ''; t.parentNode.classList.toggle('leer', !n); }
      if (!nurText) overlay(i);
    });
  }
  function overlay(i, temp) {
    if (!S.pdf) return; const b = blaetterEl.children[i]; if (!b) return; const ov = b.querySelector('.ov'), p = S.pdf.pages[i]; if (!ov.width) return;
    const k = ov.width / p.w, c = ov.getContext('2d'); c.clearRect(0, 0, ov.width, ov.height);
    S.boxes.filter(x => x.page === p.nr).forEach(x => {
      if (x.aktiv) { c.fillStyle = '#000'; c.fillRect(x.x * k, x.y * k, x.w * k, x.h * k); }
      else { c.setLineDash([5, 4]); c.lineWidth = 1.5; c.strokeStyle = '#ff375f'; c.strokeRect(x.x * k, x.y * k, x.w * k, x.h * k); c.setLineDash([]); }
      if (S.selBox === x.id) { c.lineWidth = 3; c.strokeStyle = '#ffd60a'; c.strokeRect(x.x * k - 2, x.y * k - 2, x.w * k + 4, x.h * k + 4); }
    });
    if (temp) { c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(temp.x * k, temp.y * k, temp.w * k, temp.h * k); }
  }
  function tabsZeigen() {
    const st = S.ansicht === 'step', cur = S.pdf && S.pdf.pages[S.page], abl = !!cur && cur.art === 'ablauf';
    $('vPdf').setAttribute('aria-pressed', !st && !abl); $('vAbl').setAttribute('aria-pressed', !st && abl); $('vStep').setAttribute('aria-pressed', st);
    $('vAbl').disabled = !aSeiten().length; $('vPdf').disabled = !zSeiten().length && !!aSeiten().length;
  }
  function seiteMelden() {                                     // welche Seite gerade im Blick ist: Beschriftung, Vorschau, Reiter
    if (!S.pdf) return; const p = S.pdf.pages[S.page]; if (!p) return;
    $('pgLbl').textContent = (p.art === 'ablauf' ? 'Ablauf · ' : p.art === 'referenz' ? REF + ' · ' : 'Blatt ') + (S.page + 1) + ' von ' + S.pdf.pages.length;
    thumbsEl.querySelectorAll('.tb').forEach(t => t.classList.toggle('on', +t.dataset.p === S.page));
    const on = thumbsEl.querySelector('.tb.on'); if (on && thumbsEl.scrollHeight > thumbsEl.clientHeight) { const r = on.offsetTop - thumbsEl.scrollTop; if (r < 0 || r > thumbsEl.clientHeight - 60) thumbsEl.scrollTop = on.offsetTop - 40; }
    tabsZeigen();
  }
  let scrollT; stage.addEventListener('scroll', () => { clearTimeout(scrollT); scrollT = setTimeout(() => {
    const mitte = stage.scrollTop + stage.clientHeight * 0.35; let best = 0;
    [...blaetterEl.children].forEach((b, i) => { if (b.offsetTop <= mitte) best = i; });
    if (best !== S.page) { S.page = best; seiteMelden(); }
  }, 60); });
  thumbsEl.addEventListener('click', e => { const t = e.target.closest('[data-p]'); if (t) zuSeite(+t.dataset.p); });
  function hint() {
    const h = $('vHint');
    if (!S.pdf && !S.step) h.textContent = 'Die Dateien werden nur in diesem Browserfenster gelesen. Zum Ausprobieren gibt es rechts ein Beispiel.';
    else if (S.ansicht === 'step') h.textContent = S.step ? 'STEP-Modell ohne Kundendaten. Ziehen dreht, mit „Verschieben“ oder rechter Maustaste verschieben, Mausrad zoomt.' : 'Kein STEP-Modell geladen.';
    else if (!S.pdf) h.textContent = 'Noch keine Zeichnung geladen. Ohne Zeichnung fehlen Claude Passungen, Gewinde und Toleranzen.';
    else if (S.schritt === 2) h.textContent = 'Mit der Maus ein Rechteck aufziehen, um zu schwärzen. Klick auf einen Balken schaltet ihn aus und wieder ein. Alle Seiten liegen untereinander.';
    else h.textContent = 'Schwarze Balken zeigen, was beim Speichern' + (SW ? '' : ' und bei der Übergabe') + ' unkenntlich ist.';
    blaetterEl.classList.toggle('draw', S.schritt === 2);
    const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    $('stift').hidden = !(touch && S.schritt === 2 && S.pdf && S.ansicht !== 'step');
    blaetterEl.classList.toggle('stift', stiftAn);
    if (touch && S.schritt === 2 && S.pdf && S.ansicht !== 'step') h.textContent = stiftAn ? 'Finger ziehen schwärzt. Tippen auf einen Balken schaltet ihn aus und ein. Zum Scrollen „Schwärzen mit Finger“ wieder ausschalten.' : 'Wischen scrollt durch alle Seiten. Zum Schwärzen oben „Schwärzen mit Finger“ einschalten.';
  }
  let stiftAn = false;
  $('stift').onclick = () => { stiftAn = !stiftAn; $('stift').setAttribute('aria-pressed', stiftAn); hint(); };
  // Rechtecke ziehen, auf jedem Blatt
  let drag = null;
  const pos = (e, ov, p) => { const r = ov.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * p.w, y: (e.clientY - r.top) / r.height * p.h }; };
  const rect = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  blaetterEl.addEventListener('pointerdown', e => {
    const ov = e.target.closest('.ov'); if (!ov || S.schritt !== 2 || !S.pdf) return; if (e.pointerType === 'touch' && !stiftAn) return; const i = +ov.dataset.i, p = S.pdf.pages[i];
    if (S.page !== i) { S.page = i; seiteMelden(); }
    drag = { ov, i, p, a: pos(e, ov, p), moved: false }; ov.setPointerCapture(e.pointerId); e.preventDefault();
  });
  blaetterEl.addEventListener('pointermove', e => { if (!drag) return; const b = pos(e, drag.ov, drag.p); drag.b = b; if (Math.abs(b.x - drag.a.x) + Math.abs(b.y - drag.a.y) > 4) drag.moved = true; if (drag.moved) overlay(drag.i, rect(drag.a, b)); });
  blaetterEl.addEventListener('pointerup', () => {
    if (!drag) return; const d = drag; drag = null; const p = d.p;
    if (d.moved && d.b) { const r = rect(d.a, d.b); if (r.w > 3 && r.h > 3) { const b = addBox(p.nr, r.x, r.y, r.w, r.h, 'von Hand', 'manuell', 'Rechteck von Hand'); S.selBox = b.id; } }
    else { const hit = S.boxes.slice().reverse().find(b => b.page === p.nr && d.a.x >= b.x && d.a.x <= b.x + b.w && d.a.y >= b.y && d.a.y <= b.y + b.h); if (hit) { hit.aktiv = !hit.aktiv; S.selBox = hit.id; } }
    geaendert(); listen(); alleOverlays();
  });

  /* ---- 3D-Modell: drehen, verschieben, zoomen, feste Ansichten, wahlweise mit Tiefe ---- */
  const c3 = $('c3d'), V3 = { zoom: 1, px: 0, py: 0, tiefe: false, modus: 'dreh' };
  const ANSICHT = { iso: [-0.6, 1.05], oben: [0, 0.05], vorne: [0, Math.PI / 2], seite: [-Math.PI / 2, Math.PI / 2] };
  function zeichne3d() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = c3.clientWidth, H = c3.clientHeight; if (!W) return;
    c3.width = W * dpr; c3.height = H * dpr; const c = c3.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    if (!S.step) return;
    const bb = S.step.bbox, ctr = bb.map(b => (b[0] + b[1]) / 2), rad = Math.hypot(...bb.map(b => (b[1] - b[0]) / 2)) || 1, sc = Math.min(W, H) * 0.42 / rad * V3.zoom;
    const ca = Math.cos(S.rot.a), sa = Math.sin(S.rot.a), cb = Math.cos(S.rot.b), sb = Math.sin(S.rot.b);
    const pj = p => { const x = p[0] - ctr[0], y = p[1] - ctr[1], z = p[2] - ctr[2], x1 = x * ca - y * sa, y1 = x * sa + y * ca; return [W / 2 + V3.px + x1 * sc, H / 2 + V3.py - (z * sb - y1 * cb) * sc, (z * cb + y1 * sb) / rad]; };
    const css = getComputedStyle(document.body), farbe = css.getPropertyValue('--step').trim() || '#fff';
    const g = c.createRadialGradient(W / 2 + V3.px, H / 2 + V3.py, 0, W / 2 + V3.px, H / 2 + V3.py, rad * sc * 1.1);
    g.addColorStop(0, 'color-mix(in srgb, ' + farbe + ' 14%, transparent)'); g.addColorStop(1, 'transparent');
    try { c.fillStyle = g; c.fillRect(0, 0, W, H); } catch (e) { /* ohne Schein */ }
    c.lineCap = 'round'; c.lineJoin = 'round';
    if (!V3.tiefe) { c.lineWidth = 1.1; c.strokeStyle = 'rgba(245,245,247,.88)'; c.beginPath(); S.step.draht.forEach(l => l.forEach((p, i) => { const q = pj(p); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); })); c.stroke(); return; }
    const segs = []; S.step.draht.forEach(l => { for (let i = 1; i < l.length; i++) { const a = pj(l[i - 1]), b = pj(l[i]); segs.push([a, b, (a[2] + b[2]) / 2]); } });
    segs.sort((a, b) => a[2] - b[2]);                          // hinten zuerst, vorne hell und kräftig
    segs.forEach(s => { const t = Math.max(0, Math.min(1, (s[2] + 1) / 2)); c.strokeStyle = `rgba(245,245,247,${0.18 + 0.8 * t})`; c.lineWidth = 0.7 + 1.3 * t; c.beginPath(); c.moveTo(s[0][0], s[0][1]); c.lineTo(s[1][0], s[1][1]); c.stroke(); });
  }
  function info3d() {
    if (!S.step) { $('info3d').hidden = true; return; } const st = S.step, nb = (st.bohrungen || []).reduce((a, b) => a + (b.n || 1), 0), ng = (st.bohrungen || []).filter(b => b.gewinde).reduce((a, b) => a + (b.n || 1), 0);
    $('info3d').hidden = false; $('info3d').innerHTML = `<b>${esc(lokal ? 'Bauteil_anonym.step' : 'STEP ohne Kundendaten')}</b><br>${esc(st.rohteil || '')}${st.rohteil ? ' · ' : ''}${st.nFlaechen} Flächen<br>${nb} Bohrungen${ng ? ' · ' + ng + ' Gewinde' : ''}`;
  }
  let rdrag = null;
  c3.addEventListener('contextmenu', e => e.preventDefault());
  const finger = new Map(); let pinch = null;
  const abst = () => { const f = [...finger.values()]; return Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y); };
  c3.addEventListener('pointerdown', e => { finger.set(e.pointerId, { x: e.clientX, y: e.clientY }); c3.setPointerCapture(e.pointerId);
    if (finger.size === 2) { rdrag = null; const f = [...finger.values()]; pinch = { d: abst(), z: V3.zoom, mx: (f[0].x + f[1].x) / 2, my: (f[0].y + f[1].y) / 2 }; return; }
    rdrag = { x: e.clientX, y: e.clientY, pan: V3.modus === 'pan' || e.button === 2 || e.shiftKey }; c3.classList.add('zieht'); });
  const fingerWeg = e => { finger.delete(e.pointerId); if (finger.size < 2) pinch = null; if (!finger.size) { rdrag = null; c3.classList.remove('zieht'); } };
  c3.addEventListener('pointercancel', fingerWeg);
  c3.addEventListener('pointermove', e => { if (finger.has(e.pointerId)) finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && finger.size === 2) { const f = [...finger.values()], mx = (f[0].x + f[1].x) / 2, my = (f[0].y + f[1].y) / 2; V3.zoom = Math.max(0.3, Math.min(8, pinch.z * abst() / pinch.d)); V3.px += mx - pinch.mx; V3.py += my - pinch.my; pinch.mx = mx; pinch.my = my; zeichne3d(); return; }
    if (!rdrag) return; const dx = e.clientX - rdrag.x, dy = e.clientY - rdrag.y;
    if (rdrag.pan) { V3.px += dx; V3.py += dy; } else { S.rot.a += dx * 0.01; S.rot.b = Math.max(0.02, Math.min(3.12, S.rot.b + dy * 0.01)); }
    rdrag.x = e.clientX; rdrag.y = e.clientY; zeichne3d(); });
  c3.addEventListener('pointerup', fingerWeg);
  c3.addEventListener('wheel', e => { e.preventDefault(); V3.zoom = Math.max(0.3, Math.min(8, V3.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12))); zeichne3d(); }, { passive: false });
  document.querySelectorAll('.vcube [data-v]').forEach(b => b.addEventListener('click', () => { const v = ANSICHT[b.dataset.v]; S.rot.a = v[0]; S.rot.b = v[1]; zeichne3d(); }));
  document.querySelectorAll('.hud [data-m]').forEach(b => b.addEventListener('click', () => { V3.modus = b.dataset.m; document.querySelectorAll('.hud [data-m]').forEach(x => x.setAttribute('aria-pressed', x === b)); }));
  $('d3Plus').onclick = () => { V3.zoom = Math.min(8, V3.zoom * 1.25); zeichne3d(); }; $('d3Minus').onclick = () => { V3.zoom = Math.max(0.3, V3.zoom / 1.25); zeichne3d(); };
  const tiefeSetzen = t => { V3.tiefe = t; $('d3Draht').setAttribute('aria-pressed', !t); $('d3Tiefe').setAttribute('aria-pressed', t); zeichne3d(); };
  $('d3Draht').onclick = () => tiefeSetzen(false); $('d3Tiefe').onclick = () => tiefeSetzen(true);
  $('d3Reset').onclick = () => { Object.assign(V3, { zoom: 1, px: 0, py: 0 }); S.rot.a = ANSICHT.iso[0]; S.rot.b = ANSICHT.iso[1]; zeichne3d(); };

  /* ================= Listen ================= */
  const seiten = n => n + (n === 1 ? ' Seite' : ' Seiten'), stellen = n => n + (n === 1 ? ' Stelle' : ' Stellen');
  function listen() {
    document.body.dataset.step = S.schritt;
    const ord = FS.arbDa(S), nurOrd = FS.nurOrdner(S);
    document.body.classList.toggle('einfach', S.einfach); $('einfachBtn').setAttribute('aria-pressed', S.einfach); $('einfachBox').hidden = !S.einfach;
    $('einfachT').textContent = S.einfach ? 'Ein: nur deine Anweisungen gehen an Claude. Zum Ausschalten nochmals tippen.' : 'Blendet alle zusätzlichen Angaben aus. Es bleibt nur ein Feld für deine Anweisungen.';
    const np = zSeiten().length, na = aSeiten().length, akt = S.boxes.filter(b => b.aktiv).length;
    $('chipBsp').hidden = !S.beispiel;
    $('chipNet').textContent = S.uebergeben ? 'Dateien für Claude gespeichert' : lokal ? 'Lokal: diese Datei kann keine Verbindung aufbauen' : 'Lokal im Browser: nichts wird gesendet';
    $('chipNet').classList.toggle('sent', S.uebergeben);
    [1, 2, 3].forEach(i => { $('tab' + i).classList.toggle('lock', gesperrtSchritt(i)); $('tab' + i).setAttribute('aria-disabled', gesperrtSchritt(i)); });
    $('w4Ueb').hidden = !S.gesperrt; $('w4UebT').textContent = (S.uebergebenAm ? 'Übergeben am ' + S.uebergebenAm + '. ' : '') + 'Originale, Schwärzungen und Schwärz-Begriffe sind aus SKORTOOL gelöscht. Im Chat liegen nur die geschwärzten Dateien. Für Schritt 4 bleiben Projekt-Nr., Werkstoff, Vorgaben und Chat. Schritt 1 bis 3 sind für dieses Projekt gesperrt.'; $('w4Neu').hidden = S.neuFrei;
    [1, 2, 3, 4].forEach(i => { $('tab' + i).setAttribute('aria-selected', S.schritt === i); $('tab' + i).classList.toggle('done', S.schritt !== i && ((i < 3 && !!(S.pdf || S.step || ord) && i < S.schritt) || (i === 3 && S.uebergeben))); $('pane' + i).hidden = S.schritt !== i; });
    // 1
    $('tab1s').textContent = np || na || S.step || ord ? [ord ? 'Ordner' : '', np ? 'Zeichnung ' + seiten(np) : '', S.step ? 'STEP' : '', na ? 'Ablauf' : ''].filter(Boolean).join(' + ') : 'Zeichnung und STEP';
    { const l = FS.arb(S).liste || [], pf = String(S.arb.pfad || '').trim(); $('arbSel').hidden = !FS.arbName(S); $('arbN').textContent = FS.arbName(S); $('arbZ').textContent = l.length === 1 ? '1 Datei' : l.length + ' Dateien';
      $('arbBox').classList.toggle('da', ord); $('arbPick').textContent = FS.arbName(S) ? 'Anderen Ordner' : 'Ordner wählen';
      const falsch = pf && !FS.arbPfad(S), tr = FS.trefferIn(pf, kundenBegriffe());
      $('arbHint').textContent = falsch ? 'Das ist kein vollständiger Pfad. Er beginnt z. B. mit C:\\ oder \\\\Server\\.' : tr.length ? 'Im Pfad steht ein Begriff, der geschwärzt werden soll: ' + tr.join(', ') + '.' : FS.arbName(S) && !FS.arbPfad(S) ? 'Der Browser verrät den vollständigen Pfad nicht. Trag ihn oben ein, sonst sucht Claude den Ordner „' + FS.arbName(S) + '“ selbst.' : ord ? 'Claude bekommt Pfad und Dateiliste im Auftrag und holt sich die Unterlagen dort. Schwärzen entfällt für den Ordner.' : 'Fragt der Browser „Dateien hochladen?“, bleibt trotzdem alles hier: gelesen werden nur Namen und Größen.';
      $('arbHint').classList.toggle('fehler', !!(falsch || tr.length));
      $('go2').dataset.go = nurOrd ? 3 : 2; $('go2').textContent = nurOrd ? 'Weiter zu Claude (Schwärzen entfällt)' : 'Weiter zum Schwärzen'; }
    $('files').innerHTML = S.dateien.map(d => `<li><span class="t${d.art === 'ablauf' || d.art === 'referenz' ? ' abl' : ''}">${d.art === 'ablauf' ? 'ABLAUF' : d.art === 'referenz' ? REF.toUpperCase() : /\.pdf$/i.test(d.name) ? 'PDF' : 'BILD'}</span><span class="n">${esc(d.name)}</span><span class="muted">${seiten(d.n)}</span><button class="x" data-z="${d.id}" aria-label="${esc(d.name)} entfernen" title="entfernen">×</button></li>`).join('')
      + (S.step ? `<li><span class="t">STEP</span><span class="n">${esc(S.stepName)}</span><span class="muted">${S.step.nFlaechen} Flächen</span><button class="x" data-s="1" aria-label="STEP entfernen" title="entfernen">×</button></li>` : '');
    // 2
    $('tab2s').textContent = S.pdf ? stellen(akt) + ' geschwärzt' : nurOrd ? 'nicht nötig (Ordner)' : 'Kundendaten entfernen';
    $('arbNote2').hidden = !ord; $('pane2').classList.toggle('nurOrdner', nurOrd);
    $('arbNote2B').textContent = nurOrd ? 'Keine Schwärzung nötig: Ordner gewählt' : 'Der Ordner braucht keine Schwärzung';
    $('arbNote2T').textContent = nurOrd ? 'Claude holt sich die Unterlagen selbst aus dem Ordner an deinem PC. SKORTOOL gibt nichts weiter, angehängt wird nur der Auftrag. Die Dateien im Ordner sind nicht geschwärzt: Claude darf sie lesen, übernimmt Kundennamen laut Auftrag aber nirgends hin, auch nicht in Dateinamen oder an den Sandvik-Claude.' : 'Claude liest den Ordner direkt an deinem PC. Die hochgeladenen Dateien unten werden trotzdem geschwärzt, bevor sie mitgehen.';
    $('bSum').innerHTML = `<span><b>${akt}</b> geschwärzt</span><span><b>${S.boxes.length - akt}</b> ausgeschaltet</span><span><b>${S.boxes.filter(b => b.quelle === 'manuell').length}</b> von Hand</span>`;
    const ng = np + na; $('pgList').hidden = ng < 2;
    if (ng > 1) $('pgList').innerHTML = S.pdf.pages.map((p, i) => { const n = aktivAuf(p.nr); return `<button class="pg${i === S.page ? ' sel' : ''}${n ? '' : ' leer'}" data-p="${i}" title="${n ? stellen(n) + ' geschwärzt' : 'Auf dieser Seite ist nichts geschwärzt'}">${p.art === 'ablauf' ? 'Abl. ' : 'S. '}${p.nr}<b>${n}</b></button>`; }).join('');
    $('blist').innerHTML = S.boxes.length ? S.boxes.map(b => `<li class="${S.selBox === b.id ? 'sel' : ''}" data-id="${b.id}"><input type="checkbox" id="bx${b.id}" ${b.aktiv ? 'checked' : ''} aria-label="schwärzen"><span class="tx">${esc(b.text)}${np + na > 1 ? ' <span class="gr">S. ' + b.page + '</span>' : ''}</span><span class="gr">${esc(b.grund)}</span><button class="x" aria-label="entfernen" title="entfernen">×</button></li>`).join('') : '<li class="muted">Keine Vorschläge. Rechtecke mit der Maus in der Zeichnung aufziehen.</li>';
    $('stepAnonBox').hidden = !S.stepAnon;
    if (S.stepAnon) { $('stepAnon').innerHTML = S.stepAnon.gefunden.map(g => `<dt>${esc(g[0])}</dt><dd>${esc(g[1])}</dd>`).join('') || '<dt>Kopfdaten</dt><dd>keine Einträge</dd>'; $('stepAnonN').textContent = `Dazu ${S.stepAnon.namenEntfernt} Namen im Datenteil geleert. Die Geometrie bleibt unverändert.`; }
    $('xStep').disabled = !S.stepAnon; $('xPdf').disabled = $('xPng').disabled = !S.pdf;
    // 3
    vgZeigen();
    const ohne = zSeiten().filter(p => !aktivAuf(p.nr)).map(p => p.nr), fr = FS.VORGABEN.filter(f => f.frag), nf = FS.vorgabenFehlt(S).length;
    const gz = zSeiten().reduce((a, p) => a + aktivAuf(p.nr), 0), ga = aSeiten().reduce((a, p) => a + aktivAuf(p.nr), 0), fertig = fr.length - nf;
    const kacheln = [                                          // [Zustand, Titel, Zeile, Zusatz]
      np ? [ohne.length ? 'warn' : 'ok', 'Zeichnung', `${seiten(np)} · ${stellen(gz)} geschwärzt`, ohne.length ? `Nichts geschwärzt auf Seite ${ohne.join(', ')}` : 'als Bild-PDF, ohne Text'] : ['fehlt', 'Zeichnung', 'nicht geladen', na ? 'Excel entsteht aus dem Ablauf' : ''],
      ...(rSeiten().length ? [[rSeiten().some(p => !aktivAuf(p.nr)) ? 'warn' : 'ok', 'Referenz', `${seiten(rSeiten().length)} · ${stellen(rSeiten().reduce((a, p) => a + aktivAuf(p.nr), 0))} geschwärzt`, 'ähnliches Projekt als Vorlage']] : []),
      ...(na ? [[aSeiten().some(p => !aktivAuf(p.nr)) ? 'warn' : 'ok', 'Bestehender Ablauf', `${seiten(na)} · ${stellen(ga)} geschwärzt`, 'geht als eigene Datei mit']] : []),
      S.stepAnon ? ['ok', 'STEP-Modell', 'ohne Kundendaten', `${S.stepAnon.gefunden.length} Kopfeinträge, ${S.stepAnon.namenEntfernt} Namen entfernt`] : ['fehlt', 'STEP-Modell', 'nicht geladen', ''],
      [S.werkstoff ? 'ok' : 'warn', 'Werkstoff', S.werkstoff ? esc(S.werkstoff) : 'noch offen', S.werkstoff ? (S.iso ? 'ISO-Gruppe ' + S.iso : '') : 'bestimmt Sorte und Schnittdaten'],
    ];
    if (S.einfach) for (let i = kacheln.length - 1; i >= 0; i--) if (kacheln[i][1] === 'Werkstoff') kacheln.splice(i, 1);
    if (ord) { const l = FS.arb(S).liste || []; kacheln.unshift(['ok', 'Arbeitsordner', esc(FS.arbPfad(S) || FS.arbName(S)), (l.length ? (l.length === 1 ? '1 Datei' : l.length + ' Dateien') + ', ' : '') + 'nicht hochgeladen, Claude holt sie am PC']); for (let i = kacheln.length - 1; i > 0; i--) if (kacheln[i][0] === 'fehlt') kacheln.splice(i, 1); }
    const zeichen = { ok: '✓', warn: '!', fehlt: '–' };
    $('mitList').innerHTML = kacheln.map(k => `<li class="${k[0]}"><span class="ic" aria-hidden="true">${zeichen[k[0]]}</span><span class="t"><b>${k[1]}</b><span>${k[2]}</span>${k[3] ? `<small>${k[3]}</small>` : ''}</span></li>`).join('')
      + `<li class="vorg ${nf ? '' : 'ok'}"><span class="t"><b>Vorgaben für Claude</b><span>${fertig} von ${fr.length} angegeben${nf ? ' · den Rest entscheidet Claude' : ''}</span></span><span class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${fr.length}" aria-valuenow="${fertig}"><i style="width:${Math.round(fertig / fr.length * 100)}%"></i></span></li>`;
    $('tab3s').textContent = S.uebergeben ? 'Dateien gespeichert' : 'Angaben und Übergabe';
    $('claudeBtn').disabled = !S.pdf && !S.stepAnon && !ord;
    $('claudeMode').textContent = 'Vor dem Speichern siehst du jede Seite und den ganzen Auftrag und musst alles freigeben. ' + (lokal ? 'Diese lokale Datei baut keine Verbindung auf.' : 'Der Scanner sendet selbst nichts.') + ' Den Chat öffnest du mit einem Klick und hängst die Dateien dort an.';
    const hatZ = zSeiten().length > 0, beide = hatZ && S.stepAnon, abl = aSeiten().length ? ' und Ablauf' : '';
    $('dlAkt').disabled = !S.pdf && !S.stepAnon; $('dlAkt').hidden = nurOrd; $('dlAkt').textContent = beide || abl ? 'Nur Dateien herunterladen' : hatZ ? 'Nur Zeichnung (PDF) herunterladen' : S.stepAnon ? 'Nur STEP herunterladen' : 'Zeichnung (PDF) und STEP herunterladen';
    $('aufTxt').textContent = FS.auftrag(S);
    { const h = FS.herkunft(S); $('hChatsN').textContent = h.chats.length ? (h.chats.length === 1 ? '1 Chat' : h.chats.length + ' Chats') : '';
      $('hChatsHint').textContent = h.falsch.length ? 'Kein Claude-Link: ' + h.falsch.join(', ') + '. Bitte die Adresse oben im Chat kopieren.' : 'Claude liest diese Chats über die Suche in früheren Chats und übernimmt Entscheidungen und offene Punkte.';
      $('hChatsHint').classList.toggle('fehler', !!h.falsch.length);
      const nr = rSeiten().length; $('hRefN').textContent = nr ? 'Referenz geschwärzt dabei' : h.datei ? 'mit Referenzdatei' : h.ordner ? 'Ordner angegeben' : '';
      $('hRefT').textContent = nr ? seiten(nr) + ' · ' + stellen(rSeiten().reduce((a, p) => a + aktivAuf(p.nr), 0)) + ' geschwärzt, geht als Referenz_geschwaerzt.pdf mit' : 'noch keine';
      const tr = FS.trefferIn([h.ordner, h.datei, h.aehnlich].join(' '), kundenBegriffe()); $('hWarn').hidden = !tr.length; $('hWarn').textContent = tr.length ? 'Hier steht ein Begriff, der geschwärzt werden soll: ' + tr.join(', ') + '. Bitte entfernen oder den Ordner umbenennen.' : ''; }
    // 4
    $('gpsTag').textContent = S.gpsBenutzt ? 'Auftrag kopiert' : 'offen'; $('gpsTag').classList.toggle('da', S.gpsBenutzt);
    const frei = FS.weiterFrei(S);
    $('w4Err').hidden = frei; $('tab4').classList.toggle('gesperrt', !frei);
    $('w4ErrT').textContent = (warSchon ? 'Zeichnung, STEP oder Schwärzung wurden seit der letzten Übergabe geändert. Bitte den aktuellen Stand in Schritt 3 neu übergeben, sonst arbeitet Claude mit alten Dateien.' : 'PPT, GPS und CutView bauen auf der Excel auf, die Claude im Chat anlegt. Bitte zuerst in Schritt 3 die Dateien freigeben und an Claude übergeben.') + ' Gibt es schon einen Chat oder eine fertige Excel zu diesem Bauteil, verbinde ihn unten.';
    ['pptBtn', 'gpsBtn', 'cvBtn'].forEach(i => { $(i).disabled = !frei; });
    $('tab4s').textContent = !S.uebergeben && frei ? 'mit bestehendem Chat' : 'PPT, GPS, CutView, Umarbeiten';
    bestandZeigen();
    { const z = S.gesperrt; $('bChat').closest('.f').hidden = z; $('bstBox').querySelector('header b').textContent = z ? 'Stand ergänzen' : 'Bestehenden Chat verbinden';
      $('bstInfo').textContent = z ? 'Der Chat aus der Übergabe ist schon verbunden: alle Aufträge hier gehören in diesen Chat. Gib am besten den Projektordner an, dann holt Claude die neueste Excel und PPT dort selbst. Hochgeladene Dateien werden nur hier im Browser gelesen, im Chat anhängen musst du sie selbst.' : 'Ein Chat-Link, der Projektordner oder eine fertige Excel schaltet die Weiterbearbeitung frei. Hochgeladene Dateien werden nur hier im Browser gelesen, im Chat anhängen musst du sie selbst.'; }
    kdLesen(); $('gpsTxt').textContent = FS.gpsAuftrag(S); $('pptTxt').textContent = FS.pptAuftrag(S); $('cvTxt').textContent = FS.cutviewAuftrag(S);
    dZeigen(frei);
    if (FS.nachListen) FS.nachListen();
  }
  /* ---- Bestehender Chat, Excel, PPT, CutView-Nummer ---- */
  const dateiZeile = (x, was) => x ? `${esc(x.name)}<small>${was}</small>` : 'noch keine';
  function bestandZeigen() {
    const b = S.best, link = FS.chatLinkPruefen(b.chat), roh = $('bChat').value.trim();
    $('bChat').classList.toggle('da', !!link); $('bChat').classList.toggle('falsch', !!roh && !link);
    $('bChatAuf').href = link || 'https://claude.ai/recents'; $('bChatAuf').setAttribute('aria-disabled', link ? 'false' : 'true');
    $('bChatHint').textContent = roh && !link ? 'Das ist kein Link zu einem bestehenden Claude-Chat. Er sieht so aus: https://claude.ai/chat/… oder https://claude.ai/project/…' : link ? 'Verbunden. Die Aufträge A bis D gehen in diesen Chat.' : 'Im Chat oben die Adresse kopieren und hier einfügen.';
    const x = b.excel, p = b.ppt;
    $('bXlsxT').innerHTML = dateiZeile(x, x ? (x.referenz ? `${x.pos} Pos., davon ${x.gruppen} Werkzeuggruppen` : `kein Referenz-Aufbau erkannt (Blätter: ${esc(x.blaetter.join(', ')) || 'keine'})`) + (x.gps ? `, GPS-Werte bei ${x.gps} Pos.` : ', noch ohne GPS-Werte') : '');
    $('bPptxT').innerHTML = dateiZeile(p, p ? `${p.folien} Folien${p.platzhalter ? ', mit Platzhaltern [KUNDE] …' : ''}${p.schnittdaten ? ', Schnittdaten-Tabellen gefüllt' : ''}` : '');
    $('bXlsx').classList.toggle('da', !!x); $('bPptx').classList.toggle('da', !!p); $('bXlsxX').hidden = !x; $('bPptxX').hidden = !p;
    $('bCv').classList.toggle('da', !!FS.cvNummer(S));
    { const o = FS.ordnerPfad(S), roh = $('bOrdner').value.trim(); $('bOrdner').classList.toggle('da', !!o); $('bOrdner').classList.toggle('falsch', !!roh && !o);
      $('bOrdnerHint').textContent = roh && !o ? 'Das sieht nicht nach einem Ordnerpfad aus. Er beginnt z. B. mit C:\\, D:\\ oder \\\\Server\\.' : o ? 'Claude holt sich Excel und PPT in diesem Ordner selbst und speichert neue Versionen dort.' : 'Pfad im Explorer oben aus der Adresszeile kopieren. Claude holt sich Excel und PPT dort am PC selbst und speichert neue Versionen in denselben Ordner. Der Pfad darf keine Kundennamen enthalten.'; }
    const teile = [link ? 'Chat' : '', x ? 'Excel' : '', p ? 'PPT' : '', FS.cvNummer(S) ? 'CutView' : ''].filter(Boolean);
    const voll = !!(link || x); $('bstBox').classList.toggle('voll', voll);
    $('bstCnt').textContent = voll ? 'verbunden: ' + teile.join(', ') : S.uebergeben ? 'optional' : 'nicht verbunden'; $('bstCnt').classList.toggle('da', voll);
    const w = []; [['Excel', x], ['PPT', p]].forEach(([n, d]) => { if (d && d.treffer && d.treffer.length) w.push(`In der ${n} steht ${d.treffer.map(t => '„' + t + '“').join(', ')}, also Kundendaten. Vor dem Anhängen im Chat entfernen oder durch Platzhalter ersetzen.`); });
    [['Excel', x], ['PPT', p]].forEach(([n, d]) => { if (d && FS.trefferIn(d.name, kundenBegriffe()).length) w.push(`Der Dateiname der ${n} enthält Kundendaten. Vor dem Anhängen umbenennen.`); });
    $('bWarn').hidden = !w.length; $('bWarn').textContent = w.join(' ');
  }
  const kundenBegriffe = () => $('begriffe').value.split(/[,;]/).concat([$('kdKunde').value, $('kdTeil').value, $('kdZng').value, $('kdProj').value]).map(x => x.trim()).filter(Boolean);
  async function bestandLaden(f) {
    const art = istXlsx(f) ? 'excel' : 'ppt';
    try {
      FS.toast((art === 'excel' ? 'Lese Excel' : 'Lese PPT') + ' …', 30000);
      const buf = await f.arrayBuffer(), r = art === 'excel' ? await FS.excelLesen(buf, kundenBegriffe()) : await FS.pptLesen(buf, kundenBegriffe());
      if (art === 'excel' && !r.skortool) {                   // nur Excel aus der SKORTOOL-Vorlage, andere zuerst im Excel-Tool übersetzen
        $('toast').hidden = true; $('bFremdN').textContent = '„' + f.name + '“ stammt nicht aus der SKORTOOL-Excel-Vorlage und wurde nicht übernommen.'; $('bFremd').hidden = false;
        FS.toast('Keine SKORTOOL-Excel: bitte zuerst im Excel-Tool übersetzen.', 8000); return;
      }
      if (art === 'excel') $('bFremd').hidden = true;
      r.name = f.name; S.best[art] = r; $('toast').hidden = true;
      listen();
      FS.toast(art === 'excel' ? (r.referenz ? `Excel gelesen: ${r.pos} Pos.${r.gps ? ', GPS-Werte vorhanden' : ''}.` : 'Excel gelesen, aber Tabelle1 hat nicht den Referenz-Aufbau (Pos. in B, SAP in C). Claude bekommt sie trotzdem als Grundlage.') : `PPT gelesen: ${r.folien} Folien.`, 6000);
    } catch (e) { console.error(e); FS.toast(f.name + ' ließ sich nicht lesen: ' + (e.message || e), 8000); }
  }
  /* ---- Punkt D ---- */
  let dNeuBeruehrt = false; const dZBeruehrt = {};
  function dVorhanden() {                                     // was gibt es zu diesem Bauteil schon? Text = woher wir es wissen, leer = noch nicht erstellt
    const b = S.best, chat = S.uebergeben || FS.chatVerbunden(S);
    return { excel: b.excel ? 'hochgeladen' : FS.ordnerPfad(S) ? 'im Projektordner' : chat ? 'im Chat angelegt' : '', ppt: b.ppt ? 'hochgeladen' : FS.ordnerPfad(S) && !S.pptBenutzt ? 'im Projektordner, falls vorhanden' : S.pptBenutzt ? 'Auftrag A kopiert' : '', cv: FS.cvNummer(S) ? 'Datei-Nr. ' + FS.cvNummer(S) : S.cvBenutzt ? 'Auftrag C kopiert' : '' };
  }
  function dZeigen(frei) {
    const hat = !!(S.pdf || S.stepAnon);
    if (!dNeuBeruehrt) $('dNeu').checked = hat && !S.uebergeben;
    $('dNeu').disabled = !hat; if (!hat) $('dNeu').checked = false;
    $('dNeuT').textContent = hat ? [zSeiten().length ? 'Zeichnung' : '', aSeiten().length ? 'Ablauf' : '', S.stepAnon ? 'STEP' : ''].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' und $1') + ', mit Freigabe wie in Schritt 3' : 'Zuerst in Schritt 1 hochladen und in Schritt 2 schwärzen'; $('dNeu').closest('.izeile').classList.toggle('fehlt', !hat);
    const da = dVorhanden();                                  // Häkchen folgen dem, was es schon gibt, solange man sie nicht selbst setzt
    Object.keys(da).forEach(k => { const el = $('dZ' + k); if (!dZBeruehrt[k]) el.checked = !!da[k]; $('dZ' + k + 'S').textContent = da[k] || 'noch nicht erstellt'; $('dZ' + k).closest('.izeile').classList.toggle('fehlt', !da[k]); });
    S.dD = { text: $('dText').value, ziele: { excel: $('dZexcel').checked, ppt: $('dZppt').checked, cv: $('dZcv').checked }, neu: $('dNeu').checked };
    const g = FS.vorhandenListe(S, S.dD.neu);
    $('dGrund').textContent = 'Grundlage: ' + (g.length ? g.join(', ') : 'was im Chat vorliegt') + '. ' + (S.dD.neu ? 'Beim Klick siehst du zuerst alle geschwärzten Seiten zur Kontrolle. Danach ist der Auftrag kopiert und du fügst ihn im Chat ein.' : 'Beim Klick ist der Auftrag kopiert. Du fügst ihn im Chat zu diesem Bauteil ein.');
    $('dBtn').disabled = !frei; $('dBox').classList.toggle('aus', !frei);
    $('dBtn').textContent = S.dD.neu ? 'Dateien prüfen und Auftrag kopieren' : 'Auftrag für Claude kopieren';
    $('dTxt').textContent = FS.umarbeitenAuftrag(S, S.dD);
  }
  function kdLesen() {
    S.kd = { kunde: $('kdKunde').value.trim(), teil: $('kdTeil').value.trim(), zng: $('kdZng').value.trim(), proj: $('kdProj').value.trim() || FS.projNr(S), mit: $('kdMit').checked };
    $('kdOhne').hidden = S.kd.mit;
    $('kdListe').textContent = FS.KD_FELDER.map(f => f[1] + '  →  ' + (S.kd[f[0]] || '(leer)')).join('\n');
  }
  async function alles() { listen(); await zeichne(); }

  /* ================= Geschwärzte Dateien ================= */
  const p0 = () => S.pdf.pages[S.page];
  const stepName = () => lokal ? 'Bauteil_anonym.step' : 'Bauteil_anonym.step.txt';
  const stepBlob = () => new Blob([S.stepAnon.text], { type: 'text/plain' });
  async function pdfBlob(seitenListe) {                       // nur Bilder: unter den Balken bleibt nichts übrig
    const pages = [];
    for (const p of seitenListe || zSeiten()) { const c = await FS.seitePlatt(p, S.boxes, Math.max(p.w, p.h) / 72 * 220), bl = await FS.canvasBlob(c, 'image/jpeg', 0.9); pages.push({ jpeg: new Uint8Array(await bl.arrayBuffer()), pxW: c.width, pxH: c.height, ptW: p.w, ptH: p.h }); }
    return FS.pdfAusBildern(pages);
  }
  async function dateienSpeichern(ohneStep) {                         // aktueller Stand: Zeichnung als PDF, Modell als STEP ohne Kundendaten
    const n = [];
    if (zSeiten().length) { FS.toast('Erzeuge geschwärztes PDF …', 60000); if (await FS.speichern('Zeichnung_geschwaerzt.pdf', await pdfBlob(zSeiten()))) n.push('Zeichnung_geschwaerzt.pdf'); $('toast').hidden = true; }
    if (aSeiten().length) { FS.toast('Erzeuge geschwärzten Ablauf …', 60000); if (await FS.speichern('Ablauf_geschwaerzt.pdf', await pdfBlob(aSeiten()))) n.push('Ablauf_geschwaerzt.pdf'); $('toast').hidden = true; }
    if (rSeiten().length) { FS.toast('Erzeuge geschwärzte Referenz …', 60000); if (await FS.speichern('Referenz_geschwaerzt.pdf', await pdfBlob(rSeiten()))) n.push('Referenz_geschwaerzt.pdf'); $('toast').hidden = true; }
    if (!ohneStep && S.stepAnon && await FS.speichern(stepName(), stepBlob())) n.push(stepName());
    return n;
  }
  async function dlLos() { $('dlDlg').hidden = true; const n = await dateienSpeichern(); FS.toast(n.length ? 'Gespeichert: ' + n.join(', ') + '.' : 'Es wurde nichts gespeichert.', 7000); }
  function aktuelleDateien() {
    if (!S.pdf && !S.stepAnon) { FS.toast('Es ist noch nichts geladen.'); return; }
    if ((S.pdf && S.stepAnon) || (S.pdf && !zSeiten().length)) { dlLos(); return; }
    $('dlDlgT').textContent = S.pdf ? 'Es wird nur die Zeichnung heruntergeladen' : 'Es wird nur das STEP-Modell heruntergeladen';
    $('dlDlgP').textContent = S.pdf ? 'Es ist kein 3D-Modell geladen. Heruntergeladen wird deshalb nur die geschwärzte Zeichnung als PDF. Claude fehlen dann Anzahl und Tiefen aus dem STEP.' : 'Es ist keine Zeichnung geladen. Heruntergeladen wird deshalb nur das STEP-Modell ohne Kundendaten. Claude fehlen dann Passungen, Gewinde und Toleranzen aus der Zeichnung.';
    $('dlDlg').hidden = false; $('dlOk').focus();
  }

  /* ================= Angaben für Claude ================= */
  const WS = [{ k: 'werkstoff', l: 'Werkstoff', ph: 'z. B. 42CrMo4 oder 1.7225' }, { k: 'zustand', l: 'Zustand / Härte', ph: 'z. B. vergütet, 311 HB' }];
  const feld = (f, pre) => { const v = FS.vorgabeWert(S, f.k), id = pre + f.k;
    const ein = f.o ? `<select id="${id}" data-k="${f.k}"><option value="">offen, Claude entscheidet</option>${f.o.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`
      : f.lang ? `<textarea id="${id}" data-k="${f.k}" placeholder="${esc(f.ph || '')}">${esc(v)}</textarea>` : `<input type="text" id="${id}" data-k="${f.k}" value="${esc(v)}" placeholder="${esc(f.ph || '')}" autocomplete="off">`;
    return `<label class="f${f.breit ? ' breit' : ''}">${esc(f.l)}${ein}</label>`; };
  const vSetzen = (k, v) => { v = v.trim(); if (k === 'werkstoff') { setMat(v, S.zustand); store.set('mat', v); } else if (k === 'zustand') { S.zustand = v; $('matZ').value = v; } else S.vorgaben[k] = v; };
  function vgZeigen() {                                       // Werte in die Felder schreiben, ohne das Feld mit dem Cursor anzufassen
    FS.VORGABEN.forEach(f => { const el = $('vg_' + f.k), v = FS.vorgabeWert(S, f.k); if (el !== document.activeElement && el.value.trim() !== v) el.value = v; el.classList.toggle('da', !!v); });
    const n = FS.vorgabenFehlt(S).length;
    document.querySelectorAll('#vgFelder .vgr').forEach(sec => {                    // je Gruppe: wie viele Felder sind ausgefüllt
      const fs = [...sec.querySelectorAll('input,select,textarea')].filter(el => el.id !== 'iso'), da = fs.filter(el => el.value.trim()).length, c = sec.querySelector('.cnt');
      c.textContent = da === fs.length ? '✓ ' + (sec.dataset.g === 'frei' ? 'ausgefüllt' : 'vollständig') : sec.dataset.g === 'frei' ? 'optional' : da + ' / ' + fs.length; c.classList.toggle('da', da === fs.length); sec.classList.toggle('voll', da === fs.length);
    });
    ['mat', 'matZ'].forEach(i => $(i).classList.toggle('da', !!$(i).value.trim())); $('iso').classList.toggle('da', !!$('iso').value);
    $('vgInfo').textContent = (n ? 'Bei der Übergabe frage ich einmal nach dem, was fehlt. Den Rest entscheidet Claude.' : 'Alle Vorgaben angegeben.') + ' Der Text geht unverändert an Claude, bitte keine Kundendaten hineinschreiben.';
  }
  function claudeStart() {
    if (!S.pdf && !S.stepAnon && !FS.arbDa(S)) { FS.toast('Bitte zuerst eine Zeichnung, ein STEP, einen bestehenden Ablauf oder einen Ordner wählen.'); schritt(1); return; }
    const fehlt = (S.werkstoff ? [] : WS).concat(FS.vorgabenFehlt(S)); if (!fehlt.length || S.einfach) { freigabeOeffnen(); return; }
    $('vorFelder').innerHTML = fehlt.map(f => feld(f, 'vd_')).join(''); $('vorDlg').hidden = false;
    const erst = $('vorFelder').querySelector('select,input'); if (erst) erst.focus();
  }
  document.querySelectorAll('#vgFelder .vgr').forEach(sec => { sec.querySelector('.vg').insertAdjacentHTML('beforeend', FS.VORGABEN.filter(f => f.g === sec.dataset.g).map(f => feld(f, 'vg_')).join('')); });
  $('vgFelder').addEventListener('input', e => { const k = e.target.dataset.k; if (k) { vSetzen(k, e.target.value); listen(); } });
  $('vorOk').onclick = () => { $('vorFelder').querySelectorAll('[data-k]').forEach(el => { if (el.value.trim()) vSetzen(el.dataset.k, el.value); }); $('vorDlg').hidden = true; listen(); freigabeOeffnen(); };
  $('vorSkip').onclick = () => { $('vorDlg').hidden = true; freigabeOeffnen(); };
  $('vorNo').onclick = () => { $('vorDlg').hidden = true; };

  /* ================= Freigabe und Übergabe in den eigenen Chat ================= */
  let relModus = '';
  async function freigabeOeffnen(modus) {
    relModus = modus === 'D' ? 'D' : '';
    const box = $('relImgs'); box.innerHTML = '';
    if (S.pdf) {
      FS.toast('Bereite die geschwärzten Seiten vor …', 60000);
      for (const p of S.pdf.pages) {
        const bl = await FS.canvasBlob(await FS.seitePlatt(p, S.boxes, 1500), 'image/jpeg', 0.82), n = aktivAuf(p.nr), fig = document.createElement('figure');
        const im = new Image(); im.src = URL.createObjectURL(bl); im.alt = 'Geschwärzte Zeichnung, Seite ' + p.nr;
        const cap = document.createElement('figcaption'); cap.textContent = `${seitenName(p)} von ${S.pdf.pages.length} · ${n ? stellen(n) + ' geschwärzt' : 'nichts geschwärzt'}`; if (!n) cap.className = 'leer';
        fig.append(cap, im); box.appendChild(fig);
      }
      $('toast').hidden = true;
    } else box.innerHTML = FS.nurOrdner(S) ? '<p class="note">Es wird keine Datei angehängt. Claude holt sich die Unterlagen selbst aus dem Arbeitsordner an deinem PC. Unten steht der Auftrag mit Pfad und Dateiliste.</p>' : '<p class="note">Keine Zeichnung geladen. Übergeben wird nur das STEP ohne Kundendaten.</p>';
    if (S.pdf && !zSeiten().length) box.insertAdjacentHTML('afterbegin', '<p class="note">Keine Zeichnung geladen. Claude erstellt die Excel nur aus dem Ablauf.</p>');
    $('relStep').textContent = FS.nurOrdner(S) ? 'Arbeitsordner: ' + (FS.arbPfad(S) || FS.arbName(S)) + '. Nicht geschwärzt, Claude liest dort direkt.' : S.stepAnon ? `STEP ohne Kundendaten: ${S.stepAnon.gefunden.length} Kopfeinträge und ${S.stepAnon.namenEntfernt} Namen entfernt, Geometrie unverändert.` : (zSeiten().length ? 'Kein STEP geladen. Übergeben wird nur die Zeichnung.' : 'Kein STEP geladen.');
    const ang = Object.assign({ 'Projekt-Nr.': FS.projNr(S) || 'noch keine', 'Kunden-Nr.': FS.kundenNr(S) || 'keine', Werkstoff: S.werkstoff ? S.werkstoff + (S.zustand ? ' (' + S.zustand + ')' : '') + (S.iso ? ', ISO ' + S.iso : '') : 'nicht angegeben' }, FS.vorgabenDaten(S));
    if (!relModus && S.einfach) { const e = { 'Vereinfacht übergeben': 'ja, ohne Vorgabenfelder' }; if (FS.projNr(S)) e['Projekt-Nr.'] = FS.projNr(S); if (S.werkstoff) e.Werkstoff = ang.Werkstoff; e['Anweisungen'] = String(S.einfachText || '').trim() || 'keine, Claude macht die übliche Analyse'; Object.keys(ang).forEach(k => delete ang[k]); Object.assign(ang, e); }
    $('relFuss').textContent = FS.nurOrdner(S) && !relModus ? 'Der Knopf speichert nur den Auftrag (Auftrag_Claude.txt), kopiert ihn und zeigt den Link zum neuen Claude-Chat. Aus dem Ordner wird nichts kopiert.' : 'Der Knopf speichert die geschwärzte Zeichnung (PDF), das STEP ohne Kundendaten und den Auftrag, kopiert den Auftrag und zeigt den Link zum neuen Claude-Chat.';
    $('relVor').textContent = Object.entries(ang).map(([k, v]) => k + ': ' + v).join('\n');
    $('relData').textContent = relModus ? FS.umarbeitenAuftrag(S, S.dD) : FS.auftrag(S);
    $('relPc').textContent = relModus ? 'Dateien speichern und Auftrag kopieren' : 'Dateien speichern und Chat vorbereiten';
    const w = [], ohne = S.pdf ? S.pdf.pages.filter(p => !aktivAuf(p.nr)).map(p => p.nr) : [];
    if (ohne.length) w.push(S.pdf.pages.length === 1 ? 'Es ist nichts geschwärzt.' : `Auf Seite ${ohne.join(', ')} ist nichts geschwärzt.`);
    if (!S.werkstoff && !(S.einfach && !relModus)) w.push('Es ist kein Werkstoff angegeben.');
    { const vt = (Object.values(ang).join(' ') + (relModus ? ' ' + S.dD.text : ' ' + (S.einfach ? S.einfachText : '')) + ' ' + [S.arb.pfad, S.herkunft.ordner, S.herkunft.datei, S.herkunft.aehnlich].join(' ')).toLowerCase(), tr = $('begriffe').value.split(/[,;]/).map(x => x.trim()).filter(x => x.length > 1 && vt.includes(x.toLowerCase())); if (tr.length) w.push('In deinen Angaben steht ein Begriff, der geschwärzt werden soll: ' + tr.join(', ') + '.'); }
    $('relWarn').hidden = !w.length; $('relWarn').textContent = w.join(' ');
    $('relOkT').textContent = S.pdf ? (S.pdf.pages.length > 1 ? `Ich habe alle ${S.pdf.pages.length} Seiten geprüft. Es sind keine Kundendaten mehr zu sehen.` : (zSeiten().length ? 'Ich habe die Zeichnung geprüft.' : 'Ich habe den Ablauf geprüft.') + ' Es sind keine Kundendaten mehr zu sehen.') : 'Ich habe die Angaben geprüft. Es stehen keine Kundendaten darin.';
    $('relOk').checked = false; $('relPc').disabled = true; $('relDlg').hidden = false; $('relDlg').querySelector('.dlg').scrollTop = 0;
  }
  let chatText = '';
  /* Nach der Übergabe bleibt nur, was Schritt 4 braucht (Projekt-Nr., Werkstoff, Vorgaben, Chat). Originale, Schwärzungen und Schwärz-Begriffe werden vergessen. */
  function gesperrtSchritt(n) { return S.gesperrt && (n === 3 || (n < 3 && !S.neuFrei)); }
  function nachUebergabe() {
    leeren(); S.uebergeben = true; S.gesperrt = true; S.neuFrei = false; warSchon = false; dNeuBeruehrt = false; $('dNeu').checked = false; S.dD.neu = false;
    $('begriffe').value = ''; store.set('begriffe', ''); S.uebergebenAm = new Date().toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short' });
    if (S.schritt < 4) S.schritt = 4; listen(); zeichne();
  }
  async function uebergeben() {                               // Dateien speichern, Auftrag kopieren, Fenster mit Link zum neuen Chat zeigen
    $('relDlg').hidden = true;
    if (relModus) { const n = await dateienSpeichern(); await kopiert(FS.umarbeitenAuftrag(S, S.dD), 'Auftrag zum Umarbeiten kopiert' + (n.length ? ', gespeichert: ' + n.join(', ') : '') + '.' + ziel()); if (S.gesperrt && S.dD.neu) nachUebergabe(); return; }
    const auftrag = FS.auftrag(S), namen = await dateienSpeichern();
    if (await FS.speichern('Auftrag_Claude.txt', new Blob([auftrag], { type: 'text/plain' }))) namen.push('Auftrag_Claude.txt');
    chatText = auftrag; const ok = await FS.kopieren(auftrag);
    $('chatFiles').textContent = namen.join(', ') || 'keine Datei gespeichert, bitte den Auftrag mit Strg+V einfügen';
    $('chatLink').href = FS.chatUrl(FS.chatStart(S, namen.length ? namen : ['der Auftrag als Text']));
    nachUebergabe(); $('chatDlg').hidden = false; $('chatLink').focus();
    if (!ok) FS.toast('Kopieren in die Zwischenablage hat nicht geklappt. Der Auftrag liegt als Auftrag_Claude.txt bei den Dateien.', 8000);
  }

  /* ================= Ereignisse ================= */
  function schritt(n) { if (gesperrtSchritt(n)) { FS.toast(n === 3 ? 'Schritt 3 ist nach der Übergabe gesperrt. Für eine neue Zeichnung in Schritt 4 bei D „Neue Zeichnung hochladen“.' : 'Die Originale sind nach der Übergabe gelöscht. Für eine neue Zeichnung in Schritt 4 auf „Neue Zeichnung hochladen“ klicken.', 7000); return; } S.schritt = n; if (n === 2 && S.pdf) S.ansicht = 'pdf'; listen(); zeichne(); if (n === 4 && !FS.weiterFrei(S)) FS.toast('Es wurde noch nichts an Claude übergeben. Schritt 3 abschließen oder in Schritt 4 einen bestehenden Chat verbinden.', 6000); }
  document.querySelectorAll('.steps button').forEach(b => b.addEventListener('click', () => schritt(+b.dataset.step)));
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { schritt(+b.dataset.go); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
  $('pick').onclick = () => $('file').click(); $('bsp').onclick = () => beispielLaden();
  $('arbPick').onclick = () => { if (S.gesperrt && !S.neuFrei) { FS.toast('Nach der Übergabe zuerst in Schritt 4 „Neue Zeichnung hochladen“ wählen.', 6000); return; } $('fileArb').click(); };
  $('fileArb').onchange = e => { const fl = [...e.target.files]; e.target.value = ''; if (!fl.length) return;
    const rel = f => String(f.webkitRelativePath || f.name), name = rel(fl[0]).split('/')[0];
    const liste = fl.map(f => ({ p: rel(f).split('/').slice(1).join('/') || f.name, s: f.size })).filter(d => !d.p.split('/').some(x => /^(\.|~\$)/.test(x) || /^(thumbs\.db|desktop\.ini)$/i.test(x))).sort((a, b) => a.p.localeCompare(b.p, 'de'));
    S.arb.name = name; S.arb.liste = liste; neuerStand(); listen(); FS.toast(`Ordner „${name}“ gewählt: ${liste.length} Dateien. Es wird nichts hochgeladen.`, 6000); if (!FS.arbPfad(S)) $('arbPfad').focus(); };
  $('arbX').onclick = () => { S.arb = { name: '', pfad: '', liste: [] }; $('arbPfad').value = ''; neuerStand(); listen(); };
  $('arbPfad').oninput = () => { S.arb.pfad = $('arbPfad').value; neuerStand(); listen(); };
  $('einfachBtn').onclick = () => { S.einfach = !S.einfach; store.set('einfach', S.einfach ? '1' : ''); listen(); if (S.einfach) $('einfachText').focus(); };
  $('einfachText').oninput = () => { S.einfachText = $('einfachText').value; listen(); };
  $('ablPick').onclick = () => $('fileAbl').click(); $('fileAbl').onchange = e => { const fl = [...e.target.files]; e.target.value = ''; ablaufDateien(fl); };
  $('upPdf').onclick = () => $('filePdf').click(); $('upStep').onclick = () => $('fileStep').click();
  ['file', 'filePdf', 'fileStep'].forEach(i => { $(i).onchange = e => { dateien(e.target.files); e.target.value = ''; }; });
  $('files').addEventListener('click', e => { const x = e.target.closest('.x'); if (!x) return; if (x.dataset.s) { S.step = null; S.stepAnon = null; S.stepName = ''; S.ansicht = 'pdf'; neuerStand(); } else zeichnungWeg(+x.dataset.z); infoLesen(); alles(); });
  const drop = $('drop');
  ['dragenter', 'dragover'].forEach(t => document.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); $('upPdf').classList.add('over'); $('upStep').classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => document.addEventListener(t, e => { e.preventDefault(); if (t === 'drop' || e.relatedTarget === null) [drop, $('upPdf'), $('upStep')].forEach(x => x.classList.remove('over')); }));
  document.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) { const fl = [...e.dataTransfer.files]; if (S.gesperrt && !S.neuFrei && !fl.every(f => istXlsx(f) || istPptx(f))) { FS.toast('Nach der Übergabe zuerst in Schritt 4 „Neue Zeichnung hochladen“ wählen.', 6000); return; } if (!fl.every(f => istXlsx(f) || istPptx(f))) schritt(1); dateien(fl); } });
  $('kdNr').oninput = () => { S.kundennr = $('kdNr').value.trim(); listen(); };
  $('projNr').oninput = () => { S.projnr = $('projNr').value.trim(); if (!$('kdProj').value) $('kdProj').placeholder = FS.projNr(S); listen(); };
  $('mat').onchange = () => { S.werkstoff = $('mat').value.trim(); S.iso = FS.isoGruppe(S.werkstoff) || $('iso').value; $('iso').value = S.iso; store.set('mat', S.werkstoff); matHint(); listen(); };
  $('matZ').onchange = () => { S.zustand = $('matZ').value.trim(); listen(); }; $('iso').onchange = () => { S.iso = $('iso').value; matHint(); listen(); };
  $('dOk').onclick = () => { setMat($('dMat').value.trim(), $('dMatZ').value.trim()); store.set('mat', S.werkstoff); $('matDlg').hidden = true; listen(); };
  $('dSkip').onclick = () => { $('matDlg').hidden = true; };
  const zuSeite = i => { if (!S.pdf || i < 0 || i >= S.pdf.pages.length) return; S.page = i; S.ansicht = 'pdf'; S.scrollZu = true; zeichne(); };
  $('vPdf').onclick = () => { const i = S.pdf ? S.pdf.pages.findIndex(p => p.art !== 'ablauf') : -1; if (i >= 0) zuSeite(i); else { S.ansicht = 'pdf'; zeichne(); } };
  $('vAbl').onclick = () => { const i = S.pdf ? S.pdf.pages.findIndex(p => p.art === 'ablauf') : -1; if (i >= 0) zuSeite(i); };
  $('vStep').onclick = () => { S.ansicht = 'step'; zeichne(); };
  $('upAbl').onclick = () => $('fileAbl').click();
  $('pgPrev').onclick = () => zuSeite(S.page - 1); $('pgNext').onclick = () => zuSeite(S.page + 1);
  $('pgList').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) zuSeite(+b.dataset.p); });
  const zoomStart = () => { if (S.fit && S.pdf) { S.zoom = seitenSkala(S.pdf.pages[S.page] || S.pdf.pages[0]); S.fit = false; } };
  $('zIn').onclick = () => { zoomStart(); S.zoom = Math.min(6, S.zoom * 1.25); S.scrollZu = true; zeichne(); }; $('zOut').onclick = () => { zoomStart(); S.zoom = Math.max(0.15, S.zoom / 1.25); S.scrollZu = true; zeichne(); }; $('zFit').onclick = () => { S.fit = true; zeichne(); };
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(zeichne, 150); });
  $('bFeld').onclick = () => { if (S.pdf) schriftfeld(); };
  $('bAuto').onclick = () => { if (!S.pdf) return; store.set('begriffe', $('begriffe').value); autoBoxen(S.pdf.pages); geaendert(); alles(); };
  $('begriffe').onchange = () => $('bAuto').click();
  $('bKeine').onclick = () => { S.boxes.forEach(b => { b.aktiv = false; }); geaendert(); alles(); };
  $('blist').addEventListener('click', e => {
    const li = e.target.closest('li[data-id]'); if (!li) return; const b = S.boxes.find(x => x.id === +li.dataset.id); if (!b) return;
    if (e.target.matches('input')) { b.aktiv = e.target.checked; geaendert(); } else if (e.target.matches('.x')) { S.boxes.splice(S.boxes.indexOf(b), 1); geaendert(); } else { S.selBox = b.id; if (S.pdf && S.page !== b.page - 1) S.page = b.page - 1; S.ansicht = 'pdf'; S.scrollZu = true; }
    alles();
  });
  $('xPdf').onclick = async () => { const n = await dateienSpeichern(true); FS.toast(n.length ? 'Gespeichert: ' + n.join(', ') + '. Die PDFs enthalten nur noch Bilder, keinen Text.' : 'Es wurde nichts gespeichert.', 7000); };
  $('xPng').onclick = async () => { const c = await FS.seitePlatt(p0(), S.boxes, Math.max(p0().w, p0().h) / 72 * 200); if (await FS.speichern(`Zeichnung_geschwaerzt_S${S.page + 1}.png`, await FS.canvasBlob(c, 'image/png'))) FS.toast('PNG gespeichert.'); };
  $('xStep').onclick = async () => { if (await FS.speichern(stepName(), stepBlob())) FS.toast(lokal ? 'STEP ohne Kundendaten gespeichert.' : 'Gespeichert als .step.txt. Claude liest die Datei so, wie sie ist.', 7000); };
  $('claudeBtn').onclick = claudeStart;
  $('relOk').onchange = () => { $('relPc').disabled = !$('relOk').checked; };
  $('relPc').onclick = uebergeben; $('relNo').onclick = () => { $('relDlg').hidden = true; };
  $('chatNo').onclick = () => { $('chatDlg').hidden = true; };
  $('chatLink').addEventListener('click', () => { setTimeout(() => { $('chatDlg').hidden = true; schritt(4); window.scrollTo({ top: 0 }); }, 400); });
  $('dlAkt').onclick = aktuelleDateien; $('chatDl').onclick = dlLos;
  $('dlOk').onclick = dlLos; $('dlNo').onclick = () => { $('dlDlg').hidden = true; };
  $('chatCopy').onclick = async () => { FS.toast(await FS.kopieren(chatText) ? 'Auftrag kopiert.' : 'Kopieren hat nicht geklappt. Bitte Auftrag_Claude.txt anhängen.'); };
  const kopiert = async (text, ok) => { FS.toast(await FS.kopieren(text) ? ok : 'Kopieren hat nicht geklappt. Den Text unter „Text ansehen, der kopiert wird“ markieren.', 7000); };
  const ziel = () => ' In den Chat zu diesem Bauteil einfügen' + (S.best.excel || S.best.ppt ? ' und ' + [S.best.excel ? 'Excel' : '', S.best.ppt ? 'PPT' : ''].filter(Boolean).join(' und ') + ' dort anhängen.' : '.');
  $('gpsBtn').onclick = async () => { const t = FS.gpsAuftrag(S); S.gpsBenutzt = true; listen(); await kopiert(t, 'GPS-Auftrag kopiert.' + ziel()); };
  ['kdKunde', 'kdTeil', 'kdZng', 'kdProj'].forEach(i => { $(i).oninput = () => { kdLesen(); $('pptTxt').textContent = FS.pptAuftrag(S); }; }); $('kdMit').onchange = () => { kdLesen(); $('pptTxt').textContent = FS.pptAuftrag(S); };
  $('kdCopy').onclick = async () => { FS.toast(await FS.kopieren($('kdListe').textContent) ? 'Liste kopiert.' : 'Kopieren hat nicht geklappt.'); };
  $('pptBtn').onclick = () => { kdLesen(); S.pptBenutzt = true; listen(); kopiert(FS.pptAuftrag(S), (S.kd.mit ? 'PPT-Auftrag mit Kundendaten kopiert.' : 'PPT-Auftrag ohne Kundendaten kopiert.') + ziel()); };
  const cvStart = () => { S.cvBenutzt = true; listen(); return kopiert(FS.cutviewAuftrag(S), 'CutView-Auftrag kopiert.' + ziel()); };
  $('cvBtn').onclick = () => { if (FS.gpsDa(S) || FS.cvNummer(S)) cvStart(); else { $('cvDlg').hidden = false; $('cvMit').focus(); } };
  $('cvNo').onclick = () => { $('cvDlg').hidden = true; };
  $('cvNur').onclick = () => { $('cvDlg').hidden = true; cvStart(); };
  $('cvMit').onclick = async () => { $('cvDlg').hidden = true; const g = FS.gpsAuftrag(S); S.gpsBenutzt = true; S.cvBenutzt = true; listen(); await kopiert(g + '\n\n---\nWenn die GPS-Werte in der Excel stehen, mache ohne Rückfrage direkt weiter:\n\n' + FS.cutviewAuftrag(S), 'Auftrag kopiert: erst GPS, danach CutView.' + ziel()); };
  $('w4Verb').onclick = () => { $('bstBox').scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => $('bChat').focus(), 350); };
  $('bChat').addEventListener('input', () => { S.best.chat = $('bChat').value; listen(); });
  $('bOrdner').addEventListener('input', () => { S.best.ordner = $('bOrdner').value; listen(); });
  $('bCv').addEventListener('input', () => { const vorher = !!FS.cvNummer(S); S.best.cv = $('bCv').value; listen(); });
  $('bVorlage').onclick = async e => { e.preventDefault(); const b = Uint8Array.from(atob(window.FS_VORLAGE_XLSX || ''), c => c.charCodeAt(0));
    if (!b.length) return FS.toast('Vorlage fehlt in dieser Fassung.'); const n = FS.projNr(S) ? FS.projName(S) + '.xlsx' : 'SKORTOOL-Excel-Vorlage.xlsx';
    if (await FS.speichern(n, new Blob([b], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))) FS.toast('Vorlage gespeichert als „' + n + '“. In Zeile 2 die Projekt-Nr. eintragen.'); };
  $('bXlsxW').onclick = () => $('fileXlsx').click(); $('bPptxW').onclick = () => $('filePptx').click();
  $('fileXlsx').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) bestandLaden(f); };
  $('filePptx').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) bestandLaden(f); };
  $('bXlsxX').onclick = () => { S.best.excel = null; $('bFremd').hidden = true; listen(); }; $('bPptxX').onclick = () => { S.best.ppt = null; listen(); };
  $('dText').addEventListener('input', () => dZeigen(FS.weiterFrei(S)));
  ['excel', 'ppt', 'cv'].forEach(k => $('dZ' + k).addEventListener('change', () => { dZBeruehrt[k] = true; dZeigen(FS.weiterFrei(S)); }));
  $('w4Neu').onclick = () => { S.neuFrei = true; dNeuBeruehrt = true; $('dNeu').checked = true; schritt(1); window.scrollTo({ top: 0 }); FS.toast('Neue Zeichnung oder STEP laden, in Schritt 2 schwärzen, dann in Schritt 4 bei D freigeben.', 7000); };
  $('dNeu').addEventListener('change', () => { dNeuBeruehrt = true; dZeigen(FS.weiterFrei(S)); });
  $('dBtn').onclick = () => { dZeigen(FS.weiterFrei(S)); if (!S.dD.text.trim()) { FS.toast('Bitte zuerst die Anweisungen an Claude eintragen.'); $('dText').focus(); return; } if (S.dD.neu) { freigabeOeffnen('D'); return; } kopiert(FS.umarbeitenAuftrag(S, S.dD), 'Auftrag zum Umarbeiten kopiert.' + ziel()); };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') ['matDlg', 'relDlg', 'cvDlg', 'vorDlg', 'chatDlg', 'dlDlg'].forEach(i => { $(i).hidden = true; });
    if ((e.key === 'Delete' || e.key === 'Backspace') && S.schritt === 2 && S.selBox && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { const i = S.boxes.findIndex(b => b.id === S.selBox); if (i >= 0) { S.boxes.splice(i, 1); S.selBox = null; geaendert(); alles(); } }
  });

  /* ================= Start ================= */
  document.querySelectorAll('[data-kurz]').forEach((el, i) => { el.dataset.kurzId = 'k' + i; const [k, r] = teilen(el.innerHTML.trim()); kurzBauen(el, k, r); });
  $('begriffe').value = store.get('begriffe'); S.einfach = store.get('einfach') === '1';
  ['upPdf', 'upStep', 'upAbl'].forEach(i => { $(i).addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $(i).click(); } }); });
  [['hChats', 'chats'], ['hOrdner', 'ordner'], ['hDatei', 'datei'], ['hAehnlich', 'aehnlich']].forEach(([id, k]) => { $(id).oninput = () => { S.herkunft[k] = $(id).value; if (k === 'ordner') store.set('refOrdner', $(id).value.trim()); listen(); }; });
  $('hOrdner').value = S.herkunft.ordner = store.get('refOrdner');
  $('hRefPick').onclick = () => $('fileRef').click(); $('fileRef').onchange = e => { const fl = [...e.target.files]; e.target.value = ''; ablaufDateien(fl, 'referenz'); };
  $('ver').textContent = lokal ? 'lokale Datei' : '';
  if (!lokal) FS.capBereit = window.claude.use('downloads').then(d => { FS.cap.downloads = d; }).catch(() => {});
  FS.ui = { S, alles, listen, schritt: n => schritt(n), zSeiten, aSeiten, rSeiten, aktivAuf, seitenName, stepBlob, pdfBlob, ablaufDateien, leeren: () => { leeren(); alles(); }, lokal };
  if (FS.swStart) FS.swStart();
  alles();
})();
