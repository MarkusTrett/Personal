/* Hell/Dunkel: tagsüber hell, nach Sonnenuntergang dunkel (Wunsch Markus 08.12.2026). Ort fest: Linz, Österreich.
   Der Knopf .themeBtn schaltet von Hand um; die Wahl gilt bis zum nächsten Sonnenauf- bzw. -untergang, danach wieder automatisch. */
(function () {
  var LAT = 48.31, LON = 14.29, KEY = 'skortool-theme', rad = Math.PI / 180;
  function sonne(d, auf) {           // Sonnenauf-/untergang (NOAA-Näherung) als Date
    var n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
    var g = 2 * Math.PI / 365 * (n - 1);
    var eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    var dek = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    var c = (Math.cos(90.833 * rad) / (Math.cos(LAT * rad) * Math.cos(dek))) - Math.tan(LAT * rad) * Math.tan(dek);
    var ha = Math.acos(Math.max(-1, Math.min(1, c))) / rad;
    var min = 720 - 4 * (LON + (auf ? ha : -ha)) - eq;                 // Minuten nach Mitternacht UTC
    return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) + min * 6e4);
  }
  function auto(t) { return t >= sonne(t, true) && t < sonne(t, false) ? 'light' : 'dark'; }
  function grenze(t) {               // nächster Wechsel nach t
    var h = [], i, d;
    for (i = 0; i < 2; i++) { d = new Date(t.getTime() + i * 864e5); h.push(sonne(d, true), sonne(d, false)); }
    return h.filter(function (x) { return x > t; }).sort(function (a, b) { return a - b; })[0];
  }
  function lies() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function setze() {
    var t = new Date(), m = lies(), th = auto(t);
    if (m && m.bis > t.getTime()) th = m.th; else if (m) { try { localStorage.removeItem(KEY); } catch (e) {} }
    document.documentElement.dataset.theme = th;
    document.querySelectorAll('.themeBtn').forEach(function (b) {
      b.textContent = th === 'light' ? '☾  Dunkel' : '☀︎  Hell';
      b.title = (m && m.bis > t.getTime() ? 'Von Hand gewählt bis ' : 'Automatisch, Wechsel um ') + grenze(t).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' });
    });
  }
  window.FS_THEME = { setze: setze, sonne: sonne, auto: auto };
  setze();
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.themeBtn'); if (!b) return;
    var t = new Date(), th = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    try { localStorage.setItem(KEY, JSON.stringify({ th: th, bis: grenze(t).getTime() })); } catch (e2) {}
    setze();
  });
  document.addEventListener('DOMContentLoaded', setze);
  setInterval(setze, 60000);
})();
