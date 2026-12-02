/* Zeichnungs-Feature-Scanner – Hilfsfunktionen: Zahlen, PDF aus Bildern, Speichern, Kopieren */
'use strict';
const FS = {};          // gemeinsamer Namensraum der Module

FS.num = s => (s == null || s === '') ? null : parseFloat(String(s).replace(',', '.'));
FS.de = (v, st = 2) => {            // deutsche Zahl, überflüssige Nullen weg
  if (v == null || Number.isNaN(v)) return '';
  let t = (Math.round(v * 10 ** st) / 10 ** st).toFixed(st);
  if (t.includes('.')) t = t.replace(/0+$/, '').replace(/\.$/, '');
  return t.replace('.', ',');
};
FS.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
FS.enc = s => new TextEncoder().encode(s);

/* ---------- PDF nur aus JPEG-Seiten (echtes Schwärzen: kein Text, keine Vektoren mehr) ---------- */
FS.pdfAusBildern = pages => {       // pages: [{jpeg:Uint8Array, pxW, pxH, ptW, ptH}]
  const chunks = [], offs = []; let len = 0;
  const put = d => { const u = typeof d === 'string' ? FS.enc(d) : d; chunks.push(u); len += u.length; };
  const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n`); body(); put('\nendobj\n'); };
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const n = pages.length;
  obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => put(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`));
  pages.forEach((p, i) => {
    const a = 3 + i * 3, w = p.ptW.toFixed(2), h = p.ptH.toFixed(2), cs = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
    obj(a, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${a + 2} 0 R >> >> /Contents ${a + 1} 0 R >>`));
    obj(a + 1, () => put(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    obj(a + 2, () => { put(`<< /Type /XObject /Subtype /Image /Width ${p.pxW} /Height ${p.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`); put(p.jpeg); put('\nendstream'); });
  });
  const xref = len, cnt = 3 + n * 3;
  put(`xref\n0 ${cnt}\n0000000000 65535 f \n`);
  for (let i = 1; i < cnt; i++) put(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
  put(`trailer\n<< /Size ${cnt} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
};

/* ---------- Speichern: im Claude-Artefakt über die Download-Freigabe, lokal als normale Datei ---------- */
FS.cap = {};                        // {downloads} – wird beim Start im Artefakt gefüllt, lokal bleibt es leer
FS.speichern = async (filename, blob) => {
  if (FS.capBereit) await FS.capBereit;
  if (FS.cap.downloads) {
    try { await FS.cap.downloads.save({ filename, data: blob }); return true; }
    catch (e) { FS.toast && FS.toast('Speichern wurde nicht bestätigt.'); return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
};
FS.kopieren = async text => {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { /* bleibt false */ } t.remove(); return ok;
  }
};
if (typeof module !== 'undefined') module.exports = FS;
