/* SKORTOOL Schwärzer: dieselbe App, aber nur Laden (3D, 2D, Ablauf, Sonstiges), Schwärzen und Herunterladen.
   Keine Übergabe an Claude. Wird nur in dist/schwaerzer*.html eingebaut (werkzeug/bauen.py). */
'use strict';
(function () {
  const $ = id => document.getElementById(id), esc = FS.esc;
  const stellen = n => n === 1 ? '1 Stelle' : n + ' Stellen', seiten = n => n === 1 ? '1 Seite' : n + ' Seiten';

  /* ---- ZIP ohne Kompression (Bilder-PDF und STEP sind ohnehin dicht oder klein genug) ---- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  FS.zipBauen = function (dateien) {                          // [{ name, data: Uint8Array }] → Blob
    const enc = new TextEncoder(), teile = [], zentral = []; let off = 0;
    const d = new Date(), zeit = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), datum = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const f of dateien) {
      const n = enc.encode(f.name), c = crc32(f.data), L = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, zeit, 2], [12, datum, 2], [14, c, 4], [18, f.data.length, 4], [22, f.data.length, 4], [26, n.length, 2], [28, 0, 2]].forEach(([o, v, l]) => l === 4 ? L.setUint32(o, v, true) : L.setUint16(o, v, true));
      const Z = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, zeit, 2], [14, datum, 2], [16, c, 4], [20, f.data.length, 4], [24, f.data.length, 4], [28, n.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]].forEach(([o, v, l]) => l === 4 ? Z.setUint32(o, v, true) : Z.setUint16(o, v, true));
      teile.push(new Uint8Array(L.buffer), n, f.data); zentral.push(new Uint8Array(Z.buffer), n); off += 30 + n.length + f.data.length;
    }
    const zl = zentral.reduce((a, u) => a + u.length, 0), E = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, dateien.length, 2], [10, dateien.length, 2], [12, zl, 4], [16, off, 4], [20, 0, 2]].forEach(([o, v, l]) => l === 4 ? E.setUint32(o, v, true) : E.setUint16(o, v, true));
    return new Blob([...teile, ...zentral, new Uint8Array(E.buffer)], { type: 'application/zip' });
  };

  let U, S, nr = '';
  const projNr = () => nr.trim().replace(/[\\/:*?"<>|]/g, '');
  const zipName = () => (projNr() ? 'Projekt ' + projNr() + ' geschwaerzt' : 'Unterlagen geschwaerzt') + '.zip';
  const gruppen = () => [                                      // [Art, Dateiname, Seiten]
    ['2D', 'Zeichnung_geschwaerzt.pdf', U.zSeiten()], ['ABLAUF', 'Ablauf_geschwaerzt.pdf', U.aSeiten()], ['SONST.', 'Sonstiges_geschwaerzt.pdf', U.rSeiten()]].filter(g => g[2].length);
  const summe = ps => ps.reduce((a, p) => a + U.aktivAuf(p.nr), 0);
  const etwasDa = () => !!(S.pdf || S.stepAnon);

  FS.swStart = function () {
    U = FS.ui; S = U.S; document.body.classList.add('sw');
    document.title = 'SKORTOOL Schwärzer';
    document.querySelector('.top h1').textContent = 'SKORTOOL Schwärzer';
    $('tab1').querySelector('.nm').firstChild.textContent = 'Laden'; $('tab3').querySelector('.nm').firstChild.textContent = 'Herunterladen';
    $('tab4').hidden = true;
    /* Schritt 1: kein Ordner-Weg, Sonstiges dazu, Texte ohne Claude */
    $('arbBox').hidden = true; document.querySelectorAll('#pane1 .oder').forEach(e => { e.hidden = true; });
    $('drop').querySelector('b').textContent = '2D-Zeichnung (PDF, Bild) und 3D-Modell (STEP/STP) hierher ziehen';
    const abl = $('ablPick').closest('.ablauf'); abl.querySelector('.tx b').textContent = 'Ablauf (optional)';
    abl.querySelector('.tx .muted').textContent = 'Arbeitsplan, Werkzeugliste oder Zeitstudie des Kunden als PDF, Bild, Excel oder CSV. Wird in Schritt 2 wie die Zeichnung geschwärzt und als eigene Datei gespeichert.';
    abl.insertAdjacentHTML('afterend', `<div class="ablauf" id="swSonst"><div class="tx"><b>Sonstiges (optional)</b><span class="muted">Anfrage, Datenblatt, Prüfplan, Fotos … als PDF, Bild, Excel, CSV oder Text. Wird ebenfalls geschwärzt und als eigene Datei gespeichert.</span></div>
      <button class="btn" id="swSonstPick">Sonstiges hinzufügen</button><input type="file" id="swSonstFile" accept=".pdf,.xlsx,.xlsm,.csv,.txt,application/pdf,image/png,image/jpeg,image/webp" multiple hidden></div>`);
    $('swSonstPick').onclick = () => $('swSonstFile').click();
    $('swSonstFile').onchange = e => { const fl = [...e.target.files]; e.target.value = ''; U.ablaufDateien(fl, 'referenz'); };
    const upAbl = $('upAbl'); upAbl.querySelector('.fmt').textContent = 'PDF, Bild, Excel oder CSV. Wird wie die Zeichnung geschwärzt.';
    document.querySelector('#pane2 > .btn.pri[data-go="3"]').textContent = 'Weiter zum Herunterladen';
    /* Schritt 3: eigener Bereich, der Rest von pane3 bleibt verborgen */
    $('pane3').insertAdjacentHTML('afterbegin', `<div id="swPane">
      <div class="grp"><h2>Herunterladen</h2>
        <p class="muted">Gespeichert wird nur der geschwärzte Stand: Seiten als Bilder (unter den Balken bleibt nichts), das STEP ohne Kopfdaten und Namen. Leg die Dateien danach in deinen Projektordner und starte dort SKORTOOL im Claude-Chat.</p>
        <ul class="swList" id="swList"></ul>
        <div class="note warn" id="swWarn" hidden></div>
      </div>
      <label class="f">Projekt-Nr. (optional, nur für den ZIP-Namen)<input type="text" id="swNr" placeholder="z. B. 4711" autocomplete="off"></label>
      <button class="btn pri big" id="swGo">Alle Seiten prüfen und herunterladen (ZIP)</button>
      <button class="btn" id="swNeu">Leeren</button>
    </div>`);
    $('swNr').oninput = () => { nr = $('swNr').value; };
    $('swGo').onclick = pruefen; $('swNeu').onclick = allesLeeren;
    document.body.insertAdjacentHTML('beforeend', `<div class="modal" id="swDlg" hidden><div class="dlg breit" role="dialog" aria-modal="true" aria-labelledby="swT">
      <h2 id="swT">Freigabe: Das wird gespeichert</h2>
      <p class="muted">Bitte jede Seite prüfen, ob noch Kundendaten zu sehen sind. Gespeichert wird nur, was hier steht.</p>
      <div id="swImgs" class="relpg"></div><div class="note" id="swStep"></div><div class="note warn" id="swDWarn" hidden></div>
      <label class="checkline"><input type="checkbox" id="swOk"><span>Ich habe alles geprüft. Es sind keine Kundendaten mehr zu sehen.</span></label>
      <p class="muted" id="swFuss"></p>
      <div class="end"><button class="btn" id="swEinzeln" disabled>Einzeln speichern</button><button class="btn" id="swNo">Abbrechen</button><button class="btn pri" id="swZip" disabled>ZIP speichern</button></div>
    </div></div>`);
    $('swNo').onclick = () => { $('swDlg').hidden = true; };
    $('swOk').onchange = () => { $('swZip').disabled = $('swEinzeln').disabled = !$('swOk').checked; };
    $('swZip').onclick = () => speichern(true); $('swEinzeln').onclick = () => speichern(false);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') $('swDlg').hidden = true; });
    aufbau();
  };

  /* ---- Aufbau wie Excel-Vorlage und Projektstart (Wunsch 10.12.2026): Kopf mit Titel, links Schritt-Karten, rechts Laufkarte ---- */
  const TITEL = ['Dateien laden', 'Prüfen und schwärzen', 'Herunterladen'];
  function aufbau() {
    const top = document.querySelector('.top');
    top.querySelector('h1').outerHTML = '<div class="swKopf"><div class="swE">Walter · SKORTOOL</div><h1>Kundendaten schwärzen</h1><p>Zeichnung, STEP und Ablauf laden, Vorschläge prüfen, als ZIP herunterladen. Alles bleibt auf diesem Gerät.</p></div>';
    const panel = document.querySelector('.panel');
    [1, 2, 3].forEach(n => {
      const pane = $('pane' + n), k = document.createElement('section');
      k.className = 'swKarte'; k.dataset.n = n;
      k.innerHTML = `<button type="button" class="swKH" aria-controls="pane${n}"><span class="swNum">${n}</span><b>${TITEL[n - 1]}</b><small id="swKs${n}"></small></button>`;
      panel.insertBefore(k, pane); k.appendChild(pane);
      k.querySelector('.swKH').onclick = () => { if (S.schritt !== n) $('tab' + n).click(); };
    });
    const v = document.querySelector('.viewer');
    v.insertAdjacentHTML('afterbegin', `<div class="swLauf"><div class="swLK"><div><small>Laufkarte · Schwärzen</small><div class="swNo" id="swLNo">Projekt —</div></div><div class="swStempel" id="swStempel">Noch nichts geschwärzt</div></div><div class="swRows" id="swRows"></div></div>`);
    v.insertAdjacentHTML('beforeend', '<div class="swAct" id="swAct"><span class="msg" id="swActT"></span></div>');
    $('swAct').prepend($('swGo'), $('swNeu'));
    $('swNr').addEventListener('input', laufkarte);
    document.querySelector('.themeBtn').insertAdjacentHTML('beforebegin', '<button type="button" class="swLeerBtn" id="swLeeren" title="Alle Dateien, Schwärzungen, Begriffe und die Projekt-Nr. entfernen">⌫  Leeren</button>');
    $('swLeeren').onclick = allesLeeren;
  }
  /* Leeren (Wunsch 10.12.2026): Dateien, Schwärzungen, Begriffe und Projekt-Nr. weg, zurück zu Schritt 1 */
  function allesLeeren() {
    U.leeren(); nr = ''; $('swNr').value = ''; $('begriffe').value = '';
    try { localStorage.removeItem('fs.begriffe'); } catch (e) {}
    $('swDlg').hidden = true; U.schritt(1); laufkarte();
    FS.toast('Alles geleert: Dateien, Schwärzungen, Begriffe und Projekt-Nr. sind entfernt.', 5000);
  }
  function laufkarte() {
    if (!$('swRows')) return;
    const n = projNr(); $('swLNo').textContent = 'Projekt ' + (n || '—'); $('swLNo').classList.toggle('leer', !n);
    const alle = gruppen().reduce((a, g) => a + summe(g[2]), 0);
    $('swStempel').textContent = alle ? stellen(alle) + ' geschwärzt' : (S.stepAnon ? 'STEP bereinigt' : 'Noch nichts geschwärzt');
    $('swStempel').classList.toggle('leer', !alle && !S.stepAnon);
    const z = [];
    gruppen().forEach(([t, name, ps]) => { const leer = ps.filter(p => !U.aktivAuf(p.nr)).length; z.push([{ '2D': 'Zeichnung', 'ABLAUF': 'Ablauf', 'SONST.': 'Sonstiges' }[t], name, leer ? leer + (leer === 1 ? ' Seite' : ' Seiten') + ' ohne Schwärzung' : '✓ ' + stellen(summe(ps)), leer ? 'offen' : 'ok']); });
    if (S.stepAnon) z.push(['3D-Modell', 'Bauteil_anonym.step', '✓ ohne Kopfdaten', 'ok']);
    $('swRows').innerHTML = z.length ? z.map(r => `<div>${r[0]}</div><div><code>${esc(r[1])}</code></div><div class="${r[3]}">${esc(r[2])}</div>`).join('') : '<div class="swLeer">Noch keine Dateien geladen.</div>';
    $('swActT').textContent = etwasDa() ? zipName() : 'Erst Dateien laden.';
    [1, 2, 3].forEach(i => { const k = document.querySelector(`.swKarte[data-n="${i}"]`); if (!k) return;
      k.classList.toggle('an', S.schritt === i); k.classList.toggle('ok', $('tab' + i).classList.contains('done'));
      $('swKs' + i).textContent = $('tab' + i + 's').textContent; });
  }

  FS.nachListen = function () {
    if (!U) return;
    const np = U.zSeiten().length, na = U.aSeiten().length, ns = U.rSeiten().length;
    $('chipNet').textContent = U.lokal ? 'Lokal: diese Datei kann keine Verbindung aufbauen' : 'Lokal im Browser: nichts wird gesendet'; $('chipNet').classList.remove('sent');
    $('tab1s').textContent = np || na || ns || S.step ? [S.step ? '3D' : '', np ? '2D ' + seiten(np) : '', na ? 'Ablauf' : '', ns ? 'Sonstiges' : ''].filter(Boolean).join(' + ') : '3D, 2D, Ablauf, Sonstiges';
    $('tab3s').textContent = S.uebergeben ? 'gespeichert' : 'ZIP mit allen Dateien';
    $('tab3').classList.toggle('done', S.schritt !== 3 && S.uebergeben);
    const z = [];
    if (S.stepAnon) z.push(['3D', 'Bauteil_anonym.step', `${S.stepAnon.gefunden.length} Kopfeinträge, ${S.stepAnon.namenEntfernt} Namen entfernt`, 'ok']);
    gruppen().forEach(([t, n, ps]) => { const g = summe(ps), leer = ps.filter(p => !U.aktivAuf(p.nr)).length; z.push([t, n, seiten(ps.length) + ' · ' + stellen(g), leer ? 'warn' : 'ok']); });
    $('swList').innerHTML = z.length ? z.map(r => `<li class="${r[3]}"><span class="t">${r[0]}</span><span class="n">${esc(r[1])}</span><span class="pill">${esc(r[2])}</span></li>`).join('') : '<li class="leer">Noch nichts geladen. Zurück zu Schritt 1.</li>';
    const ohne = S.pdf ? S.pdf.pages.filter(p => !U.aktivAuf(p.nr)) : [];
    $('swWarn').hidden = !ohne.length; $('swWarn').textContent = ohne.length ? 'Nichts geschwärzt auf: ' + ohne.map(U.seitenName).join(', ') + '. Bitte in Schritt 2 prüfen.' : '';
    $('swGo').disabled = !etwasDa();
    laufkarte();
    const h = $('vHint'); if (h && /Claude/.test(h.textContent)) h.textContent = h.textContent.replace(/ Ohne Zeichnung fehlen Claude[^.]*\./, '');
  };

  async function pruefen() {
    if (!etwasDa()) { FS.toast('Es ist noch nichts geladen.'); return; }
    const box = $('swImgs'); box.innerHTML = '';
    if (S.pdf) {
      FS.toast('Bereite die geschwärzten Seiten vor …', 60000);
      for (const p of S.pdf.pages) {
        const bl = await FS.canvasBlob(await FS.seitePlatt(p, S.boxes, 1500), 'image/jpeg', 0.82), n = U.aktivAuf(p.nr), fig = document.createElement('figure');
        const im = new Image(); im.src = URL.createObjectURL(bl); im.alt = 'Geschwärzt, ' + U.seitenName(p);
        const cap = document.createElement('figcaption'); cap.textContent = `${U.seitenName(p)} von ${S.pdf.pages.length} · ${n ? stellen(n) + ' geschwärzt' : 'nichts geschwärzt'}`; if (!n) cap.className = 'leer';
        fig.append(cap, im); box.appendChild(fig);
      }
      $('toast').hidden = true;
    }
    $('swStep').textContent = S.stepAnon ? `3D: STEP ohne Kundendaten, ${S.stepAnon.gefunden.length} Kopfeinträge und ${S.stepAnon.namenEntfernt} Namen entfernt, Geometrie unverändert.` : 'Kein 3D-Modell geladen.';
    const ohne = S.pdf ? S.pdf.pages.filter(p => !U.aktivAuf(p.nr)) : [];
    $('swDWarn').hidden = !ohne.length; $('swDWarn').textContent = ohne.length ? 'Nichts geschwärzt auf: ' + ohne.map(U.seitenName).join(', ') + '.' : '';
    const namen = gruppen().map(g => g[1]).concat(S.stepAnon ? ['Bauteil_anonym.step'] : []);
    $('swFuss').textContent = `„ZIP speichern“ legt ${zipName()} mit ${namen.join(', ')} an. „Einzeln speichern“ speichert jede Datei für sich.`;
    $('swOk').checked = false; $('swZip').disabled = $('swEinzeln').disabled = true; $('swDlg').hidden = false; $('swDlg').querySelector('.dlg').scrollTop = 0;
  }

  async function speichern(zip) {
    $('swDlg').hidden = true; const fertig = [];
    try {
      const daten = [];
      for (const [, n, ps] of gruppen()) { FS.toast('Erzeuge ' + n + ' …', 60000); daten.push({ name: n, blob: await U.pdfBlob(ps) }); }
      if (S.stepAnon) daten.push({ name: 'Bauteil_anonym.step', blob: U.stepBlob(), stepEinzeln: U.lokal ? 'Bauteil_anonym.step' : 'Bauteil_anonym.step.txt' });
      $('toast').hidden = true;
      if (zip) {
        const z = FS.zipBauen(await Promise.all(daten.map(async d => ({ name: d.name, data: new Uint8Array(await d.blob.arrayBuffer()) }))));
        if (await FS.speichern(zipName(), z)) fertig.push(zipName());
      } else for (const d of daten) { const n = d.stepEinzeln || d.name; if (await FS.speichern(n, d.blob)) fertig.push(n); }
    } catch (e) { console.error(e); FS.toast('Speichern hat nicht geklappt: ' + (e.message || e), 9000); return; }
    if (fertig.length) { S.uebergeben = true; U.listen(); }
    FS.toast(fertig.length ? 'Gespeichert: ' + fertig.join(', ') + '. Jetzt in den Projektordner legen.' : 'Es wurde nichts gespeichert.', 8000);
  }
})();
