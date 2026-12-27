/* Hace la app de prueba: la misma app, con una familia inventada y un OneDrive de mentira dentro de la propia página.
   Uso:  node pruebas/app-de-prueba.js salida.html
   No puede ver ni tocar los datos de verdad: no lleva el identificador de Microsoft, todas las peticiones a internet se cortan,
   guarda con otro nombre y no arranca en github.io, donde está la app de verdad (allí compartiría el almacenamiento del navegador). */
const fs = require('fs'), path = require('path');
const lee = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
let t = lee('../index.html');
const cambia = (de, a) => { const n = t.split(de).length - 1; if (n !== 1) throw new Error('Se esperaba una vez y sale ' + n + ': ' + de); t = t.replace(de, () => a); };

function preparar() {
  if (/(^|\.)github\.io$/.test(location.hostname)) { document.documentElement.innerHTML = '<body><p>La app de prueba no se abre desde aquí.</p></body>'; window.stop(); throw new Error('La app de prueba no se abre en github.io'); }
  const lee = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, pon = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } };
  const P = window.PRUEBA = { quien: lee('prueba:quien') === 'luis' ? 'luis' : 'ana', dia: lee('prueba:dia') || '2027-03-24T12:00' };
  const real = Date, salto = new real(P.dia).getTime() - real.now();   // la app vive en el día elegido
  window.Date = class extends real { constructor(...a) { if (a.length) super(...a); else super(real.now() + salto); } static now() { return real.now() + salto; } };
  let g = null; try { g = JSON.parse(lee('prueba:nube')); } catch (e) { }
  const nube = P.nube = oneDriveInventado(g);
  window.fetch = async (url, o) => {
    o = o || {}; const u = String(url && url.url || url); if (!/^https:\/\/(graph\.microsoft\.com|descarga\.invalid)\//.test(u)) throw new TypeError('La app de prueba no sale a internet');
    await new Promise(r => setTimeout(r, 150)); const x = nube.atender(o.method || 'GET', u, o.headers || {}, o.body); if (o.method && o.method !== 'GET') pon('prueba:nube', JSON.stringify(nube.D)); return new Response(x.body, { status: x.status });
  };
  window.XMLHttpRequest = undefined; if (navigator.sendBeacon) navigator.sendBeacon = () => false;
  P.sembrar = FF => { if (!nube.leer('datos.json')) { nube.poner('datos.json', FF.migrate(datosInventados(FF))); pon('prueba:nube', JSON.stringify(nube.D)); } };
  const deLaApp = () => { try { return Object.keys(localStorage).filter(k => k.startsWith('ff.')); } catch (e) { return []; } };
  window.FF_SYNC_GRAPH_TEST = P.quien; pon('ff.sync.loc', JSON.stringify(nube.carpetaDe(P.quien)));
  P.cambiar = async (k, v) => { try { await App.flush(); await Sync.run(); } catch (e) { } deLaApp().forEach(x => pon(x, null)); pon(k, v); location.reload(); };
  P.empezar = () => { deLaApp().concat(['prueba:nube', 'prueba:dia', 'prueba:quien']).forEach(x => pon(x, null)); let n = 2; const fin = () => { if (!--n) location.reload(); }; ['ana', 'luis'].forEach(q => { const r = indexedDB.deleteDatabase('finanzas-prueba-' + q); r.onsuccess = r.onerror = r.onblocked = fin; }); };
}
function barra() {
  const P = window.PRUEBA, op = (l, v) => l.map(([x, n]) => '<option value="' + x + '"' + (x === v ? ' selected' : '') + '>' + n + '</option>').join(''), d = document.createElement('div'); d.id = 'barra-prueba';
  d.innerHTML = '<b>App de prueba</b><span>Datos inventados</span><select aria-label="Qué móvil es">' + op([['ana', 'Móvil de Ana'], ['luis', 'Móvil de Luis']], P.quien) + '</select><select aria-label="Qué día es">' +
    op([['2027-03-24T12:00', '24 de marzo'], ['2027-03-28T12:00', '28 de marzo'], ['2027-03-31T21:00', '31 de marzo, noche'], ['2027-04-02T10:00', '2 de abril'], ['2027-04-06T10:00', '6 de abril']], P.dia) + '</select><button type="button">Empezar de nuevo</button>';
  document.body.prepend(d); const s = d.querySelectorAll('select'); s[0].onchange = () => P.cambiar('prueba:quien', s[0].value); s[1].onchange = () => P.cambiar('prueba:dia', s[1].value); d.querySelector('button').onclick = P.empezar;
}
const CSS = '#barra-prueba{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:8px 14px;background:#ffd84d;color:#2b2200;font-size:14px}#barra-prueba select,#barra-prueba button{font:inherit;color:inherit;background:#fff;border:1px solid #8a6d00;border-radius:8px;padding:6px 8px;width:auto;min-height:36px}.top{box-shadow:inset 0 4px 0 #ffd84d}';

cambia(t.match(/window\.FF_SYNC_CLIENT_ID = "[^"]*";/)[0], 'window.FF_SYNC_CLIENT_ID = ""; window.msal = undefined;\n' + lee('onedrive-inventado.js') + lee('datos.js') + '(' + preparar + ')();');
cambia("const DB = 'finanzas-familiares'", "const DB = 'finanzas-prueba-' + PRUEBA.quien");
cambia('(async function init() {', '(' + barra + ')(); PRUEBA.sembrar(FF);\n(async function init() {');
t = t.replace(/<link rel="manifest"[^>]*>/, '').replace(/<title>[^<]*<\/title>/, '<title>App de prueba</title><meta name="claude:search" content="Copia de prueba de una app de finanzas familiares, con datos inventados. Sirve para probar cambios sin tocar datos reales.">').replace('</head>', () => '<style>' + CSS + '</style></head>');
if (/https:\/\/login\.microsoftonline\.com\/consumers'/.test(t) && !/FF_SYNC_CLIENT_ID = ""/.test(t)) throw new Error('Sigue el identificador de Microsoft');
if (!process.argv[2]) throw new Error('Falta el nombre del archivo de salida'); fs.writeFileSync(process.argv[2], t); console.log('App de prueba en ' + process.argv[2]);
