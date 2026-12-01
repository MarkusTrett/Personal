/* Oberfläche: Zustand, Ansicht, Schwärzen mit der Maus, Tabellen, Freigabe an Claude, Ausgaben */
'use strict';
(function () {
  const $ = id => document.getElementById(id), de = FS.de, esc = FS.esc;
  const S = FS.S = { pdf: null, pdfName: '', stepName: '', page: 0, zoom: 1, fit: true, boxes: [], bid: 1, step: null, stepAnon: null, zfeats: [], zinfo: {}, merged: [], plan: null, planClaude: null, pruefung: null,
    werkstoff: '', zustand: '', iso: '', maschine: '', bauteil: 'Bauteil', beispiel: false, vorgaben: {}, schritt: 1, ansicht: 'pdf', selBox: null, selFeat: null, gesendet: false, rot: { a: -0.6, b: 1.05 } };
  const lokal = !(window.claude && typeof window.claude.use === 'function');
  const store = { get: k => { try { return localStorage.getItem('fs.' + k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem('fs.' + k, v); } catch (e) { /* ohne Speicher geht es auch */ } } };

  let toastT; FS.toast = (t, ms = 3800) => { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, ms); };
  const b64 = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };

  /* ================= Laden ================= */
  async function ladePdf(buf, name, beispiel) { S.gpsBenutzt = false;
    S.pdf = await FS.pdfLaden(buf); S.pdfName = name; S.page = 0; S.fit = true; S.boxes = []; S.planClaude = null; S.pruefung = null; S.zusammenfassung = ''; S.gesendet = false;
    S.pdf.pages.forEach(p => FS.zeichnungLesen(p.phrasen));         // setzt „istMass“, damit Maße nicht als Kundendaten gelten
    autoBoxen();
  }
  function ladeStep(text, name) { S.gpsBenutzt = false;
    const an = FS.stepAnonymisieren(text);
    S.stepAnon = an; S.step = FS.stepLesen(an.text); S.stepName = name; S.planClaude = null; S.pruefung = null;
  }
  async function dateien(list) {
    const fs = [...list]; if (!fs.length) return;
    const pdf = fs.find(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf'), stp = fs.find(f => /\.(step|stp|p21)$/i.test(f.name));
    if (!pdf && !stp) {
      const n = fs[0].name.toLowerCase(), T = [[/\.(igs|iges)$/, 'IGES ist noch nicht eingebaut. Bitte im CAD als STEP exportieren.'], [/\.(stl|obj|3mf)$/, 'STL, OBJ und 3MF sind nur Dreiecksnetze ohne exakte Maße. Bitte ein STEP verwenden.'], [/\.(sldprt|sldasm|ipt|iam|catpart|catproduct|x_t|x_b|prt|asm|par|psm|jt|sat|3dm|f3d|dwg|dxf)$/, 'Native CAD-Dateien kann der Browser nicht lesen. Bitte im CAD als STEP exportieren.']].find(x => x[0].test(n));
      FS.toast(T ? T[1] : 'Bitte ein PDF oder eine STEP-/STP-Datei wählen.', 8000); $('fmt').open = true; return;
    }
    if (S.beispiel) { S.pdf = null; S.step = null; S.stepAnon = null; S.pdfName = S.stepName = ''; S.boxes = []; S.beispiel = false; setMat('', '', ''); }
    FS.toast('Lese Dateien …', 60000);
    await new Promise(r => setTimeout(r, 30));
    try {
      if (pdf) await ladePdf(await pdf.arrayBuffer(), pdf.name, false);
      if (stp) ladeStep(await stp.text(), stp.name);
    } catch (e) { console.error(e); FS.toast('Die Datei konnte nicht gelesen werden: ' + (e.message || e), 7000); }
    rechnen(); if (!S.pdf && S.step) S.ansicht = 'step';
    await alles(); $('toast').hidden = true;
    if (pdf) {
      const p = S.pdf.pages;
      if (p.every(x => x.gescannt)) FS.toast('Diese Zeichnung enthält keinen Text (gescannt oder 3D-PDF). Schwärzen von Hand geht, Maße kommen dann nur aus dem STEP.', 9000);
      werkstoffFragen();
    }
  }
  async function beispielLaden() {
    S.beispiel = true;
    await ladePdf(b64(window.FS_BEISPIEL_PDF).buffer, 'Beispiel_Flansch.pdf', true);
    ladeStep(new TextDecoder().decode(b64(window.FS_BEISPIEL_STEP)), 'Beispiel_Flansch.step');
    setMat('C45 (1.0503)', 'normalgeglüht', 'P'); S.ansicht = 'pdf';
    rechnen(); await alles();
  }
  function setMat(w, z, iso) { S.werkstoff = w; S.zustand = z; S.iso = iso != null && iso !== '' ? iso : FS.isoGruppe(w); $('mat').value = w; $('matZ').value = z; $('iso').value = S.iso; matHint(); }
  function matHint() { $('matHint').textContent = S.werkstoff ? (S.iso ? `ISO-Gruppe ${S.iso}. Stimmt das nicht, oben ändern.` : 'ISO-Gruppe nicht erkannt, bitte wählen.') : 'Noch kein Werkstoff angegeben.'; }
  function werkstoffFragen() {
    const vor = (S.zinfo && S.zinfo.werkstoff) || S.werkstoff || store.get('mat');
    $('dMat').value = vor || ''; $('dMatZ').value = S.zustand || '';
    $('matDlgHint').textContent = S.zinfo && S.zinfo.werkstoff ? `In der Zeichnung steht „${S.zinfo.werkstoff}“. Bitte bestätigen oder ändern und den Zustand ergänzen.` : 'In der Zeichnung habe ich keinen Werkstoff gefunden. Er bestimmt die Werkzeugsorte und später die GPS-Schnittdaten.';
    $('matDlg').hidden = false; $('dMat').focus();
  }

  /* ================= Schwärzen ================= */
  function addBox(page, x, y, w, h, grund, quelle, text, aktiv = true) { const b = { id: S.bid++, page, x, y, w, h, grund, quelle, text: text || '', aktiv }; S.boxes.push(b); return b; }
  function autoBoxen() {
    S.boxes = S.boxes.filter(b => b.quelle === 'manuell');
    const begr = $('begriffe').value.split(/[,;]/);
    S.pdf.pages.forEach(p => {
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
    rechnen(); alles();
  }
  const verdeckt = (ph, nr) => S.boxes.some(b => b.aktiv && b.page === nr && ph.x + ph.w / 2 > b.x && ph.x + ph.w / 2 < b.x + b.w && ph.y + ph.hgt / 2 > b.y && ph.y + ph.hgt / 2 < b.y + b.h);

  /* ================= Rechnen: Features, Abgleich, Plan ================= */
  function rechnen() {
    S.zfeats = []; S.zinfo = {};
    if (!S.pdf && !S.step) { S.merged = []; S.plan = null; return; }
    if (S.pdf) {
      const frei = []; S.pdf.pages.forEach(p => p.phrasen.forEach(ph => { if (!verdeckt(ph, p.nr)) frei.push(ph); }));
      const r = FS.zeichnungLesen(frei); S.zfeats = r.feats; S.zinfo = r.info;
    }
    S.merged = FS.abgleich(S.zfeats, S.step);
    const dz = S.step && S.step.bohrungen.find(b => b.durch);
    S.dicke = dz ? dz.tiefe : null;
    S.regelPlan = FS.planEntwurf(S.merged, { iso: S.iso, rohteil: S.step ? S.step.rohteil : '', dicke: dz ? dz.tiefe : null });
    if (S.planClaude) { const alt = S.planClaude.werkzeuge; S.plan = S.planClaude; void alt; } else { const altGps = S.plan && S.plan.quelle === S.regelPlan.quelle ? S.plan.werkzeuge : []; S.plan = S.regelPlan; S.plan.werkzeuge.forEach(w => { const a = altGps.find(x => x.pos === w.pos && x.name === w.name); if (a && a.gps) w.gps = a.gps; }); }
  }

  /* ================= Ansicht ================= */
  const cv = $('cv'), ov = $('ov');
  async function zeichne() {
    const hat = !!S.pdf, hatS = !!S.step, pdfAn = S.ansicht === 'pdf';
    const tPdf = pdfAn && !hat, tStep = (!pdfAn && !hatS) || (tPdf && !hatS);
    $('leer').hidden = !(tPdf || tStep); $('upPdf').hidden = !tPdf; $('upStep').hidden = !tStep;
    $('stage').hidden = !pdfAn || !hat; $('c3d').hidden = pdfAn || !hatS; $('vPdf').setAttribute('aria-pressed', pdfAn); $('vStep').setAttribute('aria-pressed', !pdfAn);
    $('pgNav').hidden = !pdfAn || !hat || S.pdf.pages.length < 2; ['zOut', 'zFit', 'zIn'].forEach(i => { $(i).hidden = !pdfAn || !hat; });
    if (!pdfAn) { if (hatS) zeichne3d(); hint(); return; }
    if (!hat) { hint(); return; }
    const p = S.pdf.pages[S.page];
    if (S.fit) { const breit = $('stage').clientWidth - 22; S.zoom = Math.max(0.2, breit / p.w); }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    await FS.seiteRendern(p, S.zoom * dpr, cv);
    cv.style.width = ov.style.width = Math.round(p.w * S.zoom) + 'px'; cv.style.height = ov.style.height = Math.round(p.h * S.zoom) + 'px';
    ov.width = cv.width; ov.height = cv.height;
    $('pgLbl').textContent = (S.page + 1) + '/' + S.pdf.pages.length;
    overlay(); hint();
  }
  function overlay(temp) {
    if (!S.pdf) return; const p = S.pdf.pages[S.page], k = ov.width / p.w, c = ov.getContext('2d');
    c.clearRect(0, 0, ov.width, ov.height);
    S.boxes.filter(b => b.page === p.nr).forEach(b => {
      if (b.aktiv) { c.fillStyle = '#0c0f12'; c.fillRect(b.x * k, b.y * k, b.w * k, b.h * k); }
      else { c.setLineDash([5, 4]); c.lineWidth = 1.5; c.strokeStyle = '#b3261e'; c.strokeRect(b.x * k, b.y * k, b.w * k, b.h * k); c.setLineDash([]); }
      if (S.selBox === b.id) { c.lineWidth = 3; c.strokeStyle = '#fcc300'; c.strokeRect(b.x * k - 2, b.y * k - 2, b.w * k + 4, b.h * k + 4); }
    });
    if (S.selFeat) { c.lineWidth = 3; c.strokeStyle = '#0069ab'; c.fillStyle = 'rgba(0,105,171,.18)';
      S.zfeats.filter(z => S.selFeat.includes(z.id) && z.seite === p.nr).forEach(z => { const r = [z.box.x * k - 5, z.box.y * k - 5, z.box.w * k + 10, z.box.h * k + 10]; c.fillRect(...r); c.strokeRect(...r); }); }
    if (temp) { c.fillStyle = 'rgba(12,15,18,.55)'; c.fillRect(temp.x * k, temp.y * k, temp.w * k, temp.h * k); }
  }
  function hint() {
    const h = $('vHint');
    if (!S.pdf && !S.step) h.textContent = 'Die Dateien werden nur in diesem Browserfenster gelesen. Zum Ausprobieren gibt es rechts ein Beispiel.';
    else if (S.ansicht === 'step') h.textContent = S.step ? `Drahtmodell aus der anonymisierten STEP-Datei. Ziehen dreht die Ansicht. Rohteil: ${S.step.rohteil} mm.` : 'Kein STEP-Modell geladen.';
    else if (!S.pdf) h.textContent = 'Noch keine Zeichnung geladen. Ohne Zeichnung fehlen Passungen, Gewinde und Toleranzen.';
    else if (S.schritt === 2) h.textContent = 'Mit der Maus ein Rechteck aufziehen, um zu schwärzen. Klick auf einen Balken schaltet ihn aus und wieder ein.';
    else if (S.schritt === 3) h.textContent = 'Klick auf eine Zeile rechts zeigt die Stelle in der Zeichnung.';
    else h.textContent = 'Schwarze Balken zeigen, was beim Speichern und Senden unkenntlich ist.';
    $('sheet').classList.toggle('draw', S.schritt === 2);
  }
  // Rechtecke ziehen
  let drag = null;
  const pos = e => { const r = ov.getBoundingClientRect(), p = S.pdf.pages[S.page]; return { x: (e.clientX - r.left) / r.width * p.w, y: (e.clientY - r.top) / r.height * p.h }; };
  ov.addEventListener('pointerdown', e => { if (S.schritt !== 2 || !S.pdf) return; drag = { a: pos(e), moved: false }; ov.setPointerCapture(e.pointerId); e.preventDefault(); });
  ov.addEventListener('pointermove', e => { if (!drag) return; const b = pos(e); drag.b = b; if (Math.abs(b.x - drag.a.x) + Math.abs(b.y - drag.a.y) > 4) drag.moved = true; if (drag.moved) overlay(rect(drag.a, b)); });
  ov.addEventListener('pointerup', e => {
    if (!drag) return; const d = drag; drag = null; const p = S.pdf.pages[S.page];
    if (d.moved && d.b) { const r = rect(d.a, d.b); if (r.w > 3 && r.h > 3) { const b = addBox(p.nr, r.x, r.y, r.w, r.h, 'von Hand', 'manuell', 'Rechteck von Hand'); S.selBox = b.id; } }
    else { const hit = S.boxes.slice().reverse().find(b => b.page === p.nr && d.a.x >= b.x && d.a.x <= b.x + b.w && d.a.y >= b.y && d.a.y <= b.y + b.h); if (hit) { hit.aktiv = !hit.aktiv; S.selBox = hit.id; } }
    rechnen(); listen(); overlay();
  });
  const rect = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

  // Drahtmodell
  const c3 = $('c3d');
  function zeichne3d() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = c3.clientWidth, H = c3.clientHeight; if (!W) return;
    c3.width = W * dpr; c3.height = H * dpr; const c = c3.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const cs = getComputedStyle(document.documentElement);
    if (!S.step) { c.fillStyle = cs.getPropertyValue('--muted'); c.font = '14px ' + cs.getPropertyValue('--font'); c.textAlign = 'center'; c.fillText('Kein STEP-Modell geladen', W / 2, H / 2); return; }
    const bb = S.step.bbox, ctr = bb.map(b => (b[0] + b[1]) / 2), rad = Math.hypot(...bb.map(b => (b[1] - b[0]) / 2)) || 1, sc = Math.min(W, H) * 0.45 / rad;
    const ca = Math.cos(S.rot.a), sa = Math.sin(S.rot.a), cb = Math.cos(S.rot.b), sb = Math.sin(S.rot.b);
    const pr = p => { const x = p[0] - ctr[0], y = p[1] - ctr[1], z = p[2] - ctr[2], x1 = x * ca - y * sa, y1 = x * sa + y * ca; return [W / 2 + x1 * sc, H / 2 - (y1 * cb * -1 * -1 * 0 + (z * sb + y1 * cb)) * sc * 1 + 0 * z]; };
    const pj = p => { const x = p[0] - ctr[0], y = p[1] - ctr[1], z = p[2] - ctr[2], x1 = x * ca - y * sa, y1 = x * sa + y * ca; return [W / 2 + x1 * sc, H / 2 - (z * sb - y1 * cb) * sc]; }; void pr;
    c.lineWidth = 1; c.strokeStyle = cs.getPropertyValue('--ink'); c.beginPath();
    S.step.draht.forEach(l => { l.forEach((p, i) => { const q = pj(p); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); });
    c.stroke();
  }
  let rdrag = null;
  c3.addEventListener('pointerdown', e => { rdrag = { x: e.clientX, y: e.clientY }; c3.setPointerCapture(e.pointerId); });
  c3.addEventListener('pointermove', e => { if (!rdrag) return; S.rot.a += (e.clientX - rdrag.x) * 0.01; S.rot.b = Math.max(0.05, Math.min(3.09, S.rot.b + (e.clientY - rdrag.y) * 0.01)); rdrag = { x: e.clientX, y: e.clientY }; zeichne3d(); });
  c3.addEventListener('pointerup', () => { rdrag = null; });

  /* ================= Listen und Tabellen ================= */
  function listen() {
    // Kopf
    document.body.dataset.step = S.schritt;
    { const n = S.plan ? S.plan.werkzeuge.filter(w => w.gps && w.gps.vc != null).length : 0, t = $('gpsTag'); t.textContent = n ? n + ' Werte da' : S.gpsBenutzt ? 'Auftrag kopiert' : 'offen'; t.classList.toggle('da', !!(n || S.gpsBenutzt)); }
    $('chipBsp').hidden = !S.beispiel;
    $('chipNet').textContent = S.gesendet ? 'Geschwärztes Bild wurde an Claude gesendet' : lokal ? 'Lokal: diese Datei kann keine Verbindung aufbauen' : 'Lokal im Browser, bis du „Claude“ drückst';
    $('chipNet').classList.toggle('sent', S.gesendet);
    [1, 2, 3, 4, 5].forEach(i => { $('tab' + i).setAttribute('aria-selected', S.schritt === i); $('pane' + i).hidden = S.schritt !== i; });
    // 1
    $('files').innerHTML = (S.pdf ? `<li><span class="t">PDF</span><span class="n">${esc(S.pdfName)}</span><span class="muted">${S.pdf.pages.length} Seite(n)</span></li>` : '') + (S.step ? `<li><span class="t">STEP</span><span class="n">${esc(S.stepName)}</span><span class="muted">${S.step.nFlaechen} Flächen</span></li>` : '');
    // 2
    const akt = S.boxes.filter(b => b.aktiv).length;
    $('tab2s').textContent = S.pdf ? `${akt} Stelle(n) geschwärzt` : 'Kundendaten';
    $('bSum').innerHTML = `<span><b>${akt}</b> geschwärzt</span><span><b>${S.boxes.length - akt}</b> ausgeschaltet</span><span><b>${S.boxes.filter(b => b.quelle === 'manuell').length}</b> von Hand</span>`;
    $('blist').innerHTML = S.boxes.length ? S.boxes.map(b => `<li class="${S.selBox === b.id ? 'sel' : ''}" data-id="${b.id}"><input type="checkbox" id="bx${b.id}" ${b.aktiv ? 'checked' : ''} aria-label="schwärzen"><span class="tx">${esc(b.text)}${S.pdf.pages.length > 1 ? ' <span class="gr">S. ' + b.page + '</span>' : ''}</span><span class="gr">${esc(b.grund)}</span><button class="x" aria-label="entfernen" title="entfernen">×</button></li>`).join('') : '<li class="muted">Keine Vorschläge. Rechtecke mit der Maus in der Zeichnung aufziehen.</li>';
    $('stepAnonBox').hidden = !S.stepAnon;
    if (S.stepAnon) { $('stepAnon').innerHTML = S.stepAnon.gefunden.map(g => `<dt>${esc(g[0])}</dt><dd>${esc(g[1])}</dd>`).join('') || '<dt>Kopfdaten</dt><dd>keine Einträge</dd>'; $('stepAnonN').textContent = `Dazu ${S.stepAnon.namenEntfernt} Namen im Datenteil geleert. Die Geometrie bleibt unverändert.`; }
    $('xStep').hidden = !S.stepAnon; $('xPdf').disabled = $('xPng').disabled = !S.pdf;
    // 3
    const nw = S.merged.filter(m => m.status === 'warn').length, nok = S.merged.filter(m => m.status === 'ok').length;
    $('tab3s').textContent = S.merged.length ? `${S.merged.length} gefunden` + (nw ? `, ${nw} prüfen` : '') : 'Bohrungen, Gewinde …';
    $('fSum').innerHTML = `<span><b>${S.merged.length}</b> Features</span>` + (S.step && S.pdf ? `<span><b>${nok}</b> stimmen überein</span><span><b>${nw}</b> prüfen</span>` : '');
    const inf = []; if (S.zinfo.allgemeintol) inf.push('Allgemeintoleranz ' + S.zinfo.allgemeintol); if (S.zinfo.oberflaecheAllg) inf.push('Oberfläche allgemein ' + S.zinfo.oberflaecheAllg); if (S.step) inf.push('Rohteil ' + S.step.rohteil + ' mm'); if (S.step && S.step.kreuz) inf.push(S.step.kreuz + ' Kreuzbohrung(en)');
    if (!S.step) inf.push('Ohne STEP stammen Anzahl und Tiefen nur aus den Maßtexten.'); if (!S.pdf) inf.push('Ohne Zeichnung fehlen Passungen, Gewinde und Toleranzen.');
    $('fInfo').textContent = inf.join(' · ');
    $('ftab').tBodies[0].innerHTML = S.merged.map((m, i) => `<tr class="clk ${S.selFeat && S.selRow === i ? 'sel' : ''}" data-i="${i}"><td><span class="st ${m.status}">${m.status === 'warn' ? 'prüfen' : m.status === 'ok' ? 'stimmt' : 'Info'}</span></td><td><b>${esc(m.typ)}</b> <span class="mono">${esc(m.bez)}</span>${m.oberflaeche ? ' <span class="mono muted">' + esc(m.oberflaeche) + '</span>' : ''}${m.hinweis.length ? '<span class="sub">' + esc(m.hinweis.join('; ')) + '</span>' : ''}</td><td class="num">${m.n || ''}</td><td><span class="src">${[m.inZ ? 'PDF' : '', m.inS ? 'STEP' : ''].filter(Boolean).join('+')}</span></td></tr>`).join('') || '<tr><td colspan="4" class="muted">Noch nichts erkannt.</td></tr>';
    // 4
    vgZeigen();
    $('claudeMode').textContent = lokal ? 'Diese lokale Datei baut keine Verbindung auf. Der Knopf legt Bild, STEP, Excel und Auftrag bereit. Den neuen Claude-Chat öffnest du danach selbst mit einem Klick.' : 'Vor dem Senden siehst du genau, was übertragen wird, und musst es freigeben.';
    $('tab4s').textContent = S.planClaude ? 'Ablauf liegt vor' : 'Gesamten Prozess analysieren';
    $('claudeOut').hidden = !S.planClaude;
    if (S.planClaude) {
      $('cSum').textContent = S.zusammenfassung || '';
      $('cAnn').innerHTML = (S.annahmen || []).length ? `<h3>Von Claude entschieden, weil nicht angegeben</h3><ul class="chk">${S.annahmen.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
      const p = S.pruefung || {}, li = a => a.map(x => `<li>${esc(x)}</li>`).join('');
      $('cPruef').innerHTML = ((p.nicht_passend || []).length ? `<h3>Was nicht passt</h3><ol class="chk">${p.nicht_passend.map(x => `<li><b>${esc(x.feature)}</b>${x.quelle ? ' <span class="src">' + esc(x.quelle) + '</span>' : ''}<br>${esc(x.befund || '')}${x.vorschlag ? '<br><span class="muted">Vorschlag: ' + esc(x.vorschlag) + '</span>' : ''}</li>`).join('')}</ol>` : '<p class="note">Claude hat keine Abweichung zwischen Zeichnung und STEP gemeldet.</p>')
        + ((p.stimmig || []).length ? `<h3 style="margin-top:10px">Geprüft und stimmig</h3><ul class="chk">${li(p.stimmig)}</ul>` : '') + ((p.offen || []).length ? `<h3 style="margin-top:10px">Offen</h3><ul class="chk">${li(p.offen)}</ul>` : '');
    }
    // 5
    if (!S.plan) { $('planSrc').textContent = 'Noch nichts geladen. Die Werkzeugliste entsteht, sobald eine Zeichnung oder ein STEP da ist.'; $('ptab').tBodies[0].innerHTML = ''; $('gpsTxt').textContent = $('pptTxt').textContent = ''; }
    $('dlAkt').disabled = !S.pdf && !S.stepAnon; $('dlAkt').textContent = S.pdf && S.stepAnon ? 'Zeichnung (PDF) und STEP herunterladen' : S.pdf ? 'Zeichnung (PDF) herunterladen' : S.stepAnon ? 'STEP herunterladen' : 'Zeichnung (PDF) und STEP herunterladen'; $('chatDl').textContent = S.pdf && S.stepAnon ? 'Zeichnung und STEP noch einmal herunterladen' : S.pdf ? 'Zeichnung noch einmal herunterladen' : 'STEP noch einmal herunterladen';
    ['xXlsx', 'gpsBtn', 'pptBtn', 'cvBtn', 'gpsLoad', 'xFeat', 'xCsv'].forEach(i => { $(i).disabled = !S.plan; });
    $('gegenBox').hidden = !S.plan;
    if (S.plan) {
      const L = FS.gegenLokal(S), C = S.gegenClaude ? S.gegenClaude.eintraege : [], alle = C.concat(L), z = FS.gegenZaehlen(alle), SN = { falsch: 'falsch', fehlt: 'fehlt', offen: 'offen', ok: 'ok' };
      $('gSum').innerHTML = `<span><b>${z.fehler}</b> Abweichungen</span><span><b>${z.offen}</b> offen</span><span><b>${z.ok}</b> in Ordnung</span>`;
      $('gInfo').textContent = S.gegenClaude ? (S.gegenClaude.ergebnis || 'Claude und die Regelprüfung haben jede Zeile gegen Zeichnung und STEP geprüft.') : (S.planClaude ? 'Die Gegenprüfung durch Claude fehlt noch für diesen Stand. Bisher nur Regelprüfung.' : 'Regelprüfung ohne KI: Durchmesser, Anzahl und Tiefe jeder Zeile gegen Zeichnung und STEP, und umgekehrt.');
      const zeig = alle.filter(x => x.status !== 'ok');
      $('gList').innerHTML = zeig.length ? zeig.map(x => `<li><span class="st ${x.status === 'offen' ? 'info' : 'warn'}">${SN[x.status]}</span> ${x.zeile ? '<span class="mono">' + esc(x.zeile) + '</span> ' : ''}<b>${esc(x.feature)}</b> <span class="src">${esc(x.quelle)}</span><br>${esc(x.befund)}${x.vorschlag ? '<br><span class="muted">Vorschlag: ' + esc(x.vorschlag) + '</span>' : ''}</li>`).join('') : '<li>Keine Abweichung gefunden. Jede Zeile hat ein passendes Feature, jedes Feature eine Zeile.</li>';
      $('gRun').hidden = !FS.cap.sample; $('gRun').textContent = S.gegenClaude ? 'Gegenprüfung durch Claude wiederholen' : 'Gegenprüfung durch Claude starten';
    }
    if (S.plan) {
      $('planSrc').textContent = S.planClaude ? 'Ablauf von Claude. Bestellcodes sind Kandidaten.' : 'Rohentwurf nach festen Regeln, ohne KI. Mit „Claude starten“ wird daraus ein geprüfter Ablauf.';
      $('ptab').tBodies[0].innerHTML = S.plan.werkzeuge.map(w => {
        const gps = w.gps && w.gps.vc != null ? '<span class="mono">' + esc(FS.gpsText(w)) + '</span>' : '<span class="st info">GPS offen</span>';
        const bem = (w.hinweis ? '<span class="sub">' + esc(w.hinweis) + '</span>' : '') + gps + (w.gps && w.gps.meldung ? '<span class="sub">' + esc(w.gps.meldung) + '</span>' : '');
        return `<tr class="grpz"><td class="num">${w.pos}</td><td class="mono">5168847</td><td class="num">1</td><td></td><td><b>${esc(w.name)}</b></td><td>${bem}</td></tr>` +
          w.komponenten.map((k, i) => `<tr><td class="num">${w.pos + i + 1}</td><td class="mono">${k.sap ? esc(k.sap) : '<span class="muted">offen</span>'}</td><td class="num">${k.stk || 1}</td><td class="num">${w.pos}</td><td class="mono">${esc(k.bezeichnung)}</td><td>${k.bemerkung ? esc(k.bemerkung) : ''}</td></tr>`).join('');
      }).join('');
      kdLesen(); $('gpsTxt').textContent = FS.gpsAuftrag(S); $('pptTxt').textContent = FS.pptAuftrag(S); $('cvTxt').textContent = FS.cutviewAuftrag(S);
    }
  }
  function kdLesen() {
    S.kd = { kunde: $('kdKunde').value.trim(), teil: $('kdTeil').value.trim(), zng: $('kdZng').value.trim(), proj: $('kdProj').value.trim(), mit: $('kdMit').checked };
    $('kdOhne').hidden = S.kd.mit;
    $('kdListe').textContent = FS.KD_FELDER.map(f => f[1] + '  →  ' + (S.kd[f[0]] || '(leer)')).join('\n');
  }
  async function alles() { listen(); await zeichne(); }

  /* ================= Ausgaben ================= */
  async function plattSeiten(px) { const out = []; for (const p of S.pdf.pages) out.push({ p, c: await FS.seitePlatt(p, S.boxes, px) }); return out; }
  async function pdfSpeichern() {
    FS.toast('Erzeuge geschwärztes PDF …', 60000); const pages = [];
    for (const { p, c } of await plattSeiten(Math.max(p0().w, p0().h) / 72 * 220)) { const bl = await FS.canvasBlob(c, 'image/jpeg', 0.9); pages.push({ jpeg: new Uint8Array(await bl.arrayBuffer()), pxW: c.width, pxH: c.height, ptW: p.w, ptH: p.h }); }
    $('toast').hidden = true; if (await FS.speichern('Zeichnung_geschwaerzt.pdf', FS.pdfAusBildern(pages))) FS.toast('Gespeichert. Das PDF enthält nur noch Bilder, keinen Text.');
  }
  const p0 = () => S.pdf.pages[S.page];
  async function pngSpeichern() { const c = await FS.seitePlatt(p0(), S.boxes, Math.max(p0().w, p0().h) / 72 * 200); if (await FS.speichern(`Zeichnung_geschwaerzt_S${S.page + 1}.png`, await FS.canvasBlob(c, 'image/png'))) FS.toast('PNG gespeichert.'); }
  async function claudeBilder(maxBytes, maxCount) {
    const out = []; if (!S.pdf) return out;
    for (const p of S.pdf.pages.slice(0, Math.max(1, Math.min(maxCount || 3, 3)))) {
      let px = 2400, q = 0.85, bl;
      for (let i = 0; i < 6; i++) { const c = await FS.seitePlatt(p, S.boxes, px); bl = await FS.canvasBlob(c, 'image/jpeg', q); if (!maxBytes || bl.size <= maxBytes) break; px *= 0.82; q = Math.max(0.6, q - 0.06); }
      out.push(bl);
    }
    return out;
  }
  function featRows() { const h = v => ({ v, s: 'h' }); return [[h('Status'), h('Typ'), h('Feature'), h('Anz.'), h('Ø / Maß'), h('Tiefe'), h('Passung / Toleranz'), h('Oberfläche'), h('Achse'), h('Zeichnung'), h('STEP'), h('Hinweis')]].concat(S.merged.map(m => [m.status === 'warn' ? { v: 'prüfen', s: 'x' } : m.status === 'ok' ? 'stimmt' : 'Info', m.typ, { v: m.bez, s: 'w' }, m.n || '', m.d != null ? m.d : (m.mass != null ? m.mass : ''), m.durch ? 'durch' : (m.tiefe != null ? m.tiefe : ''), [m.passung, m.tol].filter(Boolean).join(' '), m.oberflaeche || '', m.achse || '', m.inZ ? 'ja' : '', m.inS ? 'ja' : '', { v: m.hinweis.join('; '), s: 'w' }])); }

  /* ================= Vorgaben für Claude ================= */
  const feld = (f, pre) => { const v = FS.vorgabeWert(S, f.k), id = pre + f.k;
    const ein = f.o ? `<select id="${id}" data-k="${f.k}"><option value="">offen, Claude entscheidet</option>${f.o.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`
      : f.lang ? `<textarea id="${id}" data-k="${f.k}" placeholder="${esc(f.ph || '')}">${esc(v)}</textarea>` : `<input type="text" id="${id}" data-k="${f.k}" value="${esc(v)}" placeholder="${esc(f.ph || '')}" autocomplete="off">`;
    return `<label class="f${f.breit ? ' breit' : ''}">${esc(f.l)}${ein}</label>`; };
  const vSetzen = (k, v) => { v = v.trim(); if (k === 'maschine') { S.maschine = v; $('masch').value = v; } else S.vorgaben[k] = v; };
  function vgZeigen() {                                       // Werte in die Felder von Schritt 4 schreiben, ohne das Feld mit dem Cursor anzufassen
    FS.VORGABEN.forEach(f => { const el = $('vg_' + f.k), v = FS.vorgabeWert(S, f.k); if (el !== document.activeElement && el.value.trim() !== v) el.value = v; el.classList.toggle('da', !!v); });
    const fr = FS.VORGABEN.filter(f => f.frag), n = FS.vorgabenFehlt(S).length;
    $('vgInfo').textContent = (n ? `${fr.length - n} von ${fr.length} Vorgaben angegeben. Beim Start frage ich einmal nach, den Rest entscheidet Claude.` : 'Alle Vorgaben angegeben.') + ' Der Text geht unverändert an Claude, bitte keine Kundendaten hineinschreiben.';
  }
  function claudeStart() {
    if (!S.merged.length) { FS.toast('Es gibt noch keine Features. Bitte zuerst Zeichnung oder STEP laden.'); return; }
    const fehlt = FS.vorgabenFehlt(S); if (!fehlt.length) { freigabeOeffnen(); return; }
    $('vorFelder').innerHTML = fehlt.map(f => feld(f, 'vd_')).join(''); $('vorDlg').hidden = false;
    const erst = $('vorFelder').querySelector('select,input'); if (erst) erst.focus();
  }
  $('vgFelder').innerHTML = FS.VORGABEN.map(f => feld(f, 'vg_')).join('');
  $('vgFelder').addEventListener('input', e => { const k = e.target.dataset.k; if (k) { vSetzen(k, e.target.value); vgZeigen(); } });
  $('vorOk').onclick = () => { $('vorFelder').querySelectorAll('[data-k]').forEach(el => { if (el.value.trim()) vSetzen(el.dataset.k, el.value); }); $('vorDlg').hidden = true; vgZeigen(); freigabeOeffnen(); };
  $('vorSkip').onclick = () => { $('vorDlg').hidden = true; freigabeOeffnen(); };
  $('vorNo').onclick = () => { $('vorDlg').hidden = true; };

  /* ================= Claude ================= */
  let relBilder = [], abbr = null;
  async function freigabeOeffnen() {
    if (!S.merged.length) { FS.toast('Es gibt noch keine Features. Bitte zuerst Zeichnung oder STEP laden.'); return; }
    if (FS.capBereit) { FS.toast('Verbinde mit Claude …', 12000); await FS.capBereit; }
    let lim = null; if (FS.cap.sample) { try { lim = await FS.cap.sample.limits(); } catch (e) { lim = null; } }
    const il = lim && lim.images;
    FS.toast('Bereite geschwärztes Bild vor …', 60000);
    relBilder = await claudeBilder(il ? il.maxBytes : null, il ? il.maxCount : 3); $('toast').hidden = true;
    $('relImgs').innerHTML = ''; relBilder.forEach(b => { const im = new Image(); im.src = URL.createObjectURL(b); im.alt = 'Geschwärzte Zeichnung'; $('relImgs').appendChild(im); });
    if (!relBilder.length) $('relImgs').innerHTML = '<p class="note">Keine Zeichnung geladen. Es gehen nur die anonymen Daten aus dem STEP.</p>';
    const d = FS.anonymDaten(S); $('relData').textContent = JSON.stringify(d, null, 1); $('relN').textContent = d.features.length + ' Features';
    const w = []; if (S.pdf && !S.boxes.some(b => b.aktiv)) w.push('Es ist nichts geschwärzt.'); if (S.pdf && S.pdf.pages.length > relBilder.length) w.push(`Es gehen nur die ersten ${relBilder.length} Seiten mit.`); if (!S.werkstoff) w.push('Es ist kein Werkstoff angegeben.');
    { const vt = Object.values(FS.vorgabenDaten(S)).join(' ').toLowerCase(), tr = $('begriffe').value.split(/[,;]/).map(x => x.trim()).filter(x => x.length > 1 && vt.includes(x.toLowerCase())); if (tr.length) w.push('In deinen Anmerkungen steht ein Begriff, der geschwärzt werden soll: ' + tr.join(', ') + '.'); }
    $('relVor').textContent = Object.entries(FS.vorgabenDaten(S)).map(([k, v]) => k + ': ' + v).join('\n');
    $('relWarn').hidden = !w.length; $('relWarn').textContent = w.join(' ');
    $('relOk').checked = false; $('relGo').disabled = $('relPc').disabled = true;
    $('relGo').textContent = FS.cap.sample ? 'Schnellanalyse hier' : 'Schnellanalyse im Chat';
    $('relHint').textContent = 'Gesamtablauf: speichert geschwärzte Zeichnung (PDF), anonyme STEP, Excel-Entwurf und Auftrag und öffnet danach einen neuen Claude-Chat, in dem alles zu diesem Bauteil gesammelt wird. Schnellanalyse: ' + (FS.cap.sample ? 'Claude antwortet direkt hier, aber ohne Website und ohne Skills.' : 'nur Zeichnung und kurzer Auftrag in einem neuen Chat, ohne Excel und STEP.');
    $('relDlg').hidden = false;
  }
  let chatText = '';
  const stepName = () => lokal ? 'Bauteil_anonym.step' : 'Bauteil_anonym.step.txt';
  async function pdfBlob() { const pages = [];               // geschwärzte Zeichnung, alle Seiten, nur Bilder
    for (const { p, c } of await plattSeiten(Math.max(p0().w, p0().h) / 72 * 220)) { const bl = await FS.canvasBlob(c, 'image/jpeg', 0.9); pages.push({ jpeg: new Uint8Array(await bl.arrayBuffer()), pxW: c.width, pxH: c.height, ptW: p.w, ptH: p.h }); }
    return FS.pdfAusBildern(pages); }
  async function dateienSpeichern() {                         // aktueller Stand: Zeichnung immer als PDF, Modell als anonymes STEP
    const n = [];
    if (S.pdf) { FS.toast('Erzeuge geschwärztes PDF …', 60000); if (await FS.speichern('Zeichnung_geschwaerzt.pdf', await pdfBlob())) n.push('Zeichnung_geschwaerzt.pdf'); $('toast').hidden = true; }
    if (S.stepAnon && await FS.speichern(stepName(), new Blob([S.stepAnon.text], { type: 'text/plain' }))) n.push(stepName());
    return n;
  }
  async function dlLos() { $('dlDlg').hidden = true; const n = await dateienSpeichern(); FS.toast(n.length ? 'Gespeichert: ' + n.join(', ') + '.' : 'Es wurde nichts gespeichert.', 7000); }
  function aktuelleDateien() {
    if (!S.pdf && !S.stepAnon) { FS.toast('Es ist noch nichts geladen.'); return; }
    if (S.pdf && S.stepAnon) { dlLos(); return; }             // beides da: ohne Rückfrage beides laden
    $('dlDlgT').textContent = S.pdf ? 'Es wird nur die Zeichnung heruntergeladen' : 'Es wird nur das STEP-Modell heruntergeladen';
    $('dlDlgP').textContent = S.pdf ? 'Es ist kein 3D-Modell geladen. Heruntergeladen wird deshalb nur die geschwärzte Zeichnung als PDF. Für die Analyse fehlen dann Anzahl und Tiefen aus dem STEP.' : 'Es ist keine Zeichnung geladen. Heruntergeladen wird deshalb nur das anonymisierte STEP-Modell. Für die Analyse fehlen dann Passungen, Gewinde und Toleranzen aus der Zeichnung.';
    $('dlDlg').hidden = false; $('dlOk').focus();
  }
  async function chatBereit(auftrag, mitStep, mitExcel) {       // Dateien speichern, Auftrag kopieren, Fenster mit Link zum neuen Chat zeigen
    const namen = [];
    if (S.pdf && await FS.speichern('Zeichnung_geschwaerzt.pdf', await pdfBlob())) namen.push('Zeichnung_geschwaerzt.pdf');   // Zeichnung immer als PDF
    if (mitStep && S.stepAnon && await FS.speichern(stepName(), new Blob([S.stepAnon.text], { type: 'text/plain' }))) namen.push(stepName());
    if (mitExcel && S.plan) { const n = 'Projekt_Werkzeugliste_Entwurf.xlsx'; if (await FS.speichern(n, FS.projektExcel(S))) namen.push(n); }
    if (await FS.speichern('Auftrag_Claude.txt', new Blob([auftrag], { type: 'text/plain' }))) namen.push('Auftrag_Claude.txt');
    chatText = auftrag; const ok = await FS.kopieren(auftrag);
    $('chatFiles').textContent = namen.join(', ') || 'keine Datei gespeichert, bitte den Auftrag mit Strg+V einfügen';
    $('chatLink').href = FS.chatUrl(FS.chatStart(S, namen.length ? namen : ['der Auftrag als Text']));
    S.gesendet = true; $('manuell').open = true; listen(); $('chatDlg').hidden = false; $('chatLink').focus();
    if (!ok) FS.toast('Kopieren in die Zwischenablage hat nicht geklappt. Der Auftrag liegt als Auftrag_Claude.txt bei den Dateien.', 8000);
  }
  async function gesamt() { $('relDlg').hidden = true; await chatBereit(FS.gesamtAuftrag(S, relBilder.length > 0, !!S.stepAnon), true, true); }
  async function senden() {
    $('relDlg').hidden = true;
    if (!FS.cap.sample) { await chatBereit(FS.claudeAuftrag(S, relBilder.length > 0), false, false); return; }   // lokale Datei: Übergabe an einen neuen Chat
    const run = $('claudeRun'); run.hidden = false; run.className = 'note';
    run.innerHTML = '<span class="spin"></span><span id="runT">Warte auf deine Freigabe und auf Claude. Das dauert meist ein bis zwei Minuten.</span> <button class="btn sm" id="runStop">Abbrechen</button>';
    abbr = new AbortController(); $('runStop').onclick = () => abbr.abort(); $('claudeBtn').disabled = true;
    try {
      const opt = { model: 'claude-opus-5-5', effort: 'high', modelTier: 'complex', signal: abbr.signal, cache: false, onText: ({ text }) => { const t = $('runT'); if (t) t.textContent = `Claude schreibt den Ablauf … (${text.length} Zeichen)`; } };
      if (relBilder.length) opt.images = relBilder;
      const j = await FS.cap.sample.json(FS.claudeAuftrag(S, relBilder.length > 0), opt);
      S.gesendet = true; uebernehmen(j);
      await gegenClaude(run); run.hidden = run.className === 'note';
    } catch (e) {
      const code = e && e.code, T = { not_granted: 'Du hast die Freigabe für Claude abgelehnt. Es wurde nichts gesendet.', cancelled: 'Abgebrochen.', rate_limited: 'Gerade zu viele Anfragen. Bitte in einer Minute noch einmal versuchen.', images_unavailable: 'In dieser Ansicht können keine Bilder gesendet werden. Nutze den Weg über den Chat weiter unten.', image_rejected: 'Das Bild wurde nicht angenommen. Nutze den Weg über den Chat weiter unten.', prompt_too_large: 'Die Feature-Liste ist zu groß für eine Anfrage.', invalid_json: 'Claude hat geantwortet, aber nicht im erwarteten Format. Die Antwort steht unten im Textfeld, du kannst sie prüfen und übernehmen.' };
      if (code !== 'not_granted' && code !== 'cancelled') S.gesendet = true;
      if (code === 'invalid_json' && e.text) { $('mAntwort').value = e.text; $('manuell').open = true; }
      run.className = 'note warn'; run.textContent = T[code] || ('Das hat nicht geklappt: ' + ((e && e.message) || 'unbekannter Fehler'));
    }
    $('claudeBtn').disabled = false; listen();
  }
  async function gegenClaude(run) {                           // zweiter Auftrag: Liste rückwärts gegen Zeichnung und STEP
    if (!FS.cap.sample || !S.plan) return;
    if (!run) { run = $('claudeRun'); run.hidden = false; run.className = 'note'; run.innerHTML = '<span class="spin"></span><span id="runT"></span>'; if (!relBilder.length) relBilder = await claudeBilder(900000, 3); }
    const t = $('runT'); if (t) t.textContent = 'Ablauf steht. Claude prüft die Liste jetzt rückwärts gegen Zeichnung und STEP …';
    try {
      const opt = { model: 'claude-opus-5-5', effort: 'high', modelTier: 'complex', cache: false, signal: abbr ? abbr.signal : undefined, onText: ({ text }) => { const x = $('runT'); if (x) x.textContent = `Gegenprüfung läuft … (${text.length} Zeichen)`; } };
      if (relBilder.length) opt.images = relBilder;
      S.gegenClaude = FS.gegenAntwort(await FS.cap.sample.json(FS.gegenAuftrag(S, relBilder.length > 0), opt), S); S.gesendet = true;
      const z = FS.gegenZaehlen(S.gegenClaude.eintraege); FS.toast(z.fehler ? `Gegenprüfung: ${z.fehler} Abweichung(en). Details unter „Ausgabe“.` : 'Gegenprüfung ohne Abweichung.', 7000);
      run.className = 'note'; run.hidden = true;
    } catch (e) { run.className = 'note warn'; run.hidden = false; run.textContent = 'Der Ablauf wurde übernommen, aber die Gegenprüfung durch Claude ist nicht durchgelaufen' + (e && e.code === 'cancelled' ? ' (abgebrochen).' : '. Unter „Ausgabe“ kannst du sie wiederholen.'); }
    listen();
  }
  function uebernehmen(j) {
    const r = FS.claudeAntwort(j); S.gegenClaude = null; S.planClaude = r.plan; S.plan = r.plan; S.pruefung = r.pruefung; S.zusammenfassung = r.zusammenfassung; S.annahmen = r.annahmen;
    listen(); FS.toast(`Ablauf übernommen: ${r.plan.werkzeuge.length} Werkzeuggruppen, ${r.plan.arbeitsplan.length} Arbeitsschritte.`);
  }

  /* ================= Ereignisse ================= */
  function schritt(n) { S.schritt = n; if (n === 2 || n === 3) { if (S.pdf) S.ansicht = 'pdf'; } listen(); zeichne(); }
  document.querySelectorAll('.steps button').forEach(b => b.addEventListener('click', () => schritt(+b.dataset.step)));
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { schritt(+b.dataset.go); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
  $('pick').onclick = () => $('file').click(); $('file').onchange = e => { dateien(e.target.files); e.target.value = ''; };
  $('bsp').onclick = () => beispielLaden();
  $('upPdf').onclick = () => $('filePdf').click(); $('upStep').onclick = () => $('fileStep').click();
  ['filePdf', 'fileStep'].forEach(i => { $(i).onchange = e => { dateien(e.target.files); e.target.value = ''; }; });
  const drop = $('drop');
  ['dragenter', 'dragover'].forEach(t => document.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); $('upPdf').classList.add('over'); $('upStep').classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => document.addEventListener(t, e => { e.preventDefault(); if (t === 'drop' || e.relatedTarget === null) [drop, $('upPdf'), $('upStep')].forEach(x => x.classList.remove('over')); }));
  document.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) { schritt(1); dateien(e.dataTransfer.files); } });
  const matChange = () => { S.werkstoff = $('mat').value.trim(); S.zustand = $('matZ').value.trim(); S.iso = FS.isoGruppe(S.werkstoff) || $('iso').value; $('iso').value = S.iso; store.set('mat', S.werkstoff); matHint(); rechnen(); listen(); };
  $('mat').onchange = matChange; $('matZ').onchange = () => { S.zustand = $('matZ').value.trim(); listen(); }; $('iso').onchange = () => { S.iso = $('iso').value; matHint(); rechnen(); listen(); }; $('masch').onchange = () => { S.maschine = $('masch').value.trim(); vgZeigen(); };
  $('dOk').onclick = () => { setMat($('dMat').value.trim(), $('dMatZ').value.trim()); store.set('mat', S.werkstoff); $('matDlg').hidden = true; rechnen(); listen(); };
  $('dSkip').onclick = () => { $('matDlg').hidden = true; };
  $('vPdf').onclick = () => { S.ansicht = 'pdf'; zeichne(); }; $('vStep').onclick = () => { S.ansicht = 'step'; zeichne(); };
  $('pgPrev').onclick = () => { if (S.page > 0) { S.page--; zeichne(); } }; $('pgNext').onclick = () => { if (S.pdf && S.page < S.pdf.pages.length - 1) { S.page++; zeichne(); } };
  $('zIn').onclick = () => { S.fit = false; S.zoom = Math.min(6, S.zoom * 1.3); zeichne(); }; $('zOut').onclick = () => { S.fit = false; S.zoom = Math.max(0.15, S.zoom / 1.3); zeichne(); }; $('zFit').onclick = () => { S.fit = true; zeichne(); };
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(zeichne, 150); });
  $('bFeld').onclick = () => { if (S.pdf) schriftfeld(); };
  $('bAuto').onclick = () => { if (!S.pdf) return; store.set('begriffe', $('begriffe').value); autoBoxen(); rechnen(); alles(); };
  $('begriffe').onchange = () => $('bAuto').click();
  $('bKeine').onclick = () => { S.boxes.forEach(b => { b.aktiv = false; }); rechnen(); alles(); };
  $('blist').addEventListener('click', e => {
    const li = e.target.closest('li[data-id]'); if (!li) return; const b = S.boxes.find(x => x.id === +li.dataset.id); if (!b) return;
    if (e.target.matches('input')) b.aktiv = e.target.checked; else if (e.target.matches('.x')) S.boxes.splice(S.boxes.indexOf(b), 1); else { S.selBox = b.id; if (S.pdf && S.page !== b.page - 1) S.page = b.page - 1; }
    rechnen(); alles();
  });
  $('ftab').addEventListener('click', e => { const tr = e.target.closest('tr[data-i]'); if (!tr) return; const m = S.merged[+tr.dataset.i]; S.selRow = +tr.dataset.i; S.selFeat = m.zid && m.zid.length ? m.zid : null;
    if (S.selFeat && S.pdf) { const z = S.zfeats.find(x => x.id === S.selFeat[0]); if (z) { S.page = z.seite - 1; S.ansicht = 'pdf'; } } else if (m.inS && !m.inZ) { S.selFeat = ['-']; S.ansicht = S.pdf ? S.ansicht : 'step'; }
    alles(); });
  $('xPdf').onclick = pdfSpeichern; $('xPng').onclick = pngSpeichern;
  $('xStep').onclick = async () => { if (await FS.speichern('Bauteil_anonym.step.txt'.replace('.txt', lokal ? '' : '.txt'), new Blob([S.stepAnon.text], { type: 'text/plain' }))) FS.toast(lokal ? 'Anonyme STEP gespeichert.' : 'Gespeichert als .step.txt. Die Endung .txt nach dem Speichern entfernen.', 7000); };
  $('xFeat').onclick = async () => { if (await FS.speichern('Feature-Liste.xlsx', FS.xlsx([{ name: 'Features', cols: [9, 16, 46, 6, 9, 8, 16, 11, 14, 10, 7, 60], freeze: 1, rows: featRows() }]))) FS.toast('Feature-Liste gespeichert.'); };
  $('xCsv').onclick = async () => { if (await FS.speichern('Feature-Liste.csv', FS.csv(featRows()))) FS.toast('CSV gespeichert.'); };
  $('xXlsx').onclick = async () => { if (await FS.speichern('Projekt_Werkzeugliste_Entwurf.xlsx', FS.projektExcel(S))) FS.toast('Projekt-Excel gespeichert.'); };
  $('claudeBtn').onclick = claudeStart;
  $('relOk').onchange = () => { $('relGo').disabled = $('relPc').disabled = !$('relOk').checked; };
  $('relPc').onclick = gesamt;
  $('chatNo').onclick = () => { $('chatDlg').hidden = true; }; $('chatLink').addEventListener('click', () => { setTimeout(() => { $('chatDlg').hidden = true; }, 400); });
  $('dlAkt').onclick = aktuelleDateien; $('chatDl').onclick = aktuelleDateien;
  $('dlOk').onclick = dlLos; $('dlNo').onclick = () => { $('dlDlg').hidden = true; };
  $('chatCopy').onclick = async () => { FS.toast(await FS.kopieren(chatText) ? 'Auftrag kopiert.' : 'Kopieren hat nicht geklappt. Bitte Auftrag_Claude.txt anhängen.'); };
  $('relNo').onclick = () => { $('relDlg').hidden = true; }; $('relGo').onclick = senden;
  $('mBild').onclick = async () => { if (!S.pdf) { FS.toast('Keine Zeichnung geladen.'); return; } const b = await claudeBilder(null, 3); for (let i = 0; i < b.length; i++) await FS.speichern(`Zeichnung_geschwaerzt_S${i + 1}.jpg`, b[i]); };
  $('mAuftrag').onclick = async () => { FS.toast(await FS.kopieren(FS.claudeAuftrag(S, !!S.pdf)) ? 'Auftrag kopiert. Im Claude-Chat einfügen und das geschwärzte Bild anhängen.' : 'Kopieren hat nicht geklappt.'); };
  $('gRun').onclick = async () => { if (!S.gesendet) { FS.toast('Bitte zuerst unter „Claude“ die Freigabe erteilen.'); schritt(4); return; } abbr = new AbortController(); schritt(4); await gegenClaude(); schritt(5); };
  $('gAuftrag').onclick = async () => { FS.toast(await FS.kopieren(FS.gegenAuftrag(S, !!S.pdf)) ? 'Prüfauftrag kopiert. Im Claude-Chat mit dem geschwärzten Bild einfügen.' : 'Kopieren hat nicht geklappt.'); };
  $('gUeber').onclick = () => { try { S.gegenClaude = FS.gegenAntwort($('gAntwort').value, S); listen(); FS.toast('Gegenprüfung übernommen.'); } catch (e) { FS.toast(e.message, 6000); } };
  $('mUeber').onclick = () => { try { uebernehmen($('mAntwort').value); } catch (e) { FS.toast(e.message, 6000); } };
  const gpsDa = () => !!S.gpsBenutzt || !!(S.plan && S.plan.werkzeuge.some(w => w.gps && w.gps.vc != null));
  const kopiert = async (text, ok) => { FS.toast(await FS.kopieren(text) ? ok : 'Kopieren hat nicht geklappt. Den Text unter „Auftrag ansehen“ markieren.', 7000); };
  $('gpsBtn').onclick = async () => { S.gpsBenutzt = true; listen(); await kopiert(FS.gpsAuftrag(S), 'GPS-Auftrag kopiert. Am Windows-PC bei Claude einfügen und die Projekt-Excel anhängen.'); };
  ['kdKunde', 'kdTeil', 'kdZng', 'kdProj'].forEach(i => { $(i).oninput = () => { kdLesen(); $('pptTxt').textContent = FS.pptAuftrag(S); }; }); $('kdMit').onchange = () => { kdLesen(); $('pptTxt').textContent = FS.pptAuftrag(S); };
  $('kdCopy').onclick = async () => { FS.toast(await FS.kopieren($('kdListe').textContent) ? 'Liste kopiert.' : 'Kopieren hat nicht geklappt.'); };
  const cvStart = () => kopiert(FS.cutviewAuftrag(S), 'CutView-Auftrag kopiert. Am Windows-PC bei Claude einfügen und die Projekt-Excel anhängen.');
  $('cvBtn').onclick = () => { if (gpsDa()) cvStart(); else { $('cvDlg').hidden = false; $('cvMit').focus(); } };
  $('cvNo').onclick = () => { $('cvDlg').hidden = true; };
  $('cvNur').onclick = () => { $('cvDlg').hidden = true; cvStart(); };
  $('cvMit').onclick = async () => { $('cvDlg').hidden = true; S.gpsBenutzt = true; listen(); await kopiert(FS.gpsAuftrag(S) + '\n\n---\nWenn die GPS-Werte in der Excel stehen, mache ohne Rückfrage direkt weiter:\n\n' + FS.cutviewAuftrag(S), 'Auftrag kopiert: erst GPS, danach CutView. Am Windows-PC bei Claude einfügen und die Projekt-Excel anhängen.'); };
  $('pptBtn').onclick = async () => { kdLesen(); FS.toast(await FS.kopieren(FS.pptAuftrag(S)) ? (S.kd.mit ? 'Auftrag mit Kundendaten kopiert. Am Windows-PC bei Claude einfügen, Excel und geschwärztes PDF anhängen.' : 'Auftrag ohne Kundendaten kopiert. Am Windows-PC bei Claude einfügen, Excel und geschwärztes PDF anhängen.') : 'Kopieren hat nicht geklappt. Den Text unter „Auftrag ansehen“ markieren.', 7000); };
  $('gpsLoad').onclick = () => { try { const r = FS.gpsEinlesen($('gpsIn').value, S.plan.werkzeuge); $('gpsMsg').textContent = `${r.n} Pos. übernommen` + (r.fehlt.length ? `, unbekannt: ${r.fehlt.join(', ')}` : ''); listen(); } catch (e) { $('gpsMsg').textContent = e.message; } };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('matDlg').hidden = true; $('relDlg').hidden = true; $('cvDlg').hidden = true; $('vorDlg').hidden = true; $('chatDlg').hidden = true; $('dlDlg').hidden = true; } if ((e.key === 'Delete' || e.key === 'Backspace') && S.schritt === 2 && S.selBox && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { const i = S.boxes.findIndex(b => b.id === S.selBox); if (i >= 0) { S.boxes.splice(i, 1); S.selBox = null; rechnen(); alles(); } } });

  /* ================= Start ================= */
  $('begriffe').value = store.get('begriffe');
  $('ver').textContent = lokal ? 'lokale Datei' : '';
  if (!lokal) FS.capBereit = Promise.all([window.claude.use('sample').then(s => { FS.cap.sample = s; }), window.claude.use('downloads').then(d => { FS.cap.downloads = d; })]).catch(() => {});
  rechnen(); alles();
})();
