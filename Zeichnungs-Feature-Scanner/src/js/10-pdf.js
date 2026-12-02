/* PDF lokal lesen (pdf.js ist in die Datei eingebettet), Texte mit Lage holen, Bilder/Logos finden, Seiten plattmachen */
'use strict';
(function () {
  FS.pdfLaden = async function (buf) {
    const lib = window.pdfjsLib;
    const doc = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: false, useSystemFonts: true, stopAtErrors: false }).promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n), vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const items = tc.items.filter(i => i.str != null).map(i => {
        const t = lib.Util.transform(vp.transform, i.transform), h = Math.hypot(t[2], t[3]) || i.height || 8;
        return { str: i.str, x: t[4], y: t[5], w: i.width, h, ang: Math.atan2(t[1], t[0]) * 180 / Math.PI };
      });
      const bilder = [];
      try {
        const ops = await page.getOperatorList(), O = lib.OPS, mul = (a, b) => lib.Util.transform(a, b); let ctm = [1, 0, 0, 1, 0, 0]; const st = [];
        for (let k = 0; k < ops.fnArray.length; k++) {
          const f = ops.fnArray[k], a = ops.argsArray[k];
          if (f === O.save) st.push(ctm); else if (f === O.restore) ctm = st.pop() || ctm;
          else if (f === O.transform) ctm = mul(ctm, a);
          else if (f === O.paintFormXObjectBegin) { st.push(ctm); if (a && a[0]) ctm = mul(ctm, a[0]); }
          else if (f === O.paintFormXObjectEnd) ctm = st.pop() || ctm;
          else if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageMaskXObject || f === O.paintJpegXObject || f === O.paintImageXObjectRepeat) {
            const m = mul(vp.transform, ctm), xs = [], ys = [];
            [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([u, v]) => { xs.push(m[0] * u + m[2] * v + m[4]); ys.push(m[1] * u + m[3] * v + m[5]); });
            const b = { x: Math.min(...xs), y: Math.min(...ys) }; b.w = Math.max(...xs) - b.x; b.h = Math.max(...ys) - b.y;
            if (b.w > 6 && b.h > 6) bilder.push(b);
          }
        }
      } catch (e) { /* Bilder sind nur ein Zusatz */ }
      pages.push({ nr: n, page, w: vp.width, h: vp.height, items, phrasen: FS.phrasen(items, n), bilder, gescannt: items.filter(i => i.str.trim()).length < 5 });
    }
    return { doc, pages };
  };

  /* Bild (PNG, JPG …) als Zeichnungsseite: kein Text, Schwärzen nur von Hand. Größe so, als wäre es mit 150 dpi gescannt. */
  FS.bildLaden = async function (blob) {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Das Bild kann der Browser nicht lesen.')); i.src = URL.createObjectURL(blob); });
    const k = 72 / 150;
    return { pages: [{ nr: 1, img, w: img.naturalWidth * k, h: img.naturalHeight * k, items: [], phrasen: [], bilder: [], gescannt: true }] };
  };

  FS.seiteRendern = async function (p, scale, canvas) {
    if (p.tab) {                                              // Tabelle (Ablauf aus Excel/CSV): Gitter und Zellentext selbst zeichnen
      const t = p.tab; canvas.width = Math.round(p.w * scale); canvas.height = Math.round(p.h * scale);
      const c = canvas.getContext('2d'); c.setTransform(scale, 0, 0, scale, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, p.w, p.h);
      const y0 = t.rand + t.kopf, x1 = t.xs[t.xs.length - 1] + t.sp[t.sp.length - 1];
      c.fillStyle = '#000'; c.font = `600 ${t.fs + 2}px sans-serif`; c.fillText(t.titel, t.rand, t.rand + t.fs);
      c.strokeStyle = '#999'; c.lineWidth = 0.4; c.beginPath();
      for (let i = 0; i <= t.n; i++) { c.moveTo(t.rand, y0 + i * t.zh); c.lineTo(x1, y0 + i * t.zh); }
      t.xs.concat([x1]).forEach(x => { c.moveTo(x, y0); c.lineTo(x, y0 + t.n * t.zh); }); c.stroke();
      c.font = `${t.fs}px sans-serif`; c.fillStyle = '#000';
      t.zellen.forEach(z => { c.save(); c.beginPath(); c.rect(z.x - 1, z.y - t.zh, z.max + 2, t.zh + 2); c.clip(); c.fillText(z.v, z.x, z.y); c.restore(); });
      c.setTransform(1, 0, 0, 1, 0, 0); return canvas;
    }
    if (p.img) {
      canvas.width = Math.round(p.w * scale); canvas.height = Math.round(p.h * scale);
      const c = canvas.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); c.imageSmoothingQuality = 'high';
      c.drawImage(p.img, 0, 0, canvas.width, canvas.height); return canvas;
    }
    const vp = p.page.getViewport({ scale });
    canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (p._task) { try { p._task.cancel(); } catch (e) { /* egal */ } }
    p._task = p.page.render({ canvasContext: ctx, viewport: vp });
    try { await p._task.promise; } catch (e) { if (e && e.name !== 'RenderingCancelledException') throw e; }
    return canvas;
  };

  /* Seite als Bild mit eingebrannten Balken. Danach gibt es unter dem Balken weder Text noch Linien. */
  FS.seitePlatt = async function (p, boxes, langeSeitePx) {
    const scale = Math.min(Math.min(langeSeitePx, 6000) / Math.max(p.w, p.h), 6), c = document.createElement('canvas');
    await FS.seiteRendern(p, scale, c);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#000';
    boxes.filter(b => b.aktiv && b.page === p.nr).forEach(b => ctx.fillRect(Math.floor(b.x * scale) - 1, Math.floor(b.y * scale) - 1, Math.ceil(b.w * scale) + 2, Math.ceil(b.h * scale) + 2));
    return c;
  };
  FS.canvasBlob = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
})();
