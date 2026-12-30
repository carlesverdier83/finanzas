/* Comprobaciones antes de publicar. Todo con datos inventados y un OneDrive de mentira: no sale nada a internet.
   Uso:  node pruebas/comprobar.js            comprueba la app de esta carpeta
         node pruebas/comprobar.js otra.html  comprueba otra versión
         SOLO=hucha node pruebas/comprobar.js solo las que llevan esa palabra
   Hace falta Node, playwright-core y Chrome. Si algo falla, termina con error y no se publica. */
const fs = require('fs'), path = require('path');
const { chromium } = (() => { try { return require('playwright-core'); } catch (e) { return require(process.env.PLAYWRIGHT || 'playwright'); } })();
const datos = require('./datos.js'), OneDrive = require('./onedrive-inventado.js');
const raiz = path.join(__dirname, '..'), archivo = process.argv[2] || path.join(raiz, 'index.html');
const HTML = fs.readFileSync(archivo, 'utf8');
const URL0 = 'https://app.invalid/';

const pruebas = []; const prueba = (nombre, fn) => pruebas.push({ nombre, fn });
const igual = (a, b, que) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) { let i = 0; while (x && y && x[i] === y[i]) i++; const c = z => String(z).slice(Math.max(0, i - 60), i + 120); throw new Error(que + ': sale ' + c(x) + ' y se esperaba ' + c(y)); } };
const cierto = (c, que) => { if (!c) throw new Error(que); };
const euros = (a, b, que) => { if (!(Math.abs(a - b) < 0.005)) throw new Error(que + ': salen ' + a + ' € y se esperaban ' + b + ' €'); };
const espera = async (fn, que, ms = 8000) => { const t = Date.now(); for (;;) { if (await fn()) return; if (Date.now() - t > ms) throw new Error('No ha llegado a pasar: ' + que); await new Promise(r => setTimeout(r, 40)); } };
let navegador, base = {};

/* un aparato: navegador limpio con la app abierta. nube: OneDrive inventado compartido entre aparatos */
async function aparato({ nube, quien = 'ana', dia = '2027-03-24', hora = '12:00', ancho = 390, estado, limpio, copia } = {}) {
  const c = await navegador.newContext({ viewport: { width: ancho, height: 850 }, isMobile: ancho < 700, hasTouch: ancho < 700, locale: 'es-ES', timezoneId: 'Europe/Madrid', serviceWorkers: 'block' });
  const ap = { c, errores: [], retraso: null, sinRed: false };
  await c.route('**/*', async r => {
    const q = r.request(), u = q.url();
    if (u === URL0) return r.fulfill({ contentType: 'text/html; charset=utf-8', body: HTML });
    if (nube && /^https:\/\/(graph\.microsoft\.com|descarga\.invalid)\//.test(u)) {
      if (ap.sinRed) return r.abort();
      if (ap.retraso) await ap.retraso(q.method(), u);
      const x = nube.atender(q.method(), u, q.headers(), q.postData());
      return r.fulfill({ status: x.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: x.body }).catch(() => { });
    }
    return r.fulfill({ status: 404, body: '' });
  });
  await c.addInitScript(([con, loc]) => { window.__avisos = []; if (!con) return; window.FF_SYNC_GRAPH_TEST = con; try { if (!localStorage.getItem('ff.sync.loc')) localStorage.setItem('ff.sync.loc', JSON.stringify(loc)); } catch (e) { } }, [nube ? quien : null, nube ? nube.carpetaDe(quien) : null]);
  ap.reloj = (d, h = '12:00') => Promise.all(c.pages().map(p => p.clock.setFixedTime(new Date(d + 'T' + h + ':00+0' + (d >= '2027-03-28' && d < '2027-10-31' ? 2 : 1) + ':00'))));
  ap.ventana = async () => {
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => ap.errores.push(e.message));
    await p.clock.setFixedTime(new Date(dia + 'T' + hora + ':00+0' + (dia >= '2027-03-28' && dia < '2027-10-31' ? 2 : 1) + ':00')); await p.goto(URL0);
    await p.waitForFunction(() => typeof App !== 'undefined' && document.querySelector('#view').innerHTML.length > 50); return p;
  };
  ap.p = await ap.ventana();
  if (!limpio && !(nube && nube.leer('datos.json'))) { await ap.p.evaluate(s => finishStart(s), estado || await inventar(ap.p)); if (nube) await alDia(ap.p); }
  else if (!limpio) await ap.p.waitForFunction(() => App.state && Sync.st === 'ok');
  return ap;
}
const inventar = p => p.evaluate('(() => { ' + datos.toString() + '\nreturn datosInventados(FF); })()');
const alDia = async p => { await espera(() => p.evaluate(async () => { if (Sync.busy) return false; clearTimeout(Sync.timer); await App.flush(); const ok = await Sync.run(); return ok && !Sync.again; }), 'sincronizar'); await p.waitForTimeout(30); };
const gasto = (p, id, amount, mas) => p.evaluate(async ([id, amount, mas]) => { const m = FF.addMovement(App.state, Object.assign({ id, type: 'gasto', date: U.today(), subId: 'supermercado', amount, personId: App.state.members[0].id, accountId: 'cc_a', desc: 'Compra ' + id }, mas), { allowDuplicate: true }); await App.save(true); App.render(); return m.id; }, [id, amount, mas]);
const tiene = (p, id) => p.evaluate(id => App.state.movements.some(m => m.id === id), id);
const enNube = (nube, id) => nube.leer('datos.json').movements.some(m => m.id === id);
const hucha = (p, d) => p.evaluate(d => FF.computePools(App.state, d || U.today()).hucha.value, d);
const paso = (p, k, d = '2027-03-31') => p.evaluate(([k, d]) => { App.mutate(() => FF.startStep(App.state, '2027-04', k, d, false)); }, [k, d]);
const ir = async (p, r) => { await p.evaluate(r => { location.hash = '#/' + r; }, r); await p.waitForTimeout(120); };

/* ---------- cuentas ---------- */
prueba('cuentas: las cifras del mes son las hechas a mano', async () => {
  const { p } = await aparato({ dia: '2027-03-31', hora: '21:00' });
  const r = await p.evaluate(() => { const st = App.state, s = FF.monthSummary(st, '2027-03'), M = FF.monthStart(st, '2027-04'); return { entra: s.ingresos, gastos: s.consumo, sob: M.sp.amount, tr: M.steps[0].amount, quien: M.steps[0].who === st.members[0].id, h: M.steps[2].amount }; });
  euros(r.entra, 3600, 'entra'); euros(r.gastos, 2110, 'gastos'); euros(await hucha(p), 600, 'hucha');
  euros(r.sob, 790, 'sobrante (3600 − 2110 − 600 − 100)'); euros(r.h, 890, 'lo que va a la hucha (100 + 790)');
  euros(r.tr, 245, 'transferencia (la mitad de 1000 + 600 + 890, menos los 1000 ya pagados)'); cierto(r.quien, 'la transferencia la hace Ana');
});

/* ---------- el dinero de la hija: tres cuentas, aparte de lo nuestro ---------- */
const conHija = (p, cartera) => p.evaluate(async cartera => { const s = App.state, d = 'hija', y = { owner: d, fund: true, includeNetWorth: false, defaultSplit: { [d]: 1 } }; App.mutate(() => { s.members.push({ id: d, name: 'Nora', kind: 'dependiente', color: '#B07AA1' });
  s.accounts.push(Object.assign({ id: 'h_ef', name: 'Efectivo de Nora', type: 'efectivo' }, y), Object.assign({ id: 'h_rem', name: 'Cuenta remunerada de Nora', type: 'remunerada', rate: 2 }, y)); if (cartera) s.accounts.push(Object.assign({ id: 'h_car', name: 'Cartera de Nora', type: 'inversion' }, y));
  [['h1', 500, 'h_ef'], ['h2', 2000, 'h_rem']].forEach(([id, amount, to]) => FF.addMovement(s, { id, type: 'aportacion', date: '2027-03-02', amount, toAccountId: to, origen: 'regalo', split: { [d]: 1 }, desc: 'Regalo' }, { allowDuplicate: true })); FF.addMovement(s, { id: 'h3', type: 'rendimiento', interest: true, date: '2027-03-10', amount: 12, toAccountId: 'h_rem', desc: 'Intereses' }, { allowDuplicate: true }); }, null); await App.save(true); }, cartera);
for (const ancho of [390, 1440]) prueba('dinero de la hija: no se cuela en ninguna cifra nuestra (' + ancho + ' px)', async () => {
  const { p, errores } = await aparato({ ancho }), antes = await pantallas(p), nw = await p.evaluate(() => { const n = FF.netWorth(App.state); return [n.financial, n.net, n.byMember]; }); await conHija(p, true);
  await p.evaluate(() => { const s = App.state; App.mutate(() => { FF.planMove(s, { from: 'h_rem', to: 'h_car', amount: 1000, date: '2027-03-15' }).movs.forEach(m => FF.addMovement(s, m, { allowDuplicate: true })); App.saveVal(s, 'h_car', '2027-03-20', 1035); }, null); });
  const luego = await pantallas(p), sin = r => luego[r].replace(/(?:N )?El dinero de Nora.*?Pasar entre sus cuentas ?/, ''); for (const r of Object.keys(antes)) igual(sin(r), antes[r], r); igual(await p.evaluate(() => { const n = FF.netWorth(App.state); return [n.financial, n.net, n.byMember]; }), nw, 'lo que tenemos');
  const t = luego.cuentas; euros(lee(t, 'no cuenta en lo nuestro EUR'), 2547, 'su total'); euros(lee(t, 'Efectivo dinero a mano EUR'), 500, 'efectivo'); cierto(/Cuenta remunerada \+12 € de intereses 1\.012 €/.test(t), 'remunerada: ' + t.slice(-500)); cierto(/Cartera \+35 € ganados 1\.035 €/.test(t), 'cartera'); igual(errores, [], 'errores');
});
prueba('dinero de la hija: la cartera se añade una vez, vacía, y si ya la tiene no cambia nada', async () => {
  const { p } = await aparato(); const antes = await p.evaluate(() => { const s = U.clone(App.state); delete s.settings.fix2612g; return FF.migrate(s).accounts.length - App.state.accounts.length; }); igual(antes, 0, 'sin su dinero, nada');
  await conHija(p, false); const r = await p.evaluate(() => { const s = U.clone(App.state); delete s.settings.fix2612g; const a = FF.migrate(s), b = FF.migrate(a), m = FF.migrate(FF.mergeStates(s, a, b)); const f = x => x.accounts.filter(y => y.fund).map(y => y.type + ':' + (FF.computePools(x)[y.id] || {}).value); const q = U.clone(a); q.accounts = q.accounts.filter(x => x.id !== 'inversion_dania'); return [f(a), f(b), f(m), f(FF.migrate(q)).length]; });
  const v = ['efectivo:500', 'remunerada:2012', 'inversion:0']; igual(r, [v, v, v, 2], 'una sola vez, y si se quita no vuelve'); await conHijaOtra();
  async function conHijaOtra() { const { p: q } = await aparato(); await conHija(q, true); igual(await q.evaluate(() => { const s = U.clone(App.state); delete s.settings.fix2612g; return FF.migrate(s).accounts.length - s.accounts.length; }), 0, 'ya la tenía'); }
});
prueba('interés: el que se puso en «Editar cuenta» y no se veía, se respeta solo', async () => {
  const { p, errores } = await aparato(); await conHija(p, true);
  const r = await p.evaluate(() => { const h = '2027-03-31', mk = (nos, rate, hist) => { const s = U.clone(App.state), q = id => s.accounts.find(a => a.id === id); Object.assign(q('remunerada'), nos); Object.assign(q('h_rem'), { rate, rateHistory: hist }); const m = s.movements.length; FF.migrateTipos(s, h); const x = JSON.stringify(s); FF.migrateTipos(s, h); return { igual: x === JSON.stringify(s), n: m === s.movements.length, h: q('h_rem').rateHistory.map(e => e.from + ':' + e.tae), nos: q('remunerada').rateHistory.map(e => e.from + ':' + e.tae), hoy: FF.taeAt(q('h_rem'), h) }; };
    const N = { rate: 3, rateHistory: [{ from: '2027-01-01', tae: 1 }, { from: '2027-03-20', tae: 3 }] }, H = () => [{ from: '2027-03-02', tae: 2 }];
    return [mk(N, 3, H()), mk(N, 4, H()), mk(N, 2, H()), mk(Object.assign({}, N, { rate: 5 }), 2, H())]; });
  igual(r.map(x => x.h), [['2027-03-02:2', '2027-03-20:3'], ['2027-03-02:2', '2027-03-31:4'], ['2027-03-02:2'], ['2027-03-02:2']], 'fechas'); igual(r[0].hoy, 3, 'hoy'); igual(r[3].nos, ['2027-01-01:1', '2027-03-20:3', '2027-03-31:5'], 'la de los dos también'); cierto(r.every(x => x.igual && x.n), 'repetirlo no cambia nada'); igual(errores, [], 'errores');
});
for (const ancho of [390, 1440]) for (const id of ['h_rem', 'remunerada']) prueba('interés: al cambiarlo se ve en todas partes, y los días de antes no cambian (' + id + ', ' + ancho + ' px)', async () => {
  const { p, errores } = await aparato({ ancho, dia: '2027-03-31' }); await conHija(p, true); await p.evaluate(id => App.mutate(() => Object.assign(FF.account(App.state, id), { rate: 2.5, rateHistory: [{ from: '2027-01-01', tae: 2.5 }] }), null), id);
  const rend = () => p.evaluate(() => JSON.stringify(App.state.movements.filter(m => m.type === 'rendimiento'))), antes = await rend(), txt = async s => (await p.innerText(s)).replace(/\s+/g, ' '), esp = () => p.evaluate(id => FF.interestExpected(App.state, FF.account(App.state, id), U.today(), 19), id);
  await ir(p, 'cuentas'); const abre = async () => { await p.locator('#view [data-f=cuenta][data-id=' + id + ']').click(); }, edita = async (v, d, n) => { await abre(); await p.locator('.modal [data-act=acc-edit]').click(); if (v) await p.fill('.modal [name=rate]', v); if (d) await p.fill('.modal [name=rfrom]', d); if (n) await p.fill('.modal [name=name]', n); const f = await p.inputValue('.modal [name=rfrom]'); await p.locator('.modal button[type=submit]').click(); return f; };
  const e0 = await esp(); igual(await edita('2,75'), '2027-03-31', 'por defecto, desde hoy'); await abre(); cierto(/2,75 %/.test(await txt('.modal.ficha')) && !/2,5 %/.test(await txt('.modal.ficha')), 'ficha'); await p.locator('.modal [data-act=modal-close]').last().click();
  cierto(!/2,5 % de interés/.test(await txt('#view')), 'lista de cuentas'); await ir(p, 'ahorro'); cierto(!/2,5 % de interés/.test(await txt('#view')), 'ahorro'); await ir(p, 'cuentas');
  const e1 = await esp(); igual([e0.rates['2.75'] || 0, e1.rates['2.75']], [0, 1], 'solo hoy al tipo nuevo'); igual(await edita(null, '2027-03-22'), '2027-03-22', 'se puede corregir la fecha'); igual((await esp()).rates['2.75'], 10, 'desde el 22');
  await edita('3', '2026-12-31'); igual(await p.evaluate(id => [FF.taeAt(FF.account(App.state, id), U.today()), FF.account(App.state, id).rate], id), [3, 3], 'con una fecha anterior tampoco se queda el viejo');
  igual(await rend(), antes, 'intereses apuntados'); igual(errores, [], 'errores');
});
prueba('cuentas: al cambiar el nombre, lo ya apuntado se lee con el nuevo y no se mueve dinero', async () => {
  const { p } = await aparato(); await conHija(p, true); const r = await p.evaluate(() => { const s = U.clone(App.state), a = s.accounts.find(x => x.id === 'h_rem'), v = () => JSON.stringify(Object.values(FF.computePools(s)).map(x => x.value));
    const add = (id, f, t, desc) => FF.addMovement(s, { id, type: 'transferencia', date: '2027-03-12', amount: 10, accountId: f, toAccountId: t, desc }, { allowDuplicate: true }); add('r1', 'h_ef', 'h_rem', 'Dinero de Nora: de Efectivo de Nora a Cartera de Dània'); add('r2', 'h_rem', 'h_car', 'Cartera de Dània → Cartera de Nora'); add('r3', 'h_ef', 'h_car', 'de Efectivo de Nora a Cartera de Dània');
    a.id = 'cartera_dania'; s.movements.forEach(m => { if (m.accountId === 'h_rem') m.accountId = a.id; if (m.toAccountId === 'h_rem') m.toAccountId = a.id; }); delete s.settings.fix2612i; const v0 = v(); FF.migrateNombreRem(s); return { d: ['r1', 'r2', 'r3'].map(i => s.movements.find(m => m.id === i).desc), v: v() === v0 }; });
  igual(r.d, ['Dinero de Nora: de Efectivo de Nora a Cuenta remunerada de Nora', 'Cuenta remunerada de Nora → Cartera de Nora', 'de Efectivo de Nora a Cartera de Dània'], 'textos'); cierto(r.v, 'mismo dinero');
});
for (const ancho of [390, 1440]) prueba('dinero de la hija: pasar y añadir desde la pantalla (' + ancho + ' px)', async () => {
  const { p, errores } = await aparato({ ancho }); await conHija(p, true); await ir(p, 'cuentas'); const v = () => p.evaluate(() => ['h_ef', 'h_rem', 'h_car'].map(k => U.round2(FF.computePools(App.state, U.today())[k].value))), mes = () => p.evaluate(() => Object.assign({}, FF.monthSummary(App.state, '2027-03'), { count: 0 })), m0 = await mes();
  await p.locator('#view [data-act=dania-move]').click(); igual(await p.evaluate(() => [...document.querySelectorAll('.modal select')].map(x => x.value)), ['h_rem', 'h_car'], 'de donde más hay, a la cartera'); await p.fill('.modal [name=a]', '3000'); await p.locator('.modal >> text=Apuntar').last().click(); igual(await v(), [500, 2012, 0], 'no se puede pasar más de lo que hay');
  await p.fill('.modal [name=a]', '1000'); await p.locator('.modal >> text=Apuntar').last().click(); await p.waitForTimeout(60); igual(await v(), [500, 1012, 1000], 'pasado'); igual(await mes(), m0, 'no es gasto ni ingreso');
  await p.locator('#view [data-act=dania-in]').click(); await p.fill('.modal [name=a]', '50'); await p.locator('.modal >> text=Apuntar').last().click(); await p.waitForTimeout(60); igual(await v(), [550, 1012, 1000], 'regalo'); igual(await mes(), m0, 'un regalo no es ingreso nuestro');
  await p.locator('#view [data-act=dania-in]').click(); await p.selectOption('.modal [name=o]', 'padres'); cierto(await p.locator('.modal [name=p]').isVisible(), 'pregunta quién lo pone'); await p.selectOption('.modal [name=t]', 'h_car'); await p.fill('.modal [name=a]', '40'); await p.locator('.modal >> text=Apuntar').last().click(); await p.waitForTimeout(60); igual(await v(), [550, 1012, 1040], 'lo ponemos nosotros'); euros((await mes()).paraDania, 40, 'sale del dinero del mes');
  await p.locator('#view .aparte .ctl[data-id=h_car]').click(); await p.locator('.modal [data-act=val-hoy]').click(); await p.fill('.modal [name=v]', '1000'); await p.locator('.modal >> text=Guardar').last().click(); await p.waitForTimeout(60); cierto(/Cartera −40 € perdidos 1\.000 €/.test((await p.innerText('#view')).replace(/\s+/g, ' ')), 'baja');
  await p.locator('#view .ctc[data-f=aparte]').click(); const t = (await p.innerText('.modal.ficha')).replace(/\s+/g, ' '); for (const x of ['Le han regalado +2.550 €', 'Le hemos puesto nosotros +40 €', 'Intereses +12 €', 'Perdido en la cartera −40 €', 'Tiene hoy 2.562 €']) cierto(t.includes(x), x + ' en: ' + t.slice(0, 400)); igual(errores, [], 'errores');
});
prueba('cuentas: cada grupo suma sus cuentas y ninguna falta ni se repite', async () => {
  for (const ancho of [390, 1440]) { const { p } = await aparato({ ancho }); await conHija(p, true); await ir(p, 'cuentas'); const g = await p.evaluate(() => { const n = t => Number(t.replace(/[^\d−]/g, '').replace('−', '-')) || 0; return [...document.querySelectorAll('#view .ctg')].map(x => [n(x.querySelector('.ctc>b').textContent), [...x.querySelectorAll('.ctl>b')].reduce((s, b) => s + n(b.textContent), 0)]); });
    igual(g.length, 4, 'grupos'); { const [cab, ah, quien] = await p.evaluate(() => [document.querySelector('#view .ctah .mxbig').textContent, FF.netWorth(App.state).financial - FF.computePools(App.state, U.today()).hucha.value, [...document.querySelectorAll('#view .ctg')].map(x => [...x.querySelectorAll('.ctl')].map(y => y.dataset.id))]); cierto(Math.abs(lee(cab, 'EUR') - ah) <= 1, 'la cabecera es el ahorro de los dos, sin la hucha ni lo de la hija: ' + cab); igual(quien, [['remunerada', 'cartera', 'hucha'], ['cc_a'], ['cc_b'], ['h_ef', 'h_rem', 'h_car']], 'cada una con quien es'); } g.forEach(([a, b]) => cierto(Math.abs(a - b) <= 2, 'suma ' + a + ' y ' + b)); igual(await p.evaluate(() => [...document.querySelectorAll('#view .ctl')].map(x => x.dataset.id).sort()), await p.evaluate(() => App.state.accounts.map(a => a.id).sort()), 'todas, una vez'); }
});

/* ---------- coherencia: lo que se lee en cada pantalla, comparado con las demás. Si una pantalla deja de enseñar la cifra, también falla ---------- */
const IMP = '([−-]?[\\d.]+(?:,\\d+)?) €', aNum = t => Number(t.replace(/\./g, '').replace(',', '.').replace('−', '-'));
const lee = (t, ...res) => { for (const re of res) { const m = new RegExp(re.replace(/EUR/g, IMP)).exec(t); if (m) return aNum(m[m.length - 1]); } return null; };
const pantallas = async p => { const o = {}; for (const r of ['inicio', 'presupuesto', 'liquidez', 'liquidacion', 'cuentas', 'ahorro', 'provisiones', 'anual', 'informes']) o[r] = await p.evaluate(async r => { App.go(r, { todo: 1 }); await new Promise(f => setTimeout(f, 40)); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); return document.querySelector('#view').innerText.replace(/\s+/g, ' '); }, r); return o; };
const contradicciones = (T, { mes, movil, caso }) => {
  const mal = [], I = T.inicio, P = T.presupuesto, N = mes.split(' ')[0], c = (que, a, va, b, vb) => { if (va == null || vb == null) mal.push(que + ': no encuentro la cifra en ' + (va == null ? a : b)); else if (Math.abs(va - vb) > 1.01) mal.push(que + ': ' + a + ' dice ' + va + ' € y ' + b + ' dice ' + vb + ' €'); };
  /* cómo va o cómo acaba el mes */
  const va = lee(I, N + ' (?:va|acaba) en EUR', N + ' acaba: sobran EUR'), pr = lee(P, '= EUR de dinero del mes', 'Ahorro − [\\d.]+ €(?: [^−]+ − [\\d.]+ €)* Dinero del mes EUR', 'Queda libre [−\\d.]+ € EUR');
  if (pr == null) mal.push('Cómo va el mes: no encuentro la cifra en Presupuesto');
  if (va != null || pr < -1) {
    c('Cómo va el mes', 'Presupuesto', pr, 'Inicio', va); if (pr < -1) { const g = lee(P.slice(0, 200), N + ' va en EUR'); if (g != null || !/Así sale el mes/.test(P)) c('Cómo va el mes', 'Presupuesto', pr, 'su cifra grande', g); }
    c('Cómo va el mes', 'Inicio', va, 'Le queda a cada uno', lee(T.liquidez, 'Entre los dos quedan libres EUR'));
    const h = new RegExp(mes + '(?: en marcha| terminado)? (Falta|Sobra)[a-z]* ' + IMP).exec(T.informes); if (movil) c('Cómo va el mes', 'Inicio', va, 'Meses pasados', h ? (h[1] === 'Falta' ? -1 : 1) * aNum(h[2]) : null);
    if (!movil) { const f = new RegExp(mes + '(?: ›)? en curso((?: (?:[−\\d.]+ €|—))+)').exec(T.anual.slice(T.anual.lastIndexOf('Queda libre'))), v = f && f[1].match(/[−\d.]+ €|—/g).map(x => x === '—' ? 0 : aNum(x.replace(' €', ''))); c('Cómo va el mes', 'Inicio', va, 'Nuestro año', v && v[v.length - 4]); }
    if (va < -1 && /Salen: /.test(I)) mal.push('Pasos del mes dice «Salen» y el mes va en ' + va + ' €'); }
  if (/en negativo por lo adelantado/.test(caso) && /no les? llega/.test(T.liquidez)) mal.push('Le queda a cada uno avisa de que no llega, y es solo lo adelantado, que sigue en la hucha');
  if (/No hay que hacer nada más/.test(I) && /(Qué toca ahora|sin prisa) \S+ (?:de \d+ )?acaba en/.test(I)) mal.push('Inicio dice que no hay que hacer nada más y ofrece mover dinero');
  /* lo que se debe, la hucha y el saldo previsto de cada cuenta */
  const debe = t => { const m = /(\S+) debe (?:a (\S+) )?([\d.,]+) €(?: a ([^\s.]+))?/.exec(t); return m ? m[1] + ' → ' + (m[2] || m[4]) + ' ' + m[3] : 'en paz'; }, d1 = /Mirar lo que nos debemos (.{60})/.exec(I), d2 = /(En paz|\S+ debe a \S+ [\d.,]+ €)/.exec(T.liquidacion);
  if (!d1 || !d2) mal.push('Lo que nos debemos: no encuentro la cifra en ' + (d1 ? 'su pantalla' : 'Inicio')); else if (debe(d1[1]) !== debe(d2[1])) mal.push('Lo que nos debemos: Inicio dice «' + debe(d1[1]) + '» y su pantalla «' + debe(d2[1]) + '»');
  const hu = lee(T.provisiones, movil ? 'En la hucha(?: Apartar dinero)? EUR' : 'Dinero en la hucha EUR'); c('Hucha', 'Hucha', hu, 'Cuentas', lee(T.cuentas, 'Hucha de pagos futuros (?!y huchas)[^€]{0,60}?EUR')); c('Hucha', 'Hucha', hu, 'Inicio', lee(I, 'Hucha EUR guardados para pagos futuros'));
  c('Ahorro', 'Ahorro', lee(T.ahorro, 'Nuestro ahorro EUR'), 'Cuentas', lee(T.cuentas, 'Ahorro de la familia EUR')); c('Ahorro del año', 'Ahorro', lee(T.ahorro, 'En todo \\d+, EUR previstos'), 'Nuestro año', lee(T.anual, 'Ahorro previsto(?: en \\d+)? EUR'));
  c('Ahorro del mes', 'Ahorro', lee(T.ahorro, 'Ahorro de ' + N.toLowerCase() + '[^€]{0,40}(?:[\\d.]+ € previstos )?EUR'), 'Inicio', lee(I, 'Ahorro EUR (?:de|hecho|este)'));
  /* pasar dinero al ahorro: el mes que manda no puede tener otra cifra en la previsión de la hucha */
  const ma = /El mes más justo es (\S+), con (−?[\d.]+) €/.exec(T.provisiones), lb = /El mes que manda (\S+)/.exec(T.provisiones), qd = /En (\S+) de \d+ quedarán (−?[\d.]+) €/.exec(T.provisiones);
  if (!lb || lee(T.provisiones, 'Hoy podemos pasar EUR') == null) mal.push('Pasar al ahorro: no encuentro la cifra en Hucha'); else if (ma && qd && ma[1] === qd[1]) c('Mes que manda', 'La previsión de la hucha', aNum(ma[2]), 'Pasar al ahorro', aNum(qd[2]));
  c('Saldo previsto', 'Le queda a cada uno', lee(T.liquidez, 'Disponible a final de \\S+ EUR'), 'Cuentas', lee(T.cuentas, 'a final de \\S+ EUR')); return mal;
};
prueba('coherencia: las cifras importantes dicen lo mismo en todas las pantallas', async () => {
  const J = [], mal = new Set(), pasos = ['trans', 'ahorro', 'hucha']; for (const [caso, gastos] of [['mes que sobra', []], ['mes en negativo por lo adelantado', [['viajes', 900]]], ['pasados del presupuesto y con adelantado', [['viajes', 500], ['varios', 500]]]])
    for (const [cuando, dia, hechos, antes] of [['día 28', '2027-03-28', []], ['último día', '2027-03-31', []], ['a medias', '2027-03-31', ['trans']], ['todo hecho', '2027-03-31', pasos], ['todo hecho y lo de antes al ahorro', '2027-03-31', pasos, 1]])
      for (const [quien, ancho] of [['ana', 390], ['ana', 1440], ['luis', 390]]) J.push({ caso, gastos, cuando, dia, hechos, antes, quien, ancho });
  await Promise.all([1, 2, 3, 4].map(async () => { let j; while (j = J.shift()) {
    const nube = OneDrive(), x = await aparato({ nube }); for (const [sub, eur] of j.gastos) await gasto(x.p, 'c-' + sub, eur, { subId: sub });
    if (j.hechos.length) { await x.reloj(j.dia, '20:00'); await x.p.evaluate(([antes, hechos]) => { App.mutate(() => { if (antes) App.state.settings.antesFm = { '2027-04': 'ahorro' }; }); App.go('inicio'); App.render(); for (const k of hechos) A['ms-' + k](); }, [j.antes, j.hechos]); } await alDia(x.p); await x.c.close();
    const a = await aparato({ nube, quien: j.quien, dia: j.dia, hora: '20:00', ancho: j.ancho }); for (const m of contradicciones(await pantallas(a.p), { mes: 'Marzo 2027', movil: j.ancho < 700, caso: j.caso })) mal.add(m + ' (' + [j.caso, j.cuando, j.quien, j.ancho].join(', ') + ')'); igual(a.errores, [], 'errores de la página'); await a.c.close(); } }));
  cierto(!mal.size, mal.size + ' contradicciones:\n   ' + [...mal].sort().slice(0, 12).join('\n   '));
});
prueba('coherencia: marcar el fin de mes no cambia la previsión de la hucha ni del ahorro', async () => {
  const { p } = await aparato({ dia: '2027-03-31', hora: '21:00' }), ver = () => p.evaluate(() => FF.forecast12(App.state).rows.slice(1).map(r => [r.hucha, r.ahorrado])), antes = await ver(); for (const k of ['trans', 'ahorro', 'hucha']) await paso(p, k); (await ver()).forEach((x, i) => x.forEach((v, k) => cierto(Math.abs(v - antes[i][k]) < 25, 'el mes ' + (i + 1) + ' pasa de ' + antes[i][k] + ' a ' + v)));   // cambia algo: los pasos apartan 100 € y el presupuesto pide 80, y los intereses empiezan antes
});

prueba('coherencia: cómo acabó el mes pasado, con una deuda personal, dice lo mismo en Inicio, en su detalle, en Presupuesto y en Meses pasados', async () => {
  const { p, errores } = await aparato({ dia: '2027-04-03' }); const libre = await p.evaluate(async () => { const s = App.state, a = s.members[0].id;
    App.mutate(() => { s.subs.push({ id: 'cuota', catId: 'otros', name: 'Cuota del préstamo', kind: 'fijo', need: 'basico', nature: 'ordinaria', aliases: [], liquidable: false, advance: false, active: true, debt: true }); s.debts.push({ id: 'cuota', name: 'Préstamo', ownerId: a, baseBalance: 9000, baseDate: '2026-12-31', fee: 900, endMonth: null, note: '' }); s.settings.debtFromIncome = true; s.settings.debtFromIncomeSet = true;
      Object.keys(s.budget.current).forEach(m => { s.budget.current[m].cuota = 900; }); s.monthPlans = Object.assign({}, s.monthPlans, { '2027-03': Object.assign({}, FF.monthOutlook(s, '2027-03', '2027-03-01').plan, { subs: Object.assign({}, s.budget.current['2027-03']) }) });
      FF.addMovement(s, { id: 'cuota-3', type: 'cuota_deuda', date: '2027-03-07', amount: 900, subId: 'cuota', debtId: 'cuota', personId: a, accountId: 'cc_a', desc: 'Cuota' }, { allowDuplicate: true }); }, null); await App.save(true); return FF.monthLibre(s, '2027-03', U.today()); });
  euros(libre, -110, 'cómo acabó marzo (3600 − 2110 − 600 − 100 − 900)');
  await ir(p, 'inicio'); const t = await p.locator('button.antmes').innerText(); cierto(/Marzo acabó con 110 € de menos/.test(t), 'Inicio: ' + t); await p.locator('button.antmes').tap(); const f = (await p.locator('#modal-root .modal').innerText()).replace(/\s+/g, ' ');
  cierto(/110 € faltaron/.test(f) && /Deudas personales −900 €/.test(f), 'detalle del mes: ' + f); await p.evaluate(() => { App.go('inicio'); }); const T = await pantallas(p); cierto(/Marzo 2027 (?:terminado )?Faltaron 110 €/.test(T.informes), 'Meses pasados: ' + T.informes.slice(0, 500));
  const c = await p.evaluate(() => FF.monthOutlook(App.state, '2027-03', U.today()).causas.map(x => x.name)); cierto(!c.includes('Cuota del préstamo'), 'la cuota prevista sale como lo que más ha cambiado: ' + c.join(', ')); igual(errores, [], 'errores');
});

/* ---------- de la hucha al ahorro ---------- */
prueba('ahorro desde la hucha: la cifra deja su margen y pasarla no deja corto ningún mes', async () => {
  const { p } = await aparato(); const r = await p.evaluate(() => { const S = App.state, o = {}, mas = (s, v) => FF.addMovement(s, { type: 'aportacion', date: U.today(), amount: v, toAccountId: 'hucha', personId: s.members[0].id, origen: 'personal', desc: 'x' }, { allowDuplicate: true });
    const A = FF.huchaLibre(S), min = Math.min(A.hoy, ...FF.forecast12(S, { to: U.addMonths('2027-03', 23) }).rows.map(x => x.hucha)); o.margen = A.margen; o.min = Math.abs(A.min.hucha - min) < 0.01; o.justa = A.libre === Math.max(0, Math.floor(min - A.pend - 120 + 0.005));
    const s = U.clone(S); mas(s, 1000); const B = FF.huchaLibre(s); o.sube = Math.round(B.min.hucha - A.min.hucha); o.libre = B.libre > 0;
    FF.passToSavings(s, B.libre, 'remunerada', U.today()); const C = FF.huchaLibre(s); o.nada = C.libre; o.queda = C.min.hucha >= C.margen - 0.01;
    /* un pago grande a más de un año: la vista de 12 meses no lo ve, pero no puede salir dinero libre */
    const l = U.clone(S); mas(l, 1000); l.provisions.push({ id: 'p_lejos', name: 'Pago lejano', subId: 'seguro', accountId: 'hucha', baseAmount: 20000, indexPct: 0, dueMonth: '2028-08', periodMonths: 240, active: true }); const D = FF.huchaLibre(l); o.lejos = D.libre === 0 && B.libre > 500 && D.min.ym >= '2028-08' && !FF.huchaPrevision(l).falta;
    /* lo pagado con nuestras cuentas y sin recuperar aún se descuenta */
    const q = U.clone(s); FF.addMovement(q, { type: 'aportacion', date: U.today(), amount: 1000, toAccountId: 'hucha', personId: q.members[0].id, origen: 'personal', desc: 'x' }, { allowDuplicate: true }); const e0 = FF.huchaLibre(q); FF.addMovement(q, { type: 'gasto', date: U.today(), amount: 50, subId: 'viajes', personId: q.members[0].id, accountId: 'cc_a', desc: 'Tren' }); const e1 = FF.huchaLibre(q); o.pend = e1.pend - e0.pend; o.baja = e0.libre - e1.libre;
    const sin = U.clone(S); sin.accounts = sin.accounts.filter(a => a.id !== 'hucha'); sin.movements = sin.movements.filter(m => m.toAccountId !== 'hucha' && m.accountId !== 'hucha'); o.sin = FF.huchaLibre(sin); return o; });
  igual(r, { margen: 120, min: true, justa: true, sube: 1000, libre: true, nada: 0, queda: true, lejos: true, pend: 50, baja: 50, sin: null }, 'la cifra');
});
prueba('ahorro desde la hucha: el traspaso, desde donde se apunte, sale de sus partes y no toca el dinero del mes', async () => {
  const { p } = await aparato(); const r = await p.evaluate(() => { const o = {}, ver = s => { const S = FF.monthSummary(s, '2027-03'), P = FF.computePools(s); return [FF.monthLibre(s, '2027-03', U.today()), S.normalizado, S.ahorro, FF.deudaHoy(s, U.today()).net, U.round2(P.hucha.value + P.remunerada.value)]; };
    const suma = s => { const T = U.sum(s.provisions, x => FF.provTagged(s, x)), v = FF.computePools(s).hucha.value, ps = FF.provisionStatus(s, '2027-03', U.today()); return T <= v + 0.01 && Math.abs(U.sum(ps.list, x => x.reserved) + ps.unallocated - v) < 0.02; };
    const s = U.clone(App.state), a = ver(s), h0 = FF.computePools(s).hucha.value; const m = FF.passToSavings(s, 400, 'remunerada', U.today()); o.igual = ver(s).every((v, i) => Math.abs(v - a[i]) < 0.01); o.sale = U.round2(h0 - FF.computePools(s).hucha.value); o.suma = suma(s); o.limpio = FF.auditState(s).length; o.mes = FF.huchaContrib(s, null, '2027-03').ahorro;
    FF.updateMovement(s, m.id, { amount: 450 }); o.cambiado = suma(s) && U.sum(Object.values(s.movements.find(x => x.id === m.id).reparto), x => x) <= 450.01; FF.deleteMovement(s, m.id); o.borrado = ver(s).every((v, i) => Math.abs(v - a[i]) < 0.01) && suma(s);
    const t = U.clone(App.state), M = FF.planMove(t, { from: 'hucha', to: 'cartera', amount: 400 }); o.avisa = /conviene/.test(M.warn); M.movs.forEach(x => FF.addMovement(t, x, { allowDuplicate: true })); o.mover = t.movements.slice(-1)[0].aAhorro === true && suma(t);
    o.tope = [[99999, U.today()], [0, U.today()], [10, '2027-04-10']].map(([v, d]) => { try { FF.passToSavings(U.clone(App.state), v, 'remunerada', d); return 'pasa'; } catch (e) { return 'no'; } }); return o; });
  igual(r, { igual: true, sale: 400, suma: true, limpio: 0, mes: 400, cambiado: true, borrado: true, avisa: true, mover: true, tope: ['no', 'no', 'no'] }, 'el traspaso');
});
prueba('ahorro desde la hucha: si es más de lo que conviene avisa, pide confirmarlo y se puede deshacer', async () => {
  for (const ancho of [390, 1440]) { const { p, errores } = await aparato({ ancho }); const n = () => p.evaluate(() => App.state.movements.length), h = () => p.evaluate(() => FF.computePools(App.state).hucha.value); await ir(p, 'provisiones'); const n0 = await n(), h0 = await h(), libre = await p.evaluate(() => FF.huchaLibre(App.state).libre);
    cierto(await p.locator('.hlb').isVisible(), 'la cifra se ve'); euros(aNum(/([\d.]+) €/.exec(await p.innerText('.hlb'))[1]), libre, 'dice la de la app'); cierto(!/seis meses/i.test(await p.innerText('#view')), 'ya no hay revisión cada seis meses');
    await p.click('.hlib [data-act=rev-pass]'); await p.fill('#modal-root [name=a]', String(libre + 50)); cierto(await p.locator('[data-w=revmas]').isVisible(), 'avisa'); const ok = p.locator('#modal-root button', { hasText: 'Pasar al ahorro' }); await ok.click(); await p.waitForTimeout(80); igual(await n(), n0, 'sin confirmar no pasa');
    await p.check('#modal-root [name=ok]'); await ok.click(); await p.waitForTimeout(150); euros(h0 - await h(), libre + 50, 'pasa lo elegido'); await p.locator('.toast button', { hasText: 'Deshacer' }).click(); await p.waitForTimeout(150); euros(await h(), h0, 'se deshace'); igual(errores || [], [], 'errores'); }
});
prueba('ahorro desde la hucha: un solo aviso al año, a finales de noviembre y con los recibos pagados', async () => {
  const { p } = await aparato(); const r = await p.evaluate(() => { const s = U.clone(App.state), hay = (ym, d) => FF.monthTasks(s, ym, d).tasks.some(t => t.key === 'hucha-ahorro'), o = {};
    o.otros = U.monthRange('2027-04', '2028-02').filter(m => m !== '2027-11' && (hay(m, m + '-28') || FF.monthTasks(s, m, m + '-28').tasks.some(t => /seis meses/.test(t.title + t.detail)))); o.dias = ['05', '19', '20', '30'].map(d => hay('2027-11', '2027-11-' + d));
    s.provisions.push({ id: 'p_luz', kind: 'recibo', name: 'Luz', subId: 'internet2', accountId: 'hucha', baseAmount: 100, indexPct: 0, dueMonth: '2027-11', periodMonths: 2, active: true }); s.subs.push({ id: 'internet2', catId: 'vivienda', name: 'Luz', kind: 'fijo', nature: 'provisionable', aliases: [], liquidable: true, active: true });
    o.sinRecibo = [hay('2027-11', '2027-11-22'), hay('2027-11', '2027-11-28')]; s.movements.push({ id: 'luz', type: 'gasto', date: '2027-11-18', month: '2027-11', amount: 100, subId: 'internet2', accountId: 'hucha', personId: s.members[0].id, desc: 'Luz' }); o.pagado = hay('2027-11', '2027-11-22'); return o; });
  igual(r, { otros: [], dias: [false, false, true, true], sinRecibo: [false, true], pagado: true }, 'cuándo avisa');
});

/* ---------- cierre ---------- */
prueba('cierre: el orden de los pasos no cambia el resultado', async () => {
  for (const orden of [['trans', 'ahorro', 'hucha'], ['trans', 'hucha', 'ahorro'], ['ahorro', 'trans', 'hucha'], ['ahorro', 'hucha', 'trans'], ['hucha', 'trans', 'ahorro'], ['hucha', 'ahorro', 'trans']]) {
    const { p, c } = await aparato({ dia: '2027-03-31', hora: '21:00' }); for (const k of orden) await paso(p, k); const q = orden.join(', ');
    euros(await hucha(p), 1490, 'hucha con el orden ' + q);
    euros(await p.evaluate(() => FF.sobrantePendiente(App.state, '2027-04', U.today()).amount), 0, 'sobrante sin decidir con el orden ' + q);
    const l = await p.evaluate(() => App.state.movements.filter(m => m.month === '2027-04').map(m => [m.type, m.amount]).sort((x, y) => x[1] - y[1]));
    igual(l, [['aportacion', 100], ['aportacion', 200], ['liquidacion', 245], ['aportacion', 400], ['aportacion', 790]], 'lo apuntado con el orden ' + q); await c.close();
  }
});
prueba('cierre: el botón «Hecho todo» apunta los tres pasos', async () => {
  const { p } = await aparato({ dia: '2027-03-31', hora: '21:00' }); await ir(p, 'inicio');
  await p.locator('[data-act=ms-all] >> visible=true').first().click(); await p.locator('#modal-root .btn.primary').click(); await p.waitForTimeout(200);
  euros(await hucha(p), 1490, 'hucha'); cierto(await p.evaluate(() => FF.monthStart(App.state, '2027-04').allDone), 'los tres pasos quedan hechos');
});
const pasos = (p, ym = '2027-04') => p.evaluate(ym => App.state.movements.filter(m => m.month === ym && m.type !== 'gasto').map(m => [m.type, m.amount, m.personId]).sort((x, y) => x[1] - y[1]), ym);
const PASOS = p => p.evaluate(() => { const [a, b] = App.state.members.map(m => m.id); return [['aportacion', 100, b], ['aportacion', 200, b], ['liquidacion', 245, a], ['aportacion', 400, b], ['aportacion', 790, b]]; });
prueba('fin de mes: antes del último día no hay nada que marcar, y se puede adelantar a propósito', async () => {
  const { p } = await aparato({ dia: '2027-03-28' }); await ir(p, 'inicio'); cierto(/todavía no hay que mover nada/.test(await p.innerText('.fm')), 'lo dice'); igual(await p.locator('[data-act^=ms-]').count(), 0, 'botones');
  await p.locator('.fm summary').click(); await p.locator('[data-act=fm-ya]').click(); igual(await p.locator('.fm .btn[data-act^=ms-]').count(), 3, 'botones al adelantarlo');
});
prueba('fin de mes: se marca uno a uno, a medias y otro día, con las mismas cifras', async () => {
  const { p } = await aparato({ dia: '2027-03-31', hora: '21:00' }); await ir(p, 'inicio'); const t = await p.innerText('.fm'); cierto(/3 transferencias/.test(t) && /245,00/.test(t) && /600,00/.test(t) && /890,00/.test(t), 'los tres importes: ' + t);
  await p.locator('.fm [data-act=ms-trans]').click(); cierto(/quedan 2 transferencias/.test(await p.innerText('.fm')), 'quedan dos');
  await p.clock.setFixedTime(new Date('2027-04-03T10:00:00+02:00')); await p.evaluate(() => { App.ym = '2027-04'; App.render(); });
  await p.locator('.fm [data-act=ms-hucha]').click(); await p.locator('.fm [data-act=ms-ahorro]').click(); const f = await p.innerText('.fm'); cierto(/Fin de mes hecho/.test(f) && /Marzo se cerrará solo el día 5/.test(f), 'hecho: ' + f);
  igual(await pasos(p), await PASOS(p), 'lo apuntado'); euros(await hucha(p), 1490, 'hucha');
});
prueba('fin de mes: deshacer y volver a marcar lo deja igual', async () => {
  const { p } = await aparato({ dia: '2027-04-02' }); await ir(p, 'inicio'); for (const k of ['ms-trans', 'ms-ahorro', 'ms-hucha']) await p.locator('.fm .btn[data-act=' + k + ']').click();
  for (const k of ['hucha', 'trans', 'ahorro']) { await p.evaluate(k => { document.querySelectorAll('.fm details').forEach(d => { d.open = true; }); document.querySelector('.fm [data-act=fm-undo][data-k=' + k + ']').click(); }, k); await p.locator('#modal-root .btn.primary').click(); await p.waitForTimeout(80);
    cierto(/queda 1 transferencia/.test(await p.innerText('.fm')), 'vuelve a quedar ' + k); await p.locator('.fm .btn[data-act=ms-' + k + ']').click(); igual(await pasos(p), await PASOS(p), 'tras rehacer ' + k); }
});
prueba('fin de mes: cada persona marca lo suyo, y los dos a la vez no lo duplican', async () => {
  const nube = OneDrive(), a = await aparato({ nube, dia: '2027-03-31', hora: '21:00' }), b = await aparato({ nube, quien: 'luis', dia: '2027-03-31', hora: '21:00' }); await ir(a.p, 'inicio'); await ir(b.p, 'inicio');
  cierto(await b.p.evaluate(() => Role.user()), 'Luis entra por la carpeta compartida'); igual(await b.p.locator('.fm .btn[data-act^=ms-]').evaluateAll(l => l.map(x => x.dataset.act)), ['ms-ahorro', 'ms-hucha'], 'botones de Luis'); cierto(/^Te toca a ti/m.test(await b.p.innerText('.fm')), 'lo suyo primero');
  await b.p.evaluate(() => A['ms-trans']()); igual(await pasos(b.p), [], 'Luis no puede marcar la transferencia de Ana');
  await a.p.locator('[data-act=ms-all]').click(); await a.p.locator('#modal-root .btn.primary').click(); await b.p.locator('.fm .btn[data-act=ms-hucha]').click(); await b.p.locator('.fm .btn[data-act=ms-ahorro]').click();
  for (const x of [a, b, a, b]) await alDia(x.p); for (const x of [a, b]) { igual(await pasos(x.p), await PASOS(x.p), 'lo apuntado, una vez'); euros(await hucha(x.p), 1490, 'hucha'); }
});
prueba('fin de mes: un gasto apuntado tarde no descuadra nada ni repite la transferencia', async () => {
  const { p } = await aparato({ dia: '2027-03-31', hora: '21:00' }); await ir(p, 'inicio'); await p.locator('.fm [data-act=ms-trans]').click(); await gasto(p, 'tarde', 40); const t = await p.innerText('.fm'); cierto(/850,00/.test(t), 'la hucha baja lo gastado: ' + t);
  await p.evaluate(() => A['ms-trans']()); igual(await p.evaluate(() => App.state.movements.filter(m => m.type === 'liquidacion').map(m => m.amount)), [245], 'una transferencia'); await p.locator('.fm [data-act=ms-hucha]').click(); await p.locator('.fm [data-act=ms-ahorro]').click(); euros(await hucha(p), 1450, 'hucha'); cierto(/Fin de mes hecho/.test(await p.innerText('.fm')), 'hecho');
});
/* lo que se debe de antes, al ahorro de quien lo puso. deuda > 0: Luis debe a Ana. alquiler: gasto de abril ya pagado por Ana, para que la transferencia vaya al revés */
const conDeuda = (p, deuda, { alquiler = 0, guarda = 1, debeHucha = 0 } = {}) => p.evaluate(([deuda, alquiler, guarda, debeHucha]) => {
  const st = App.state, [a, b] = st.members.map(m => m.id); App.mutate(() => {
    st.accounts.forEach(x => { if (x.type === 'corriente') x.track = { date: '2026-12-31', balance: 9000 }; }); if (!guarda) st.recurring.filter(r => FF.SAV_IDS.includes(r.id)).forEach(r => { r.personId = a; });
    const add = m => FF.addMovement(st, m, { allowDuplicate: true }); if (alquiler) add({ type: 'gasto', date: '2027-03-30', month: '2027-04', subId: 'supermercado', amount: alquiler, personId: a, accountId: 'cc_a', desc: 'Adelantado' });
    if (debeHucha) add({ type: 'transferencia', date: '2027-03-20', month: '2027-03', accountId: 'hucha', toAccountId: 'cc_a', amount: debeHucha, defer: true, desc: 'La hucha debe a Ana' });
    const x = U.round2(deuda - FF.monthTransfer(st, '2027-04').prevNet); if (Math.abs(x) >= 0.01) add({ type: 'liquidacion', date: '2027-03-01', month: '2027-03', amount: Math.abs(x), fromMember: x > 0 ? a : b, toMember: x > 0 ? b : a, personId: x > 0 ? a : b, desc: 'Ajuste' });
  }, null); App.render(); return FF.monthTransfer(st, '2027-04').prevNet; }, [deuda, alquiler, guarda, debeHucha]);
const fotoFin = p => p.evaluate(() => { const st = App.state, [a, b] = st.members.map(m => m.id), P = FF.computePools(st, U.today()), cc = id => FF.ccBalance(st, FF.account(st, id)).value, r = U.round2; const T = FF.monthTransfer(st, '2027-04');
  return { ana: cc('cc_a'), luis: cc('cc_b'), deAna: r(P.remunerada.owners[a] || 0), deLuis: r(P.remunerada.owners[b] || 0), cartera: r(P.cartera.value), hucha: r(P.hucha.value), debe: T.prevNet, falta: T.pending, ahorro: FF.monthSummary(st, '2027-04').ahorro, sobra: FF.monthSummary(st, '2027-03').consumo, n: st.movements.length, avisos: FF.auditState(st, ['2027-03', '2027-04'], U.today()).length }; });
const elegir = (p, v) => p.evaluate(v => A[v ? 'tr-antes' : 'tr-prev']({ dataset: { m: '2027-04', v }, checked: false }), v);
prueba('lo de antes al ahorro: en todos los casos se salda, es solo de quien lo puso y cada paso mueve lo que dice', async () => {
  const casos = []; for (const deuda of [705, 100, 245, -100, -705]) for (const mas of [{}, { alquiler: 1600 }, { guarda: 0 }, { guarda: 0, alquiler: 3000 }, { debeHucha: 60 }]) casos.push([deuda, mas]);
  await Promise.all([0, 1, 2, 3].map(async i => { for (const [deuda, mas] of casos.filter((x, j) => j % 4 === i)) { const q = JSON.stringify([deuda, mas]); const { p, c } = await aparato({ dia: '2027-03-31', hora: '21:00' }); euros(await conDeuda(p, deuda, mas), deuda, 'deuda ' + q); await ir(p, 'inicio');
    const todos = async orden => { for (const k of orden) await p.evaluate(k => A['ms-' + k](), k); }, vuelta = await p.evaluate(() => JSON.stringify(App.state)), volver = () => p.evaluate(s => { App.state = JSON.parse(s); App.render(); }, vuelta);
    await todos(['trans', 'ahorro', 'hucha']); const base = await fotoFin(p); let otro;
    for (const orden of [['trans', 'ahorro', 'hucha'], ['ahorro', 'hucha', 'trans']]) { await volver(); await elegir(p, 'ahorro'); const pasos = await p.evaluate(() => App._msSteps.map(x => x.amount)); cierto(pasos.length <= 3, 'como mucho tres movimientos ' + q);
      for (const k of orden) { const x = await p.evaluate(k => { const x = App._msSteps.find(y => y.act === 'ms-' + k); return x && { amount: x.amount, ana: x.who === App.state.members[0].id, entre: / → (Ana|Luis)$/.test(x.to), partes: Object.values(x.partes || {}) }; }, k); if (!x) continue; const u = await fotoFin(p); await p.evaluate(k => A['ms-' + k](), k); const v = await fotoFin(p);
        const sale = x.ana ? 'ana' : 'luis', entra = x.ana ? 'luis' : 'ana'; if (k !== 'hucha' && !mas.debeHucha) { euros(u[sale] - v[sale], x.amount, 'sale de quien lo hace, ' + k + ' ' + q); euros(v[entra] - u[entra], x.entre ? x.amount : 0, 'llega al otro, ' + k + ' ' + q); }
        if (!x.entre && k !== 'hucha') { euros(v.deAna + v.deLuis + v.cartera - u.deAna - u.deLuis - u.cartera, x.amount, 'entra en el ahorro, ' + k + ' ' + q); euros(x.partes.reduce((s, y) => s + y, 0), x.amount, 'las partes suman ' + q); } }
      const f = await fotoFin(p), d = Math.abs(deuda); euros(f.debe, 0, 'saldado ' + q); euros(f.falta, base.falta, 'transferencia ' + q); euros(f.deAna - base.deAna, deuda > 0 ? d : 0, 'ahorro de Ana ' + q); euros(f.deLuis - base.deLuis, deuda < 0 ? d : 0, 'ahorro de Luis ' + q);
      euros(f.ana - base.ana, deuda < 0 ? -d : 0, 'cuenta de Ana ' + q); euros(f.luis - base.luis, deuda > 0 ? -d : 0, 'cuenta de Luis ' + q); for (const k of ['cartera', 'hucha', 'ahorro', 'sobra', 'avisos']) euros(f[k], base[k], k + ' ' + q); cierto(/Fin de mes hecho/.test(await p.innerText('.fm')), 'hecho ' + q); if (otro) igual({ ...f, n: 0 }, { ...otro, n: 0 }, 'el orden no cambia nada ' + q); otro = f; }
    await c.close(); } }));
});
prueba('lo de antes al ahorro: se elige con un toque, los dos ven lo mismo y nada se duplica', async () => {
  const nube = OneDrive(), a = await aparato({ nube, dia: '2027-03-31', hora: '21:00' }), b = await aparato({ nube, quien: 'luis', dia: '2027-03-31', hora: '21:00' }); await conDeuda(a.p, 705); await alDia(a.p); await alDia(b.p); await ir(a.p, 'inicio'); await ir(b.p, 'inicio');
  await a.p.locator('.fma input').click(); const t = (await a.p.innerText('.fm')).replace(/\s+/g, ' '); cierto(/3 transferencias/.test(t) && /Ana → ahorro 245,00/.test(t) && /Luis → ahorro 1\.?060,00/.test(t) && /De Ana 760,00 € De Luis 300,00/.test(t), 'importes y de quién son: ' + t);
  await alDia(a.p); await alDia(b.p); cierto(/1\.?060,00/.test(await b.p.innerText('.fm')), 'Luis ve el mismo importe'); igual(await b.p.locator('.fmo button[aria-pressed=true]').innerText(), 'A su ahorro', 'y lo elegido');
  igual(await b.p.locator('.fm .btn[data-act^=ms-]').evaluateAll(l => l.map(x => x.dataset.act)), ['ms-ahorro', 'ms-hucha'], 'botones de Luis'); await b.p.locator('.fm .btn[data-act=ms-ahorro]').click(); await b.p.locator('.fm .btn[data-act=ms-hucha]').click();
  await a.p.locator('[data-act=ms-all]').click(); await a.p.locator('#modal-root .btn.primary').click(); for (const x of [a, b, a, b]) await alDia(x.p);
  for (const x of [a, b]) { igual(await x.p.evaluate(() => App.state.movements.filter(m => m.antesFm).map(m => [m.type, m.amount]).sort((x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : 1))), [['liquidacion', 245], ['transferencia', 245], ['liquidacion', 460], ['transferencia', 460]], 'una vez'); const f = await fotoFin(x.p); euros(f.debe, 0, 'saldado'); euros(f.ahorro, 600, 'ahorro del mes'); euros(f.hucha, 1490, 'hucha'); }
});
prueba('lo de antes al ahorro: «Deshacer» y desmarcar lo dejan todo como estaba', async () => {
  for (const deuda of [705, 100, -100]) { const { p, c } = await aparato({ dia: '2027-04-02' }); await conDeuda(p, deuda); await ir(p, 'inicio'); const mov = () => p.evaluate(() => JSON.stringify(App.state.movements)), t0 = await p.innerText('.fm'), m0 = await mov(); await p.locator('.fma input').click(); const t1 = await p.innerText('.fm');
    for (const orden of [['trans', 'ahorro'], ['ahorro', 'trans']]) { for (const k of orden) await p.locator('.fm .btn[data-act=ms-' + k + ']').click(); for (const k of orden) { await p.locator('.fm [data-act=fm-undo][data-k=' + k + ']').click(); await p.locator('#modal-root .btn.primary').click(); await p.waitForTimeout(60); } igual(await mov(), m0, 'apuntes ' + deuda); igual(await p.innerText('.fm'), t1, 'tarjeta ' + deuda); }
    await p.locator('.fma input').click(); igual(await p.innerText('.fm'), t0, 'sin marcar ' + deuda); await p.locator('.fma input').click(); await p.locator('.fm .btn[data-act=ms-ahorro]').click(); cierto(await p.locator('.fma input').isDisabled(), 'con el ahorro ya hecho no se cambia a medias'); await c.close(); }
});
prueba('cierre: solo se cierra cuando toca y no cambia ninguna cifra', async () => {
  const { p } = await aparato({ nube: OneDrive(), dia: '2027-03-31', hora: '21:00' }); cierto(await p.evaluate(() => { try { FF.closeMonth(U.clone(App.state), '2027-03'); return false; } catch (e) { return true; } }), 'no deja cerrar un mes que no ha acabado');
  for (const k of ['ahorro', 'hucha', 'trans']) await paso(p, k); await p.evaluate(() => App.flush());
  const cifras = () => p.evaluate(() => { const s = FF.monthSummary(App.state, '2027-03'); return [s.ingresos, s.consumo, s.ahorro, s.reservas, FF.runningBalance(App.state, '2027-03', '2027-03').rows, FF.computePools(App.state, '2027-04-06').hucha.value]; });
  igual(await p.evaluate(() => FF.autoCloseCandidates(App.state, '2027-04-04')), [], 'antes del día 5'); const antes = await cifras();
  await p.clock.setFixedTime(new Date('2027-04-06T10:00:00+02:00')); await p.evaluate(() => App.render()); await p.waitForFunction(() => FF.isClosed(App.state, '2027-03'));
  igual(await cifras(), antes, 'cifras de marzo antes y después de cerrar');
  cierto(await p.evaluate(() => { try { FF.updateMovement(App.state, 'inv39', { amount: 1 }); return false; } catch (e) { return true; } }), 'un apunte de un mes terminado no se puede cambiar');
});
prueba('cierre: si falta decidir el sobrante, el mes no se cierra solo', async () => {
  const { p } = await aparato({ dia: '2027-04-06' }); await p.waitForTimeout(400);
  cierto(!await p.evaluate(() => FF.isClosed(App.state, '2027-03')), 'marzo sigue abierto');
});

/* ---------- hucha ---------- */
prueba('hucha: no se toca si no se dice', async () => {
  const { p } = await aparato(); await gasto(p, 'seg', 360, { subId: 'seguro', desc: 'Seguro del coche' });
  euros(await hucha(p), 600, 'hucha tras pagar el seguro con la cuenta'); cierto(!await p.evaluate(() => App.state.movements.find(m => m.id === 'seg').coveredBy), 'el gasto no queda cubierto');
  await p.clock.setFixedTime(new Date('2027-03-31T21:00:00+02:00')); euros(await p.evaluate(() => FF.sobrantePendiente(App.state, '2027-04', U.today()).amount), 430, 'sobrante (790 − 360)');
});
prueba('hucha: cubrir un gasto lo descuenta una vez, y borrar y deshacer lo deja igual', async () => {
  const { p } = await aparato(); await gasto(p, 'seg', 360, { subId: 'seguro', desc: 'Seguro del coche' });
  await p.evaluate(() => { App.mutate(() => FF.coverWithHucha(App.state, ['seg'], U.today())); }); euros(await hucha(p), 240, 'hucha tras cubrir 360 €');
  igual(await p.evaluate(() => FF.auditState(App.state, ['2027-03'], U.today()).map(x => x.text)), [], 'descuadres'); await ir(p, 'movimientos');
  await p.evaluate(() => A['mov-del']({ dataset: { id: 'seg' } })); await p.locator('#modal-root .btn.danger, #modal-root .btn.primary').first().click(); await p.waitForTimeout(150);
  cierto(!await tiene(p, 'seg'), 'borrado'); euros(await hucha(p), 600, 'hucha tras borrar el gasto');
  await p.locator('#toasts >> text=Deshacer').click(); await p.waitForTimeout(150); cierto(await tiene(p, 'seg'), 'vuelve con «Deshacer»'); euros(await hucha(p), 240, 'hucha tras deshacer');
});

/* ---------- sincronización ---------- */
const dos = async () => { const nube = OneDrive(); const a = await aparato({ nube }), b = await aparato({ nube, quien: 'luis' }); return { nube, a, b }; };
prueba('sincronización: lo apuntado a la vez en dos aparatos se junta', async () => {
  const { nube, a, b } = await dos(); await gasto(a.p, 'g-ana', 11); await gasto(b.p, 'g-luis', 12);
  await Promise.all([alDia(a.p), alDia(b.p)]); await alDia(a.p); await alDia(b.p);
  for (const id of ['g-ana', 'g-luis']) cierto(await tiene(a.p, id) && await tiene(b.p, id) && enNube(nube, id), id + ' está en los dos y en OneDrive');
});
prueba('sincronización: dos ventanas en el mismo aparato no se borran nada', async () => {
  const nube = OneDrive(), a = await aparato({ nube }), v2 = await a.ventana(); await v2.waitForFunction(() => App.state && Sync.st === 'ok');
  await gasto(a.p, 'g-v1', 21); await alDia(a.p); await alDia(v2); cierto(enNube(nube, 'g-v1'), 'sigue tras ponerse al día la segunda');
  await gasto(v2, 'g-v2', 22); await alDia(v2); await alDia(a.p); for (const id of ['g-v1', 'g-v2']) cierto(enNube(nube, id) && await tiene(a.p, id) && await tiene(v2, id), id + ' sigue en todas partes');
});
prueba('sincronización: lo apuntado mientras se sube no se pierde', async () => {
  const { nube, a, b } = await dos(); await gasto(b.p, 'g-otro', 31); await alDia(b.p); await gasto(a.p, 'g-antes', 32);
  let suelta; const puerta = new Promise(r => { suelta = r; }); let subiendo = false; a.retraso = async m => { if (m === 'PUT') { subiendo = true; await puerta; } };
  const run = a.p.evaluate(async () => { clearTimeout(Sync.timer); await Sync.run(); }); await espera(() => subiendo, 'empezar a subir'); await gasto(a.p, 'g-durante', 33); suelta(); await run; a.retraso = null; await alDia(a.p);
  for (const id of ['g-otro', 'g-antes', 'g-durante']) cierto(await tiene(a.p, id) && enNube(nube, id), id + ' está aquí y en OneDrive');
});
prueba('sincronización: confirmar una ventana cuando acaban de llegar cambios sí apunta', async () => {
  const nube = OneDrive(), a = await aparato({ nube, dia: '2027-03-31', hora: '21:00' }), b = await aparato({ nube, quien: 'luis', dia: '2027-03-31', hora: '21:00' });
  await a.p.evaluate(() => App.setMonth('2027-04')); await ir(a.p, 'liquidacion'); await a.p.evaluate(() => A['tr-reg']({ dataset: { m: '2027-04', ym: '2027-04' } })); await a.p.waitForSelector('#modal-root .modal');
  await gasto(b.p, 'g-llega', 41); await alDia(b.p); await a.p.evaluate(() => Sync.run()); cierto(await tiene(a.p, 'g-llega'), 'han llegado los cambios');
  await a.p.locator('#modal-root button[type=submit]').click(); await a.p.waitForTimeout(200);
  cierto(await a.p.evaluate(() => App.state.movements.some(m => m.type === 'liquidacion' && m.month === '2027-04')), 'la transferencia queda apuntada'); await alDia(a.p); cierto(nube.leer('datos.json').movements.some(m => m.type === 'liquidacion'), 'y en OneDrive');
});
prueba('sincronización: no se borra el gasto que se está escribiendo', async () => {
  const { a, b } = await dos(); await ir(a.p, 'registro'); await a.p.fill('#view [name=amount]', '23,40'); await a.p.evaluate(() => document.activeElement.blur());
  await gasto(b.p, 'g-entra', 51); await alDia(b.p); await a.p.evaluate(() => Sync.run()); await a.p.waitForTimeout(100); cierto(await tiene(a.p, 'g-entra'), 'han llegado los cambios');
  igual(await a.p.inputValue('#view [name=amount]'), '23,40', 'importe a medio escribir');
});
prueba('sincronización: sin conexión se guarda aquí y se sube después', async () => {
  const nube = OneDrive(), a = await aparato({ nube }); a.sinRed = true; await gasto(a.p, 'g-metro', 61); await a.p.evaluate(() => Sync.run()); cierto(!enNube(nube, 'g-metro'), 'aún no está en OneDrive');
  await a.p.reload(); await a.p.waitForFunction(() => App.state); cierto(await tiene(a.p, 'g-metro'), 'sigue al cerrar y abrir'); a.sinRed = false; await alDia(a.p); cierto(enNube(nube, 'g-metro'), 'se sube al volver la conexión');
});
prueba('sincronización: el mismo pago fijo apuntado en los dos queda una vez', async () => {
  const { nube, a, b } = await dos(); for (const [x, id] of [[a, 'alq-1'], [b, 'alq-2']]) await gasto(x.p, id, 1000, { subId: 'alquiler', month: '2027-04', recurringId: 'rec_alq', desc: 'Alquiler' });
  await alDia(a.p); await alDia(b.p); await alDia(a.p); igual(nube.leer('datos.json').movements.filter(m => m.recurringId === 'rec_alq' && m.month === '2027-04').length, 1, 'alquileres de abril');
});
prueba('sincronización: un archivo dañado en OneDrive no estropea lo del aparato', async () => {
  const nube = OneDrive(), a = await aparato({ nube }), n = await a.p.evaluate(() => App.state.movements.length); nube.poner('datos.json', '{"version":1,"movements":"roto"}'); igual(await a.p.evaluate(() => Sync.run()), false, 'no da por buena la sincronización');
  igual(await a.p.evaluate(() => App.state.movements.length), n, 'apuntes en el aparato'); igual(nube.leer('datos.json').movements, 'roto', 'tampoco pisa lo de OneDrive a ciegas');
});

/* ---------- copias en OneDrive ---------- */
const COPIA = 'Copias/copia-2027-03.json';
const conCopia = (nube, n = COPIA) => espera(() => !!nube.leer(n), 'guardar la copia ' + n);
prueba('copias: se guarda una al mes, sola, y se puede abrir', async () => {
  const nube = OneDrive(), a = await aparato({ nube }); await conCopia(nube); const c = nube.leer(COPIA); igual(c.data, nube.leer('datos.json'), 'contenido de la copia');
  const v = nube.D.archivos['Finanzas familiares/' + COPIA].v; await gasto(a.p, 'g-1', 5); await alDia(a.p); await a.p.reload(); await a.p.waitForFunction(() => App.state && Sync.st === 'ok'); await a.p.waitForTimeout(200);
  igual(nube.D.archivos['Finanzas familiares/' + COPIA].v, v, 'la copia del mes no se reescribe');
  await a.p.clock.setFixedTime(new Date('2027-04-01T09:00:00+02:00')); await alDia(a.p); await conCopia(nube, 'Copias/copia-2027-04.json'); cierto(nube.leer('Copias/copia-2027-04.json').data.movements.some(m => m.id === 'g-1'), 'la de abril lleva lo nuevo'); cierto(nube.leer(COPIA), 'la de marzo sigue');
});
prueba('copias: dos aparatos a la vez no se pisan', async () => {
  const nube = OneDrive(); const x = await aparato({ nube, dia: '2027-02-27', limpio: true }); nube.poner('datos.json', await x.p.evaluate(s => FF.migrate(s), await inventar(x.p))); await x.c.close();
  const llegan = []; const abre = async quien => { const ap = await aparato({ nube, quien, limpio: true }); llegan.push(ap); return ap; }; await Promise.all([abre('ana'), abre('luis'), abre('luis')]);
  await conCopia(nube); await espera(async () => (await Promise.all(llegan.map(a => a.p.evaluate(() => FFCopias.hecha())))).every(Boolean), 'los tres saben que ya está'); igual(nube.D.archivos['Finanzas familiares/' + COPIA].v > 0 && nube.peticiones.filter(q => /^DELETE/.test(q)).length, 0, 'nada borrado');
  // y con los dos subiendo justo a la vez: vale la primera
  const n2 = OneDrive(), a = await aparato({ nube: n2 }); await conCopia(n2); const c0 = JSON.stringify(n2.leer(COPIA)); const r = n2.atender('PUT', 'https://graph.microsoft.com/v1.0/drives/disco-inventado/items/carpeta-inventada:/Copias/copia-2027-03.json:/content?@microsoft.graph.conflictBehavior=fail', { authorization: 'Bearer tok-luis' }, '{}'); igual(r.status, 409, 'la segunda se rechaza'); igual(JSON.stringify(n2.leer(COPIA)), c0, 'queda la primera');
  cierto(n2.peticiones.filter(q => /^PUT .*Copias/.test(q)).every(q => /conflictBehavior=fail/.test(q)), 'siempre se pide no pisar'); await a.c.close();
});
prueba('copias: si falla, los datos se sincronizan igual y se reintenta', async () => {
  const nube = OneDrive(); nube.fallar = (m, ruta) => /Copias|children/.test(ruta) ? 403 : 0; const a = await aparato({ nube }); await gasto(a.p, 'g-si', 7); await alDia(a.p);
  cierto(enNube(nube, 'g-si'), 'el gasto está en OneDrive'); igual(await a.p.evaluate(() => Sync.st), 'ok', 'estado'); cierto(!nube.leer(COPIA), 'sin copia'); cierto(/no se ha podido/.test(await a.p.evaluate(() => FFCopias.texto())), 'Ajustes lo dice');
  await a.p.clock.setFixedTime(new Date('2027-03-28T12:00:00+02:00')); await alDia(a.p); await a.p.waitForSelector('#toasts >> text=La copia mensual en OneDrive no se puede guardar');
  nube.fallar = null; await a.p.clock.setFixedTime(new Date('2027-03-28T12:11:00+02:00')); await alDia(a.p); await conCopia(nube); await espera(() => a.p.evaluate(() => FFCopias.hecha()), 'darla por hecha');
});
prueba('copias: una copia dañada se rehace y nunca se puede recuperar', async () => {
  const nube = OneDrive(); nube.D.carpetas['Finanzas familiares/Copias'] = 1; nube.poner(COPIA, '{"a medio'); nube.poner('Copias/copia-2027-01.json', '{"data":{"version":1}}'); const a = await aparato({ nube });
  await espera(() => { const t = nube.D.archivos['Finanzas familiares/' + COPIA].texto; return t.length > 1000 && JSON.parse(t).data.movements.length; }, 'rehacer la copia');
  await a.p.evaluate(() => A['copia-abrir']({ dataset: { n: 'copia-2027-01.json' } })); await a.p.waitForSelector('#toasts >> text=no se puede usar'); cierto(!await a.p.$('#modal-root .modal'), 'no ofrece recuperarla');
});
prueba('copias: recuperar la de OneDrive deja todo como estaba, en los dos aparatos', async () => {
  const { nube, a, b } = await dos(); await conCopia(nube); const antes = nube.leer(COPIA).data;
  await a.p.evaluate(async () => { App.state.movements = App.state.movements.filter(m => m.type !== 'gasto'); App.state.provisions = []; await App.save(true); }); await gasto(a.p, 'g-malo', 9999); await alDia(a.p); await alDia(b.p); igual(await b.p.evaluate(() => App.state.provisions.length), 0, 'el destrozo ha llegado al otro');
  await ir(a.p, 'ajustes'); await a.p.locator('[data-act=snap-list]').click(); await a.p.locator('#copias-od [data-act=copia-abrir]').click(); await a.p.waitForSelector('text=La copia está bien');
  await a.p.locator('#modal-root .btn.primary').click(); await a.p.waitForTimeout(100); cierto(await tiene(a.p, 'g-malo'), '«Dejarlo como está» no cambia nada');
  await a.p.evaluate(() => A['snap-list']()); await a.p.locator('#copias-od [data-act=copia-abrir]').click(); await a.p.locator('#modal-root .btn.danger').click(); await a.p.waitForSelector('#toasts >> text=recuperada'); await alDia(a.p); await alDia(b.p);
  for (const s of [await a.p.evaluate(() => App.state), await b.p.evaluate(() => App.state), nube.leer('datos.json')]) { const o = l => l.map(x => JSON.stringify(x)).sort(); igual(o(s.movements), o(antes.movements), 'apuntes'); igual(o(s.provisions), o(antes.provisions), 'pagos futuros'); igual([s.budget.current, s.closed, s.accounts], [antes.budget.current, antes.closed, antes.accounts], 'presupuesto, meses y cuentas'); }
  cierto(await a.p.evaluate(async () => { for (const k of (await Store.keys()).filter(k => String(k).startsWith('snap:'))) { const s = await Store.get(k); if (/Antes de recuperar/.test(s.reason) && s.state.movements.some(m => m.id === 'g-malo')) return true; } return false; }), 'lo que había antes queda guardado en el aparato');
});
prueba('copias: recuperar una copia del aparato no llena de avisos los meses terminados', async () => {
  const { nube, a, b } = await dos(); await a.p.evaluate(() => App.snapshot('de prueba')); await a.p.evaluate(async () => { App.state.movements = App.state.movements.filter(m => m.type !== 'gasto'); await App.save(true); }); await alDia(a.p); await alDia(b.p); await gasto(b.p, 'g-luis', 8);   // el otro, además, tiene algo sin subir
  await a.p.evaluate(async () => { const k = (await Store.keys()).filter(k => String(k).startsWith('snap:')); for (const x of k) if ((await Store.get(x)).reason === 'de prueba') await A['snap-restore']({ dataset: { k: x } }); }); await a.p.locator('#modal-root .btn.danger').click(); await a.p.waitForSelector('#toasts >> text=restaurada'); await alDia(a.p); await alDia(b.p); await alDia(a.p);
  const m = nube.leer('datos.json').movements; igual(m.filter(x => x.lateClosed || x.dupOf).length, 0, 'apuntes marcados para revisar'); igual(m.filter(x => x.type === 'gasto').length, 34, 'gastos (33 de la copia y el que tenía el otro)');
});
prueba('sincronización: lo que llega tarde a un mes terminado se marca para decidir', async () => {
  const { nube, a, b } = await dos(); for (const x of [a, b]) await x.reloj('2027-04-02'); await gasto(b.p, 'g-tarde', 9, { date: '2027-03-30' }); await a.p.evaluate(async () => { App.mutate(() => FF.closeMonth(App.state, '2027-03')); await App.flush(); }); await alDia(a.p); await alDia(b.p);
  cierto(nube.leer('datos.json').movements.find(m => m.id === 'g-tarde').lateClosed, 'el gasto de marzo queda marcado');
});
prueba('copias: sin OneDrive no se intenta nada', async () => { const { p } = await aparato(); await ir(p, 'ajustes'); cierto(/viven solo en este navegador/.test(await p.innerText('#view')), 'el texto lo explica'); cierto(!await p.evaluate(() => FFCopias.puede()), 'no hay copias en OneDrive'); });

/* ---------- cifras fieles ---------- */
prueba('inicio: manda la cifra más baja, y lo que ya se sabe que viene no se puede gastar', async () => {
  const { p } = await aparato(); const M = () => p.evaluate(() => { const m = FF.monthStatus(App.state, '2027-03', U.today()); return { queda: m.spend, mes: m.fin0, tope: m.tope }; }), ver = async () => { await ir(p, 'inicio'); return p.innerText('.hero2'); };
  const a = await M(); euros(a.tope, a.queda, 'sin adelantos, lo que queda del presupuesto');
  await p.evaluate(() => App.mutate(() => FF.addUpcoming(App.state, { desc: 'Regalo', date: '2027-03-28', amount: 40, source: 'mes', subId: 'varios' }))); const b = await M(); euros(b.tope, a.tope - 40, 'descuenta el gasto previsto con el dinero del mes'); euros(b.mes, a.mes - 40, 'y también del dinero del mes');
  igual(await p.evaluate(() => FF.auditState(App.state)), [], 'las pantallas cuadran');
  const falta = Math.round(b.mes - b.queda) + 100; await gasto(p, 'viaje', falta, { subId: 'viajes', desc: 'Hotel' }); const c = await M(); euros(c.queda, b.queda, 'un pago futuro adelantado no toca el presupuesto'); euros(c.tope, b.mes - falta, 'pero sí el dinero del mes');
  let t = await ver(); cierto(t.includes(await p.evaluate(v => U.eur(v, 0), c.tope)) && /Pagos futuros adelantados/.test(t) && /Último gasto apuntado: hoy/.test(t), 'Inicio lo explica: ' + t);
  await gasto(p, 'viaje2', Math.round(c.tope) + 50, { subId: 'viajes', desc: 'Tren' }); t = await ver(); cierto(/Marzo va en\s+−50\s€[^]*lo adelantamos nosotros[^]*Quedan del presupuesto[^]*Pagos futuros adelantados[^]*siguen disponibles en la hucha/.test(t), 'si no llega, una cifra y su cuenta: ' + t);
  await p.clock.setFixedTime(new Date('2027-03-29T12:00:00+02:00')); await p.evaluate(() => App.render()); t = await ver(); cierto(/hace 5 días[^]*Falta alguno/.test(t), 'avisa si hace días que no se apunta: ' + t);
});
prueba('inicio: la cuenta de la tarjeta suma a la vista y acaba en la cifra grande, cualquier día y también en Presupuesto', async () => {
  const cent = [[0.4, 0.3, 0.45], [0.6, 0.55, 0.2], [0.49, 0.51, 0.5], [0.05, 0.95, 0.6]]; const vistos = {};
  await Promise.all([390, 1440].flatMap(ancho => ['2027-03-24', '2027-03-31'].map(async dia => { const { p } = await aparato({ ancho, dia });
    for (const [caso, gasta, adel, extra] of [['normal', 0, 0, 0], ['adelantado', 0, 90, 0], ['negativo', 0, 1500, 0], ['pasado', 1900, 0, 0], ['pasado y adelantado', 1900, 300, 0], ['pasado, pero llega', -30, 0, 200], ['entra menos', 0, 0, -120], ['entra menos y adelantado', 0, 60, -120]]) for (const [a, b, c] of cent) {
      const r = await p.evaluate(async ([gasta, adel, extra, a, b, c]) => { const st = App.state, q = st.members[0].id, ym = '2027-03'; App.mutate(() => { st.movements = st.movements.filter(m => !/^cc-/.test(m.id)); const add = o => FF.addMovement(st, Object.assign({ type: 'gasto', date: U.today(), month: ym, personId: q, accountId: 'cc_a', desc: 'x' }, o), { allowDuplicate: true });
          if (extra) st.movements.push({ id: 'cc-i', type: 'ingreso', incomeKind: 'extra', date: '2027-03-20', month: ym, amount: extra + a, personId: q, desc: 'x', createdAt: '2027-03-20T10:00:00.000Z' });
          const g = gasta < 0 ? FF.monthStatus(st, ym, U.today()).spend - gasta : gasta; if (g) add({ id: 'cc-g', subId: 'varios', amount: U.round2(g + b) }); if (adel) add({ id: 'cc-a', subId: 'viajes', amount: adel + c }); }, null);
        const n = s => Number(s.replace(/\./g, '').replace('−', '-').replace(/[^-\d]/g, '')), h = () => { const e = document.querySelector('#view .hero'); return { k: e.querySelector('.k').textContent, v: n(e.querySelector('.herov').textContent), l: [...e.querySelectorAll('.cl b')].map(x => n(x.textContent)), leg: e.querySelector('.rleg').textContent.match(/[\d.]+(?= €|\u00a0€)/g).map(n) }; };
        const va = async (r, q) => { App.go(r); for (let i = 0; i < 50; i++) { await new Promise(f => setTimeout(f, 20)); if (App.route === r && document.querySelector('#view ' + q)) break; } }; await va('inicio', '.hero'); const o = h(); o.real = FF.monthLibre(st, ym); App.ficha('gasta', {}); const m = document.querySelector('#modal-root'); o.fv = n(m.querySelector('.fv').textContent); o.det = [...m.querySelectorAll('.fls .fil')].map(x => n(x.querySelector('b.num').textContent)); App.closeModal();
        await va('presupuesto', '.budnow, #view .cuenta'); const P = document.querySelector('.budnow'); o.pre = P && [P.querySelector('.k').textContent, n(P.querySelector('.herov').textContent)]; return o; }, [gasta, adel, extra, a, b, c]);
      const que = [ancho, dia, caso, a].join(' ') + ': ' + JSON.stringify(r); vistos[caso] = 1;
      if (r.l.length) { const T = r.l.pop(); igual(r.l.reduce((x, y) => x + y, 0), T, 'suma, ' + que); igual(T, r.v, 'acaba en la cifra grande, ' + que); cierto(Math.abs(T - r.real) <= 0.51, 'y es el dinero del mes, ' + que); if (r.l[0] >= 0) igual(r.leg[1] - r.leg[0], r.l[0], 'la barra dice lo que queda, ' + que); }
      else cierto(r.v <= r.real + 1.01, 'sin cuenta, nunca más que el dinero del mes, ' + que);
      if (adel > 1000 || gasta > 1000) cierto(r.l.length >= 1 && r.v < 0, 'en negativo, con su cuenta, ' + que);
      igual(r.fv, r.v, 'el detalle, ' + que); const tot = r.det.pop(); cierto(Math.abs(r.det.reduce((x, y) => x + y, 0) - tot) <= 4 && Math.abs(tot - r.real) <= 0.51, 'el detalle suma, ' + que); if (dia === '2027-03-24') igual(r.pre, [r.k, r.v], 'Presupuesto, ' + que); }
  }))); igual(Object.keys(vistos).length, 8, 'todos los casos');
});
prueba('presupuesto: «Así sale el mes» lleva el total de gastos y cuadra con sus líneas, sin restarse dos veces', async () => {
  for (const ancho of [390, 1440]) { const { p } = await aparato({ ancho }); await ir(p, 'presupuesto');
    await p.evaluate(() => { const s = App.state.subs.filter(x => FF.budgetVal(App.state, '2027-04', x.id, 'current') > 0); App.mutate(() => s.forEach(x => FF.setBudget(App.state, '2027-04', x.id, FF.budgetVal(App.state, '2027-04', x.id, 'current') + 0.4))); });
    for (const m of ['2027-02', '2027-04']) { await p.evaluate(m => { App.setMonth(m); App.render(); }, m); await p.waitForSelector('.cuenta tr.subt');
      const x = await p.evaluate(() => { const n = c => Number(c.innerText.replace(/[^\d]/g, '')); const tr = [...document.querySelectorAll('.cuenta tbody tr')], i = tr.findIndex(r => r.classList.contains('subt')); const cols = [...tr[i].children].length > 4 ? [2, 3] : [2];
        return { op: tr[i].children[0].innerText.trim(), cols: cols.map(c => [n(tr[i].children[c]), tr.slice(1, i).reduce((s, r) => s + n(r.children[c]), 0)]), filas: i }; });
      cierto(x.op === '' && x.filas === 4 && x.cols.every(([a, b]) => a === b && a > 0), m + ' ' + ancho + ': ' + JSON.stringify(x)); } }
});
prueba('presupuesto: solo se ofrece terminar un mes que ya ha pasado', async () => {
  const { p } = await aparato({ dia: '2027-04-06' }); await ir(p, 'presupuesto'); for (const [m, n] of [['2027-04', 0], ['2027-06', 0], ['2027-03', 1]]) { await p.evaluate(m => { App.state.closed = App.state.closed.filter(x => x < '2027-03'); App.setMonth(m); }, m); igual(await p.locator('#view [data-act=close-month]:visible').count(), n, m); }
  await p.locator('#view [data-act=close-month]:visible').click(); cierto(/volver a abrir el último/.test(await p.innerText('.modal')), 'lo que dice al terminarlo');
});
prueba('presupuesto: el último día, la tabla y las líneas hablan del mes como acabado', async () => {
  for (const [dia, si] of [['2027-03-31', true], ['2027-03-24', false]]) { const { p } = await aparato({ dia, hora: '21:00' }); await ir(p, 'presupuesto'); const t = await p.innerText('#view'); igual([/Cómo acabó/.test(t), /Sobraron|Sobró/.test(t), /Queda(n)? \d/.test(t)], [si, si, !si], dia); }
});
prueba('presupuesto: pasarse un poco de un gasto sale en ámbar, no en rojo', async () => {
  const { p } = await aparato(); await gasto(p, 'pasa', 5000, { subId: 'bares' }); await ir(p, 'presupuesto'); await p.evaluate(() => App.ficha('sub', { k: 'bares', ym: '2027-03' })); cierto(/de más/.test(await p.innerText('.modal')), 'se ha pasado'); igual(await p.evaluate(() => getComputedStyle(document.querySelector('.modal .pbar.fb i')).backgroundColor), 'rgb(242, 166, 0)', 'color de la barra');
});
prueba('presupuesto: cada gasto sale una sola vez, en el apartado que le toca, y las cifras son las del mes', async () => {
  for (const [ancho, dia, mes, extra] of [[390, '2027-03-24', '2027-03', 1], [1440, '2027-03-24', '2027-03', 1], [390, '2027-03-31', '2027-03', 1], [390, '2027-03-24', '2027-02'], [1440, '2027-03-24', '2027-05']]) { const { p, errores } = await aparato({ ancho, dia, hora: '21:00' }); if (extra) await gasto(p, 'pasa', 700, { subId: 'bares' }); await ir(p, 'presupuesto'); await p.evaluate(m => { App.setMonth(m); App.valOpen['bud:cero'] = true; App.render(); }, mes);
    const r = await p.evaluate(() => { const R = App._budRows.rows.filter(r => !r.pfut && !(FF.sub(App.state, r.subId) || {}).debt), Q = [...document.querySelectorAll('.qr')]; return { R: R.map(r => r.subId).sort(), Q: Q.map(q => q.querySelector('.sname').dataset.k).sort(), sec: Object.fromEntries([...document.querySelectorAll('.qs')].map(s => [s.id.slice(3), [...s.querySelectorAll('.sname')].map(x => x.dataset.k)])), over: R.filter(r => r.norm - FF.limOf(r) >= 0.5).map(r => r.subId), v: Object.fromEntries(Q.map(q => [q.querySelector('.sname').dataset.k, q.querySelector('.qv').innerText.replace(/\s+/g, ' ')])), b: Object.fromEntries(R.map(r => [r.subId, [r.norm, r.current, FF.limOf(r) - r.norm - (r.comp || 0)]])), comp: Object.fromEntries(R.map(r => [r.subId, r.comp])), out: document.documentElement.scrollWidth - innerWidth }; });
    const q = [ancho, dia, mes].join(' '); igual(r.Q, r.R, 'todos y una vez: ' + q); if (mes !== '2027-05') { igual((r.sec.pasado || []).slice().sort(), r.over.sort(), 'pasados: ' + q); for (const k of [].concat(r.sec.poco || [], r.sec.bien || [], r.sec.nada || [])) { const m = /(\d[\d.]*) €/.exec(r.v[k]); if (m) cierto(Math.abs(Number(m[1].replace(/\./g, '')) - r.b[k][2]) <= 0.51, k + ' dice ' + r.v[k] + ': ' + q); } } else igual(Object.keys(r.sec), ['fijo', 'diario', 'ocasional'], 'mes futuro por clases');
    if (extra && dia === '2027-03-24') { const c = Object.keys(r.b).filter(k => (r.comp[k] || 0) >= 0.5 && r.b[k][2] < 0.5); igual((r.sec.corte || []).slice().sort(), c.sort(), 'lo que compensa imprevistos va aparte: ' + q); }
    if (extra) cierto(/de más/.test(r.v.bares) && r.sec.pasado.includes('bares'), 'bares pasado: ' + q); cierto(r.out <= 0, 'no se sale: ' + q); igual(errores, [], 'errores'); }
});
prueba('presupuesto: el importe se cambia desde el detalle, solo un mes o hasta diciembre, y se puede deshacer', async () => {
  for (const ancho of [390, 1440]) { const { p, errores } = await aparato({ ancho }); await ir(p, 'presupuesto'); const M = ['2027-02', '2027-03', '2027-04', '2027-12', '2028-01'], ve = () => p.evaluate(M => M.map(m => FF.budgetVal(App.state, m, 'bares', 'current')), M), a = await ve(), abre = () => p.locator('.qr .sname[data-k=bares]').click();
    await p.evaluate(() => App.mutate(() => FF.setBudget(App.state, '2027-06', 'bares', 0, 'x'), null)); await abre(); igual(await p.evaluate(() => document.activeElement.name || ''), '', 'no salta el teclado'); cierto(await p.locator('.budform [type=submit]').isDisabled(), 'sin cambios no se guarda');
    await p.fill('.budform [name=v]', '320'); await p.evaluate(() => App.render()); igual(await p.inputValue('.budform [name=v]'), '320', 'al sincronizar no se borra lo escrito'); await p.click('.budform [type=submit]'); igual(await ve(), [a[0], 320, a[2], a[3], a[4]], 'solo marzo');
    await p.locator('.toast .linkbtn').last().click(); igual(await ve(), a, 'deshacer'); await abre(); await p.fill('.budform [name=v]', '330,50'); await p.click('.budform .apseg button:last-of-type'); cierto(/en junio tiene otro importe/.test(await p.innerText('.budform .hint')), 'avisa de los meses distintos: ' + await p.innerText('.budform .hint'));
    await p.click('.budform [type=submit]'); igual(await ve(), [a[0], 330.5, 330.5, 330.5, a[4]], 'hasta diciembre, ni antes ni después'); await p.evaluate(() => App.setMonth('2027-02')); await abre(); igual(await p.locator('.budform').count(), 0, 'un mes terminado no se cambia'); igual(errores, [], 'errores'); }
  const { p } = await aparato({ ancho: 1440 }); await ir(p, 'presupuesto'); await p.fill('.qr input[data-sub=bares]', '310'); await p.keyboard.press('Tab'); igual(await p.locator('.modal').count(), 0, 'en el ordenador, sin preguntas'); igual(await p.evaluate(() => ['2027-03', '2027-04'].map(m => FF.budgetVal(App.state, m, 'bares', 'current'))), [310, 300], 'directo, solo ese mes'); await p.locator('.toast .linkbtn').last().click(); igual(await p.evaluate(() => FF.budgetVal(App.state, '2027-12', 'bares', 'current')), 310, 'igual hasta diciembre');
  const nube = OneDrive(), z = await aparato({ nube }); await alDia(z.p); await z.c.close(); for (const ancho of [390, 1440]) { const l = await aparato({ nube, quien: 'luis', ancho }); await ir(l.p, 'presupuesto'); if (ancho > 700) cierto(await l.p.locator('.qr input[data-sub=bares]').isDisabled(), 'quien solo apunta no lo cambia'); await l.p.locator('.qr .sname[data-k=bares]').click(); igual(await l.p.locator('.budform').count(), 0, 'ni desde el detalle'); }
});
prueba('presupuesto: las líneas de «Así sale el mes» abren su lista y suman lo mismo', async () => {
  for (const [dia, mes, col] of [['2027-03-24', '2027-02', 3], ['2027-03-31', '2027-03', 3], ['2027-03-24', '2027-05', 2]]) { const { p } = await aparato({ dia, hora: '21:00' }); await ir(p, 'presupuesto'); await p.evaluate(m => App.setMonth(m), mes); for (const k of ['fijo', 'diario', 'ocasional']) { const b = p.locator('.cuenta [data-f=clase][data-k=' + k + ']'), t = await b.evaluate((e, c) => e.closest('tr').children[c].innerText, col); await b.click(); igual(await p.innerText('.modal .fv'), t, [mes, k].join(' ')); await p.evaluate(() => App.closeModal()); await p.waitForTimeout(60); } }
});
prueba('presupuesto: los recuadros suman el dinero del mes, con adelantos, deuda, lo pendiente y lo cubierto', async () => {
  for (const ancho of [390, 1440]) { const { p } = await aparato({ ancho }); await ir(p, 'presupuesto'); cierto(!/adelantados/.test(await p.innerText('#view .tiles4').catch(() => '')), 'sin adelantos no sale');
    const cuadra = async que => { const x = await p.evaluate(() => { const M = FF.monthStatus(App.state, '2027-03', U.today()), s = FF.monthSuma(App.state, '2027-03', M); return [U.round2(U.sum(s, y => y.v)), M.fin0, s.map(y => y.k)]; }); euros(x[0], x[1], que); return x[2]; };
    await cuadra('mes normal'); await gasto(p, 'viaje', 90, { subId: 'viajes', desc: 'Hotel' }); await gasto(p, 'seg', 50, { subId: 'seguro', desc: 'Seguro' }); cierto((await cuadra('con adelantos')).includes('adelantado'), 'lleva lo adelantado');
    await p.evaluate(() => { const st = App.state, a = st.members[0].id; App.mutate(() => { st.debts = [{ id: 'prestamo', name: 'Préstamo (Ana)', ownerId: a, fee: 75, baseBalance: 900, baseDate: '2026-12-31' }]; st.subs.push({ id: 'prestamo', catId: 'otros', name: 'Préstamo (Ana)', kind: 'fijo', nature: 'ordinaria', aliases: [], debt: true, liquidable: false, active: true }); st.settings.debtFromIncome = true; FF.addUpcoming(st, { desc: 'Regalo', date: '2027-03-28', amount: 40, source: 'mes', subId: 'varios' }); st.movements = st.movements.filter(m => !(m.month === '2027-03' && m.recurringId === 'rec_ahorro_car')); }); });
    const k = await cuadra('con deuda, un gasto previsto y ahorro por hacer'); cierto(['deudas', 'sure', 'ahorro'].every(x => k.includes(x)), 'lleva todo: ' + k);
    if (ancho > 700) { const t = await p.innerText('.tiles4'); cierto(/\+ 140\s€ adelantados/.test(t) && /Préstamo\s+75\s€/.test(t), 'recuadros: ' + t); } else { await p.click('.budnow .cts>summary'); cierto(/Préstamo\s+− 75\s€[^]*Dinero del mes/.test(await p.innerText('.budnow')), 'en el móvil, en «Ver las cuentas»'); }
    await p.evaluate(() => { const m = App.state.movements.find(x => x.id === 'seg'); App.mutate(() => FF.coverWithHucha(App.state, [m.id], U.today())); }); await cuadra('con un gasto cubierto por la hucha');
  }
});
prueba('hucha: la previsión resta lo que no tiene fecha, sigue los recibos y espera al que se retrasa', async () => {
  const { p } = await aparato(); const r = await p.evaluate(() => { const s = U.clone(App.state), o = {}, P = id => s.provisions.find(x => x.id === id);
    o.iguales = FF.provEsperado(s, P('p_imprevistos'), '2027-05'); o.agosto = [FF.provEsperado(s, P('p_viajes'), '2027-08'), FF.provEsperado(s, P('p_viajes'), '2027-07')];
    s.provisions.push({ id: 'p_luz', kind: 'recibo', name: 'Luz', subId: 'internet2', accountId: 'hucha', baseAmount: 100, indexPct: 0, dueMonth: '2027-02', periodMonths: 2, active: true }); s.subs.push({ id: 'internet2', catId: 'vivienda', name: 'Luz', kind: 'fijo', nature: 'provisionable', aliases: [], liquidable: true, active: true });
    o.fijo = [FF.provEsperado(s, P('p_luz'), '2027-04'), FF.provEsperado(s, P('p_luz'), '2027-05')]; o.tarde = FF.provFalta(s, P('p_luz'), '2027-03');
    const cuota = FF.provStdCuota(s, P('p_luz')); FF.applyCambio(s, FF.readCambio('{"cambio":1,"id":"meses-x","titulo":"Meses","meses":[{"pago":"p_luz","meses":{"09":300,"02":90}}]}')); o.meses = [FF.provEsperado(s, P('p_luz'), '2027-09'), FF.provEsperado(s, P('p_luz'), '2027-10')]; o.cuota = FF.provStdCuota(s, P('p_luz')) - cuota;
    FF.addMovement(s, { type: 'gasto', date: '2027-03-10', amount: 120, subId: 'internet2', personId: s.members[0].id, accountId: 'cc_a', desc: 'Luz' }); o.pagado = FF.provFalta(s, P('p_luz'), '2027-03'); o.aprende = FF.provEsperado(s, P('p_luz'), '2028-03', '2028-01-10'); return o; });
  igual(r, { iguales: 20, agosto: [600, 0], fijo: [100, 0], tarde: 100, meses: [300, 0], cuota: 0, pagado: 0, aprende: 120 }, 'lo esperado cada mes');
});
prueba('hucha: si no llega propone cuánto apartar, y solo cambia si se confirma', async () => {
  const { p } = await aparato(); await p.evaluate(() => App.mutate(() => { App.state.provisions.find(x => x.id === 'p_viajes').baseAmount = 2400; })); const cuota = () => p.evaluate(() => FF.provisionStatus(App.state, '2027-03', U.today()).cuotaStdTotal); await ir(p, 'provisiones');
  const v = await p.evaluate(() => FF.huchaPrevision(App.state).sube), antes = await cuota(); cierto(v > 0, 'hay propuesta'); await p.click('[data-act="hucha-subir"]'); euros(await cuota(), antes, 'sin confirmar no cambia');
  await p.locator('#modal-root button', { hasText: 'Subir' }).click(); await p.waitForTimeout(150); euros(await cuota(), antes + v, 'sube lo propuesto'); cierto(await p.evaluate(() => !FF.huchaPrevision(App.state).falta), 'y con eso llega'); igual(await p.evaluate(() => FF.auditState(App.state)), [], 'las pantallas cuadran');
  await p.click('[data-act="hucha-quitar"]'); euros(await cuota(), antes, 'se puede quitar');
});

/* ---------- apuntar lo habitual ---------- */
const habituales = async (quien, mas) => {   // el aparato de cada persona, con tres gastos de importe fijo de Luis
  const nube = OneDrive(), x = await aparato({ nube, limpio: true }); const s = await inventar(x.p); const [a, b] = s.members.map(m => m.id); let n = 0;
  const g = (date, desc, amount, personId) => s.movements.push({ id: 'hab' + (++n), type: 'gasto', date, month: date.slice(0, 7), subId: 'varios', amount, personId, accountId: personId === a ? 'cc_a' : 'cc_b', toAccountId: null, desc, source: 'manual', createdAt: date + 'T18:00:00.000Z' });
  ['2027-03-04', '2027-03-11', '2027-03-18'].forEach(d => g(d, 'Peluquería', 12.5, b)); if (mas) mas(g, a, b);
  nube.poner('datos.json', await x.p.evaluate(s => FF.migrate(s), s)); await x.c.close(); const ap = await aparato({ nube, quien, limpio: true });
  await ir(ap.p, 'registro'); return ap;
};
const boton = (p, t) => p.locator('.qfreq .chipbtn', { hasText: t });
prueba('habituales: cada persona ve primero lo suyo, seis como mucho', async () => {
  const a = await habituales('ana'), b = await habituales('luis'); const l = p => p.locator('.qfreq .chipbtn span').allInnerTexts(); const la = await l(a.p), lb = await l(b.p);
  igual([la.length, lb.length], [6, 6], 'botones'); cierto(['Súper del barrio', 'Cafetería', 'Ferretería'].every(x => la.slice(0, 4).includes(x)), 'primero lo de Ana: ' + la); cierto(['Mercado', 'Restaurante', 'Peluquería', 'Frutería'].every(x => lb.slice(0, 5).includes(x)), 'primero lo de Luis: ' + lb);
  igual([a.errores, b.errores], [[], []], 'errores');
});
prueba('habituales: importe de siempre, tocar y guardar, una sola vez', async () => {
  const { p } = await habituales('luis'); cierto(/12,50/.test(await boton(p, 'Peluquería').innerText()), 'el botón lleva el importe'); const cuantos = () => p.evaluate(() => App.state.movements.filter(m => m.desc === 'Peluquería').length);
  await boton(p, 'Peluquería').click(); igual(await p.inputValue('.quick [name=amount]'), '12,50', 'importe puesto'); igual(await cuantos(), 3, 'tocar el botón no guarda nada');
  await p.locator('.qsave .btn.primary').dblclick(); await p.waitForTimeout(150); igual(await cuantos(), 4, 'dos toques seguidos en Guardar apuntan uno');
  igual(await p.evaluate(() => { const m = App.state.movements.filter(m => m.desc === 'Peluquería').pop(); return [m.amount, m.date, m.subId, FF.memberName(App.state, m.personId), m.accountId]; }), [12.5, '2027-03-24', 'varios', 'Luis', 'cc_b'], 'lo apuntado');
  await p.evaluate(() => { document.querySelector('#modal-root').innerHTML = ''; App.render(); }); await boton(p, 'Peluquería').click(); cierto(/Hoy ya hay uno de Peluquería: 12,50/.test(await p.innerText('#qya')), 'avisa de que hoy ya hay uno'); await p.locator('.qsave .btn.primary').click(); await p.waitForSelector('text=Posible duplicado'); igual(await cuantos(), 4, 'el repetido no se guarda sin preguntar');
});
prueba('habituales: un importe puesto solo no pasa a otro comercio, y el escrito se respeta', async () => {
  const { p } = await habituales('luis', (g, a, b) => g('2027-03-19', 'Mercado', 33, b)); const v = () => p.inputValue('.quick [name=amount]');
  await boton(p, 'Peluquería').click(); await p.locator('[data-act=q-change]').click(); await boton(p, 'Mercado').click(); igual(await v(), '', 'importe al cambiar de comercio');
  await p.fill('.quick [name=amount]', '7'); await p.locator('[data-act=q-change]').click(); await boton(p, 'Peluquería').click(); igual(await v(), '7', 'el importe escrito a mano');
});
prueba('habituales: sin importe si cambia, y avisa de lo apuntado por la otra persona', async () => {
  const { p } = await habituales('luis', (g, a) => { g('2027-03-24', 'Peluquería - corte', 15, a); g('2027-03-24', 'Mercado', 41.2, a); });
  cierto(!/€/.test(await boton(p, 'Peluquería').innerText()), 'el último importe es otro: el botón va sin importe'); await boton(p, 'Mercado').click(); const t = await p.innerText('#qya'); cierto(/Hoy ya hay uno de Mercado: 41,20.*Ana/.test(t), 'aviso: ' + t);
  await p.fill('.quick [name=amount]', '9'); await p.locator('.qsave .btn.primary').click(); await p.waitForTimeout(150); igual(await p.evaluate(() => App.state.movements.filter(m => m.desc === 'Mercado' && m.date === U.today()).length), 2, 'otra compra sí se puede guardar');
});

/* ---------- apuntar: gasto, ingreso, mover y valor ---------- */
const ultimo = p => p.evaluate(() => { const m = App.state.movements[App.state.movements.length - 1]; return { desc: m.desc, amount: m.amount, subId: m.subId, de: m.personId && FF.memberName(App.state, m.personId), solo: !!m.compensado, date: m.date, type: m.type }; });
const muchosGrupos = p => p.evaluate(() => { const st = App.state; for (let i = 1; i <= 7; i++) { st.categories.push({ id: 'g' + i, name: 'Grupo inventado ' + i, color: '#2F7F9B', order: 10 + i }); for (let j = 1; j <= 3; j++) st.subs.push({ id: 'g' + i + 's' + j, catId: 'g' + i, name: 'Tipo ' + i + j, kind: 'ocasional', need: 'basico', nature: 'ordinaria', aliases: [], liquidable: true, advance: false, active: true }); } });
const tapado = (p, sel) => p.evaluate(sel => { const e = document.querySelector(sel), r = e.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(x && (e === x || e.contains(x))); }, sel);
for (const ancho of [360, 390, 1440]) prueba('apuntar: al tocar un grupo sus tipos se ven sin bajar, y se guarda lo elegido (' + ancho + ' px)', async () => {
  const { p, errores } = await aparato({ ancho }); await muchosGrupos(p); await ir(p, 'registro'); const a = await p.evaluate(() => App.state.members[0].id); await p.fill('.quick [name=amount]', '23,40'); await p.locator('.catbtn[data-cat=g2]').click();
  for (const i of [1, 2, 3]) cierto(!await tapado(p, '#subchips [data-sub=g2s' + i + ']'), 'el tipo ' + i + ' no se ve'); await p.locator('#subchips [data-sub=g2s2]').click(); await p.locator('.quick [data-act=q-person][data-p="' + a + '"]').click();
  for (const s of ['.qrep [data-v="1"]', '.quick [data-act=q-date][data-d="-1"]']) { await p.locator(s).scrollIntoViewIfNeeded(); cierto(!await tapado(p, s), 'no se ve ' + s); } if (ancho < 700) for (const s of ['.qrep', '.qday', '.qwho']) cierto(await p.evaluate(s => document.querySelector(s).getBoundingClientRect().bottom < document.querySelector('.qsave').getBoundingClientRect().top, s), s + ' debajo del botón');
  await p.locator('.quick [data-act=q-date][data-d="-1"]').click(); await p.locator('.qrep [data-v="1"]').click(); cierto(/No se reparte: lo paga Ana/.test(await p.innerText('#movhint')), 'dice cómo cuenta'); await p.locator('.qsave .btn.primary').click(); await p.waitForTimeout(80);
  igual(await ultimo(p), { desc: '', amount: 23.4, subId: 'g2s2', de: 'Ana', solo: true, date: '2027-03-23', type: 'gasto' }, 'guardado'); igual(await p.locator('.qrep [data-v="1"].on').count(), 0, 'el siguiente vuelve a ser a medias'); igual(errores, [], 'errores');
});
prueba('apuntar: lo recién guardado se cambia o se deshace arriba, y no se deshace lo ya cambiado', async () => {
  for (const ancho of [390, 1440]) { const { p, errores } = await habituales('luis'); if (ancho > 700) { await p.setViewportSize({ width: ancho, height: 850 }); await p.evaluate(() => App.render()); } const n = () => p.evaluate(() => App.state.movements.length), n0 = await n(), g = async v => { await boton(p, 'Mercado').click(); await p.fill('.quick [name=amount]', v); await p.locator('.qsave .btn.primary').click(); await p.waitForTimeout(80); };
    await g('31,5'); cierto(/Guardado\s*Mercado · 31,50/.test((await p.innerText('.apult')).replace(/\u00a0/g, ' ')), await p.innerText('.apult')); cierto(/Mercado/.test(await p.locator('#recentlist .fil').first().innerText()), 'y el primero de lo último'); await p.click('[data-act=ult-undo]'); await p.waitForTimeout(80); igual([await n(), await p.locator('.apult').count()], [n0, 0], 'deshacer');
    await g('32,5'); await p.click('.apult [data-act=mov-edit]'); await p.fill('.modal [name=amount]', '35'); await p.locator('.modal button[type=submit]').click(); await p.waitForTimeout(80); igual((await ultimo(p)).amount, 35, 'cambiado'); cierto(/35,00/.test(await p.innerText('.apult')), 'con el importe nuevo'); igual(await p.locator('[data-act=ult-undo]').count(), 0, 'sin Deshacer'); await ir(p, 'inicio'); await ir(p, 'registro'); igual(await p.locator('.apult').count(), 0, 'al volver ya no está'); igual(errores, [], 'errores'); }
});
prueba('apuntar: el detalle se escribe aparte y queda «establecimiento - detalle»', async () => {
  const { p } = await habituales('luis'); await boton(p, 'Mercado').click(); await p.fill('.quick [name=amount]', '8'); await p.fill('.qdet input', 'fruta para la fiesta'); await p.press('.qdet input', 'Enter'); await p.waitForTimeout(80); igual((await ultimo(p)).desc, 'Mercado - fruta para la fiesta', 'con detalle');
  await boton(p, 'Mercado').click(); await p.fill('.qdet input', 'x'); await p.fill('.qdet input', ''); await p.fill('.quick [name=amount]', '9'); await p.locator('.qsave .btn.primary').click(); await p.waitForTimeout(80); igual((await ultimo(p)).desc, 'Mercado', 'sin detalle no queda el guion');
});
for (const ancho of [390, 1440]) prueba('apuntar: ingreso, mover, valor e intereses se apuntan desde su pestaña y se deshacen (' + ancho + ' px)', async () => {
  const { p, errores } = await aparato({ ancho }); await conHija(p, true); await ir(p, 'registro'); const foto = () => p.evaluate(() => JSON.stringify([App.state.movements.map(m => m.id).sort(), App.state.valuations.map(v => [v.accountId, v.date, v.value])])), f0 = await foto(), tab = t => p.locator('[data-act=reg-tab][data-t=' + t + ']').click(), guarda = async () => { await p.locator('.qsave .btn.primary').click(); await p.waitForTimeout(80); }, des = async q => { await p.click('[data-act=ult-undo]'); await p.waitForTimeout(80); igual(await foto(), f0, q + ', deshecho'); };
  await tab('ingreso'); await p.locator('[data-act=ap-elige][data-v=donacion]').click(); await p.locator('[data-act=ap-elige][data-v=ambos]').click(); await p.fill('.apf [name=amount]', '150'); cierto(/Guardar 150,00/.test(await p.innerText('.qsave')), 'el botón lleva el importe'); await guarda(); cierto((await p.innerText('.apult')).includes('Guardado'), 'ingreso'); await des('ingreso');
  await tab('mover'); await p.locator('[data-act=move-ruta]').first().click(); await p.fill('.apf [name=amount]', '40'); igual(await p.locator('[data-act=move-ruta].on').count(), 1, 'un camino marcado'); await guarda(); await des('mover');
  await tab('valor'); await p.locator('[data-act=valor-acc][data-id=cartera]').click(); await p.fill('.apf [name=v]', '4300'); await guarda(); igual(await p.evaluate(() => App.state.valuations.filter(v => v.date === U.today()).map(v => [v.accountId, v.value])), [['cartera', 4300]], 'valor'); await des('valor');
  await p.locator('[data-act=valor-acc][data-id=remunerada]').click(); await p.fill('.apf [name=net]', '12,3'); await guarda(); igual((await ultimo(p)).type, 'rendimiento', 'intereses'); await des('intereses'); igual(errores, [], 'errores');
});
prueba('apuntar: quien solo apunta no tiene «Valor», y se ve lo último de los dos', async () => {
  const { a, b } = await dos(); await ir(b.p, 'registro'); if (await b.p.evaluate(() => Role.user())) igual(await b.p.locator('[data-act=reg-tab][data-t=valor]').count(), 0, 'pestaña'); await ir(a.p, 'registro'); igual(await a.p.locator('[data-act=reg-tab][data-t=valor]').count(), 1, 'quien lleva las cuentas'); const t = await b.p.innerText('#recentlist'); cierto(/Ana/.test(t) || /Luis/.test(t), t);
});
for (const ancho of [360, 390, 720, 1024, 1280, 1920]) prueba('apuntar: todo cabe, también con nombres largos (' + ancho + ' px)', async () => {
  const { p } = await aparato({ ancho }); await conHija(p, true); await muchosGrupos(p); await p.evaluate(() => { App.state.members[0].name = 'Maximiliana'; App.state.members[1].name = 'Bartolomeo'; App.render(); }); await ir(p, 'registro');
  const cabe = async q => { const L = await p.evaluate(() => [...document.querySelectorAll('#view form *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && !e.closest('svg') && (r.right > innerWidth + 1 || r.left < -1); }).map(e => e.className || e.tagName).slice(0, 4).concat(document.documentElement.scrollWidth > innerWidth + 1 ? ['página'] : [])); igual(L, [], q); };
  await cabe('gasto'); await p.fill('.quick [name=amount]', '12345,67'); await p.locator('.catbtn[data-cat=g1]').click(); await cabe('tipos'); await p.locator('#subchips button').first().click(); await cabe('elegido'); await p.click('[data-act=q-more]'); await cabe('más opciones'); for (const t of ['ingreso', 'mover', 'valor']) { await p.locator('[data-act=reg-tab][data-t=' + t + ']').click(); await cabe(t); }
});

/* ---------- cambio de día y cifras iguales ---------- */
const vuelve = (p, d) => p.evaluate(d => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }, d);
prueba('cambio de día: al abrir otro día sale el mes en curso, con la tarjeta de fin de mes', async () => {
  const { p } = await aparato({ dia: '2027-03-31', hora: '21:00' }); await ir(p, 'presupuesto'); await p.evaluate(() => App.setMonth('2027-02')); await p.reload(); await p.waitForFunction(() => App.state && App.ym); igual(await p.evaluate(() => App.ym), '2027-02', 'el mismo día se recuerda el mes elegido');
  await p.evaluate(() => App.setMonth('2027-03')); await p.clock.setFixedTime(new Date('2027-04-02T10:00:00+02:00')); await p.reload(); await p.waitForFunction(() => App.state); await ir(p, 'inicio');
  igual(await p.evaluate(() => App.ym), '2027-04', 'otro día, el mes en curso'); cierto(/3 transferencias/.test(await p.innerText('.fm')), 'tarjeta'); await ir(p, 'presupuesto'); await p.evaluate(() => App.setMonth('2027-02')); await ir(p, 'inicio'); igual(await p.evaluate(() => App.ym), '2027-04', 'al salir de «El mes» vuelve solo al mes en curso'); cierto(await p.$('.fm'), 'y la tarjeta sigue');
});
prueba('cambio de día: con la app abierta, el gasto nuevo lleva la fecha de hoy', async () => {
  const { p } = await aparato({ dia: '2027-03-31', hora: '21:00' }); await ir(p, 'registro'); await p.clock.setFixedTime(new Date('2027-04-01T10:00:00+02:00')); await vuelve(p);
  igual(await p.inputValue('.quick [name=date]'), '2027-04-01', 'fecha'); await p.fill('.quick [name=amount]', '12'); await p.clock.setFixedTime(new Date('2027-04-02T10:00:00+02:00')); await vuelve(p);
  igual([await p.inputValue('.quick [name=amount]'), await p.inputValue('.quick [name=date]')], ['12', '2027-04-01'], 'lo que está a medias no se toca'); igual(await p.locator('.quick [data-act=q-date].on').innerText(), 'Ayer', 'y se dice que es de ayer');
});
prueba('fin de mes: lo que sobra es igual en Inicio, Presupuesto, Meses pasados y la hucha', async () => {
  for (const extra of [0, 1300]) { const { p } = await aparato({ dia: '2027-03-31', hora: '21:00' });
    await p.evaluate(() => App.mutate(() => { const st = App.state, a = st.members[0].id; st.settings.debtFromIncome = true; st.debts = [{ id: 'prestamo', name: 'Préstamo (Ana)', ownerId: a, fee: 75, baseBalance: 900, baseDate: '2026-12-31' }]; st.subs.push({ id: 'prestamo', catId: 'otros', name: 'Préstamo', kind: 'fijo', need: 'basico', nature: 'ordinaria', aliases: [], liquidable: false, advance: false, active: true, debt: true, debtId: 'prestamo' }); FF.addUpcoming(st, { desc: 'Regalo', date: '2027-03-30', amount: 40, source: 'mes', subId: 'varios' }); }));
    if (extra) await gasto(p, 'averia', extra, { subId: 'varios', desc: 'Avería' });
    const n = s => Number(s.replace(/[^0-9]/g, '')); await ir(p, 'inicio'); const a = n(await p.innerText('.hero .herov')); cierto(a > 0, 'hay cifra');
    await ir(p, 'presupuesto'); const t = await p.innerText('.cuenta'), x = t.match(/Este mes (sobraron|faltaron) ([\d.]+)/); cierto(x, 'Presupuesto lo dice: ' + t); igual([x[1], n(x[2])], [extra ? 'faltaron' : 'sobraron', a], 'Presupuesto'); cierto(!/bajar el ahorro|sin usar la hucha\s+−|ya sabemos que vienen/.test(t), 'sin consejos ni cifras de más: ' + t);
    await ir(p, 'informes'); igual(n(await p.locator('.mrow b.num').first().innerText()), a, 'Meses pasados'); if (!extra) euros(Math.round(await p.evaluate(() => FF.monthStart(App.state, '2027-04').sp.amount)), a, 'lo que va a la hucha'); }
});
prueba('fin de mes: lo pendiente de antes se ve y se suma; quien solo apunta tiene el aviso en Apuntar', async () => {
  const nube = OneDrive(), a = await aparato({ nube, dia: '2027-03-31', hora: '21:00' }), b = await aparato({ nube, quien: 'luis', dia: '2027-03-31', hora: '21:00' }); await ir(a.p, 'inicio'); const antes = await a.p.evaluate(() => FF.monthTransfer(App.state, '2027-04').prevNet);
  cierto(Math.abs(antes) >= 0.5 && await a.p.locator('.fma').isVisible(), 'se ve sin abrir nada'); const v = await a.p.evaluate(() => App._msSteps[0].amount); await a.p.locator('.fma input').click(); await a.p.getByRole('button', { name: 'A su cuenta' }).click(); const w = await a.p.evaluate(() => App._msSteps[0].amount);
  cierto(Math.abs(Math.abs(w - v) - Math.abs(antes)) < 0.005 || Math.abs(w + v - Math.abs(antes)) < 0.005, 'suma lo de antes: ' + [v, w, antes]);
  await a.p.locator('.fm .btn[data-act=ms-trans]').click(); euros(await a.p.evaluate(() => U.sum(App.state.movements.filter(m => m.type === 'liquidacion' && m.month === '2027-04'), m => m.fromMember === App.state.members[0].id ? m.amount : -m.amount)), 245 - antes, 'lo apuntado');
  await ir(b.p, 'registro'); cierto(/te tocan 2 transferencias/.test(await b.p.innerText('.fmav')), 'aviso'); await ir(a.p, 'registro'); cierto(!await a.p.$('.fmav'), 'a quien lleva la app no le sale'); await b.reloj('2027-03-30'); await b.p.evaluate(() => App.render()); cierto(!await b.p.$('.fmav'), 'antes del último día tampoco');
});

/* ---------- pantallas ---------- */
for (const [ancho, dia] of [[390, '2027-03-24'], [1440, '2027-03-24'], [390, '2027-03-31'], [1440, '2027-04-06']]) prueba('pantallas: todas abren bien (' + ancho + ' px, ' + dia + ')', async () => {
  const ap = await aparato({ ancho, dia }), p = ap.p;
  for (const r of await p.evaluate(() => App.ROUTES.map(x => x[0]))) { await ir(p, r); const t = await p.innerText('#view'); cierto(t.length > 30 && !/NaN|undefined|No se ha podido mostrar/.test(t), 'pantalla «' + r + '»: ' + ((t.match(/.{0,40}(NaN|undefined|No se ha podido mostrar).{0,80}/) || [t])[0])); cierto(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pantalla «' + r + '» se sale por la derecha'); }
  igual(await p.evaluate(() => FF.auditState(App.state, U.monthRange('2027-01', '2027-12'), U.today())), [], 'descuadres'); igual(ap.errores, [], 'errores');
});

/* ---------- menús, mes y detalle ---------- */
for (const [ancho, quien] of [[390, 'ana'], [390, 'luis'], [1440, 'ana']]) prueba('menús: el mes solo está donde sirve y todas las pantallas se alcanzan (' + ancho + ' px, ' + quien + ')', async () => {
  const nube = OneDrive(), z = await aparato({ nube }); await alDia(z.p); await z.c.close(); const ap = await aparato({ nube, ancho, quien }), p = ap.p, rutas = await p.evaluate(() => App.ROUTES.map(x => x[0]));
  for (const r of rutas) { await ir(p, r); if (await p.evaluate(() => App.route) !== r) continue; const con = ['presupuesto', 'movimientos', 'compras'].includes(r); igual(await p.locator('#monthsel').isVisible(), con, 'selector de mes en «' + r + '»'); cierto((await p.innerText('#scrtitle')).length > 3, 'título de «' + r + '»');
    if (con) { await p.evaluate(() => App.setMonth('2027-02')); igual(await p.evaluate(() => App.ym), '2027-02', 'el mes cambia en «' + r + '»'); cierto(await p.locator('[data-act=mes-hoy]').isVisible(), 'aviso de mes pasado en «' + r + '»'); await ir(p, 'cuentas'); igual(await p.evaluate(() => App.ym), '2027-03', 'al salir de «' + r + '» vuelve al mes en curso'); } }
  await ir(p, 'inicio'); if (ancho < 700) { igual((await p.locator('#bnav .bnl').allInnerTexts()), ['Inicio', 'El mes', 'Apuntar', 'Dinero', 'Más'], 'barra de abajo'); await p.locator('#bnav >> text=Más').click(); for (const t of ['Entre nosotros', 'Nuestro año', 'Meses pasados', 'Ajustes']) cierto((await p.innerText('.modal.hoja')).includes(t), t + ' en «Más»'); await p.goBack(); igual(await p.locator('.modal').count(), 0, '«Atrás» cierra «Más»'); }
  else for (const r of ['presupuesto', 'movimientos', 'cuentas', 'ahorro', 'provisiones', 'liquidacion', 'anual', 'informes', 'ajustes']) { await p.locator('#nav a[href="#/' + r + '"]').click(); await p.waitForTimeout(60); igual(await p.evaluate(() => App.route), r, 'menú'); }
  igual(ap.errores, [], 'errores');
});
prueba('detalle: cada cifra abre su ventana, dice lo mismo que la pantalla y «Atrás» la cierra', async () => {
  const num = t => { const m = /([−-]?[\d.]+(?:,\d+)?) €/.exec(t || ''); return m ? Math.abs(aNum(m[1])) : null; }, nube = OneDrive(), z = await aparato({ nube }); await alDia(z.p); await z.c.close();
  await Promise.all([[390, 'ana'], [390, 'luis'], [1440, 'ana'], [1440, 'luis']].map(async ([ancho, quien]) => { const ap = await aparato({ nube, ancho, quien }), p = ap.p; let n = 0;
    for (const r of await p.evaluate(() => App.ROUTES.map(x => x[0]))) { await ir(p, r); const k = await p.locator('#view [data-act=ficha]').count(), vistos = {};
      for (let i = 0; i < k; i++) { const x = await p.evaluate(i => { const e = document.querySelectorAll('#view [data-act=ficha]')[i]; for (let d = e.closest('details:not([open])'); d; d = e.closest('details:not([open])')) d.open = true; return e.offsetParent ? { f: e.dataset.f, t: e.innerText.replace(/\s+/g, ' ') } : null; }, i); if (!x || (vistos[x.f] = (vistos[x.f] || 0) + 1) > 3) continue; const q = [r, x.t.slice(0, 40), ancho, quien].join(', ');
        await p.evaluate(i => document.querySelectorAll('#view [data-act=ficha]')[i].click(), i); cierto(await p.locator('.modal.ficha').count(), 'se abre: ' + q); const t = await p.innerText('.modal.ficha'), v = num(await p.locator('.modal.ficha .fv').count() ? await p.innerText('.modal.ficha .fv') : ''), a = (x.t.match(/[−-]?[\d.]+(?:,\d+)? €/g) || []).map(num); cierto(!/NaN|undefined|null/.test(t), 'texto: ' + q); if (a.length && v != null) cierto(a.some(y => Math.abs(y - v) <= 1.01), 'la pantalla dice ' + a.join(' y ') + ' y el detalle ' + v + ': ' + q);
        if (quien === 'luis') igual(await p.evaluate(() => [...document.querySelectorAll('.modal.ficha [data-act]')].filter(e => e.offsetParent && ADMIN_ACTS.includes(e.dataset.act)).length), 0, 'nada que no le toque: ' + q);
        await p.goBack(); await p.waitForFunction(() => !document.querySelector('.modal')); igual(await p.evaluate(() => App.route), r, '«Atrás» se queda en la pantalla: ' + q); n++; } }
    cierto(n >= 15, 'hay detalles que tocar: ' + n); igual(ap.errores, [], 'errores'); await ap.c.close(); }));
});
for (const ancho of [360, 390, 720, 1024, 1280, 1920]) prueba('detalle: cabe entero, también con nombres e importes largos (' + ancho + ' px)', async () => {
  const { p, errores } = await aparato({ ancho }); await conHija(p, true); await gasto(p, 'largo', ancho < 700 ? 1234.56 : 12345.67, { desc: 'Establecimiento con un nombre larguísimo - detalle también largo Supercalifragilisticoespialidoso' }); let n = 0; const mal = new Set();
  await p.evaluate(b => { const s = App.state; App.mutate(() => { Object.assign(s.subs.find(x => x.id === 'supermercado'), { name: 'Supermercado y compra de todos los días' }); s.categories.find(x => x.id === 'comida').name = 'Alimentación y productos para la casa'; s.accounts.find(a => a.id === 'cc_b').track = { date: '2026-12-31', balance: b, min: 200 }; }, null); }, ancho < 700 ? 3456.78 : 123456.78);
  for (const r of await p.evaluate(() => App.ROUTES.map(x => x[0]))) { await p.evaluate(r => App.go(r, { todo: 1 }), r); await p.waitForTimeout(40); const o = await p.evaluate(() => { const mal = []; let n = 0; const vistos = {};
    for (const e of [...document.querySelectorAll('#view [data-act=ficha]')]) { const d = Object.assign({}, e.dataset), t = d.f; if ((vistos[t] = (vistos[t] || 0) + 1) > 12 || !App.ficha(t, d)) continue; n++; const m = document.querySelector('.modal.ficha'); m.style.animation = 'none'; m.querySelectorAll('details').forEach(x => { x.open = true; }); const R = m.getBoundingClientRect();
      if (R.left < -1 || R.right > innerWidth + 1 || m.scrollWidth > m.clientWidth + 1 || [...m.querySelectorAll('.modal-b *')].some(x => x.offsetParent && (x.getBoundingClientRect().right > R.right - 4 || (x.scrollWidth > x.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(x).overflowX))))) mal.push(t + ' ' + (d.id || ''));
      const w = document.createTreeWalker(m.querySelector('.modal-b'), NodeFilter.SHOW_TEXT); for (let x; (x = w.nextNode());) { if (!x.parentElement.offsetParent) continue; const re = /[^\s\-/·›]{2,18}/g; for (let q; (q = re.exec(x.data));) { const g = document.createRange(); g.setStart(x, q.index); g.setEnd(x, q.index + q[0].length); const y = [...g.getClientRects()].filter(c => c.width > 0).map(c => Math.round(c.top)); if (Math.max(...y) - Math.min(...y) > 8 && x.data.trim().length < 400 && !/\S{19}/.test(x.data.slice(Math.max(0, q.index - 18), q.index + q[0].length + 18))) mal.push(t + ' parte «' + q[0] + '»'); } }
      App.closeModal(); } return { n, mal }; }); n += o.n; o.mal.forEach(x => mal.add(r + ': ' + x)); }
  igual([...mal], [], 'se cortan'); cierto(n > 15, 'detalles: ' + n); igual(errores, [], 'errores');
});
prueba('detalle: uno dentro de otro vuelve paso a paso, y desde un enlace no queda nada abierto', async () => {
  for (const ancho of [390, 1440]) { const { p, errores } = await aparato({ ancho }); await ir(p, 'inicio'); const tit = () => p.evaluate(() => (document.querySelector('.modal h2') || {}).textContent || null);
    await p.locator('#view .tiles4 .tile4:nth-child(2)').click(); igual(await tit(), 'Gastos de marzo', 'gastos'); await p.locator('.modal.ficha .modal-b [data-act=ficha]').first().click(); igual(await tit(), 'Vivienda', 'dentro'); await p.goBack(); await p.waitForTimeout(60); igual(await tit(), 'Gastos de marzo', 'un paso atrás'); await p.goBack(); await p.waitForTimeout(60); igual(await tit(), null, 'cerrado');
    if (ancho > 700) { await p.locator('#view .tiles4 .tile4:nth-child(1)').click(); await p.mouse.click(5, 400); igual(await tit(), null, 'tocando fuera se cierra'); }
    await p.locator('#view .tiles4 .tile4:nth-child(2)').click(); await p.locator('.modal.ficha a[href^="#/"], .modal.ficha [data-act=go-month]').first().click(); await p.waitForTimeout(80); igual([await p.evaluate(() => App.route), await tit()], ['presupuesto', null], 'el enlace lleva a su pantalla'); await p.goBack(); await p.waitForTimeout(80); igual([await p.evaluate(() => App.route), await tit()], ['inicio', null], 'y «Atrás» vuelve');
    await p.locator('#view .tiles4 .tile4:nth-child(2)').click(); await gasto(p, 'nuevo', 40); await p.waitForTimeout(60); cierto(/2\.?150 €/.test(await p.innerText('.modal.ficha .fv')), 'si llega un gasto con el detalle abierto, se pone al día'); igual(errores || [], [], 'errores'); }
});

/* ---------- ahorro ---------- */
prueba('ahorro: el total, los meses y el detalle cuadran con las cuentas, sin la hucha ni lo que es de otros', async () => {
  for (const ancho of [390, 1024, 1440]) { const { p, errores } = await aparato({ ancho }); await conHija(p, true); await p.evaluate(() => App.mutate(() => { const a = App.state.members[0].id; App.state.accounts.push({ id: 'hp', name: 'Hucha personal de Ana', owner: a, type: 'ahorro', personal: true, includeNetWorth: true, defaultSplit: { [a]: 1 } }); FF.addMovement(App.state, { type: 'aportacion', date: '2027-03-01', amount: 900, toAccountId: 'hp', origen: 'previo', split: { [a]: 1 }, desc: 'Aparte' }); }, null));
    await ir(p, 'ahorro'); const r = await p.evaluate(() => { const M = FF.ahorroMeses(App.state, U.today(), 12), P = FF.computePools(App.state, U.today()); return { M: M.map(m => [m.ym, m.total]), hoy: P.remunerada.value + P.cartera.value, t: document.querySelector('.aht .mxbig').textContent, n: document.querySelectorAll('.ahb>span').length, s: document.querySelector('.aht .ahs').innerText, v: document.querySelector('#view').innerText, out: document.documentElement.scrollWidth - innerWidth }; });
    igual(r.M, [['2026-12', 8000], ['2027-01', 8600], ['2027-02', 9250], ['2027-03', 9875]], 'final de cada mes'); euros(r.hoy, 9875, 'hoy'); euros(lee(r.t, 'EUR'), 9875, 'cabecera'); igual(r.n, 4, 'columnas'); cierto(/\+1\.875 € en 2027: 1\.800 € que hemos puesto y 75 € ganados/.test(r.s.replace(/\s+/g, ' ')), r.s); cierto(!/Nora|Hucha personal/.test(r.v), 'nada de otros'); cierto(r.out <= 0, 'no se sale');
    await p.locator('.aht').click(); const t = (await p.innerText('.modal.ficha')).replace(/\s+/g, ' '); cierto(/Hoy 5\.600 € 4\.275 € 9\.875 €/.test(t) && /dic[^ ]* 5\.000 € 3\.000 € 8\.000 €/.test(t), 'mes a mes: ' + t.slice(0, 300)); igual(errores, [], 'errores'); }
});
prueba('ahorro: el del mes se cambia desde la pantalla, el reparto está al tocarlo y quien no lleva las cuentas solo lo ve', async () => {
  for (const ancho of [390, 1440]) { const { p, errores } = await aparato({ ancho, dia: '2027-04-10' }); await ir(p, 'ahorro'); const mes = () => p.evaluate(() => document.querySelector('#view .ctc[data-f=ahorro]').closest('.panel').innerText.replace(/\s+/g, ' ')); cierto(/todavía nada, de 600 € previstos/.test(await mes()), await mes());
    await p.locator('#view [data-act=sav-edit]').click(); await p.fill('.modal [name=rem]', '150'); await p.fill('.modal [name=car]', '350'); await p.locator('.modal button', { hasText: 'Guardar' }).click(); await p.waitForTimeout(60); const t = await mes(); cierto(/de 500 € previstos/.test(t), 'cambiado: ' + t); igual(lee(t, 'En todo \\d+, EUR previstos'), await p.evaluate(() => U.sum(FF.anoPlan(App.state, 2027), r => r.ahorro)), 'el año');
    await p.locator('#view .ctc[data-f=ahorro]').click(); const f = async () => (await p.innerText('.modal.ficha')).replace(/\s+/g, ' '); let x = await f(); cierto(/Cuenta remunerada 150 €/.test(x) && /Cartera inventada 350 €/.test(x) && /De Ana 50 % 250 € De Luis 50 % 250 €/.test(x), x); await p.selectOption('.modal [data-chg=sav-split]', 'pct'); await p.waitForTimeout(60); await p.fill('.modal [data-chg=sav-pct]', '60'); await p.keyboard.press('Tab'); await p.waitForTimeout(60); x = await f(); cierto(/De Ana 60 % 300 € De Luis 40 % 200 €/.test(x), 'el reparto cambia sin salir: ' + x); igual(await p.evaluate(() => App.state.settings.savingsSplit), 'pct', 'guardado'); igual(errores, [], 'errores'); }
  const nube = OneDrive(), a = await aparato({ nube }); await alDia(a.p); const b = await aparato({ nube, quien: 'luis' }); await ir(b.p, 'ahorro'); igual(await b.p.locator('#view [data-act=sav-edit]:visible').count(), 0, 'sin cambiar'); await b.p.locator('#view .ctc[data-f=ahorro]').click(); cierto(await b.p.locator('.modal [data-chg=sav-split]').isDisabled(), 'el reparto, solo para ver'); igual(b.errores, [], 'errores');
});
prueba('ahorro: todo lo de antes sigue a mano, y se pueden apuntar valores día a día', async () => {
  for (const ancho of [390, 1440]) { const { p, errores } = await aparato({ ancho }); await ir(p, 'ahorro'); for (const x of ['val-hoy', 'int-open', 'move-open', 'sav-edit']) cierto(await p.locator('#view [data-act=' + x + ']').first().isVisible(), x); if (ancho < 700) await p.locator('.ahd summary').click(); cierto(await p.locator('#fxf label.btn').isVisible(), 'cargar los fondos'); cierto(await p.locator('#view a[href="#/anual"]').isVisible(), 'el año');
    await p.locator('#view [data-act=val-hoy]').click(); await p.fill('.modal [name=v]', '4300'); await p.locator('.modal button', { hasText: 'Guardar' }).click(); await p.waitForTimeout(60); cierto(/4\.300,00 €/.test(await p.innerText('#view')) && /9\.900 €/.test(await p.innerText('.aht')), 'valor de hoy'); cierto(await p.locator('.fxg svg').isVisible(), 'gráfica');
    await p.locator('#view [data-f=valores]').click(); cierto(await p.locator('.modal [data-act=val-export]').first().isVisible(), 'descargar'); const c = p.locator('.modal [data-val-date="2027-03-22"]'); await c.fill('4290'); await c.press('Enter'); await p.waitForTimeout(100); igual(await p.evaluate(() => [(App.state.valuations.find(v => v.date === '2027-03-22') || {}).value, !!document.querySelector('.modal.ficha'), (document.activeElement.dataset || {}).valDate]), [4290, true, '2027-03-23'], 'guardado y listo para el siguiente');
    await p.locator('[data-act=modal-close]').last().click(); await p.locator('#view [data-f=cuenta][data-id=remunerada]').click(); cierto(/De Ana/.test(await p.innerText('.modal')) && /Ver cómo ha cambiado/.test(await p.innerText('.modal')), 'de quién es y cómo ha cambiado'); igual(errores, [], 'errores'); }
});
prueba('botones: el texto queda centrado, también en los que son enlaces', async () => {
  for (const ancho of [390, 1440]) { const { p } = await aparato({ ancho }); for (const r of await p.evaluate(() => App.ROUTES.map(x => x[0]))) { await ir(p, r); const mal = await p.evaluate(() => { document.querySelectorAll('#view details').forEach(d => { d.open = true; }); return [...document.querySelectorAll('#view .btn')].filter(b => b.offsetParent && b.textContent.trim()).map(b => { const g = document.createRange(); g.selectNodeContents(b); const L = [...g.getClientRects()].filter(q => q.width > 1 && q.height > 1), R = b.getBoundingClientRect(); return [b.textContent.trim().slice(0, 30), Math.round((Math.min(...L.map(q => q.top)) + Math.max(...L.map(q => q.bottom))) / 2 - (R.top + R.bottom) / 2)]; }).filter(x => Math.abs(x[1]) > 3); }); igual(mal, [], 'descentrados en ' + r + ' a ' + ancho); } }
});

/* ---------- colores ---------- */
prueba('colores: la tarjeta de Inicio dice cómo vamos sin marrón, y los avisos se leen bien', async () => {
  const rgb = t => (t.match(/rgba?\([^)]*\)/g) || []).map(x => x.match(/[\d.]+/g).map(Number)), luz = c => c.slice(0, 3).map(x => x / 255).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0), marron = ([r, g, b, a = 1]) => a > 0.5 && r > 80 && r < 190 && g > 45 && g < 125 && b < 45;
  for (const [g, color] of [[[], 'verde'], [['viajes', 900], 'marino'], [['varios', 1900], 'granate']]) for (const ancho of [390, 1440]) { const { p, c, errores } = await aparato({ ancho, dia: '2027-03-28' }); if (g.length) await gasto(p, 'col', g[1], { subId: g[0] }); await ir(p, 'inicio');
    const f = rgb(await p.evaluate(() => getComputedStyle(document.querySelector('.hero')).backgroundImage)), [r, v, b] = f[0]; igual(r > v && r > b ? 'granate' : b > v && b > r ? 'marino' : 'verde', color, 'fondo con ' + JSON.stringify(g)); for (const x of f) cierto(1.05 / (luz(x) + 0.05) >= 4.5, 'el texto blanco se lee sobre ' + x);
    for (const r of await p.evaluate(() => App.ROUTES.map(x => x[0]))) { await ir(p, r); const m = await p.evaluate(() => { document.querySelectorAll('#view details').forEach(d => { d.open = true; }); return [...document.querySelectorAll('#view *')].filter(e => e.offsetParent && !e.closest('svg')).map(e => { const s = getComputedStyle(e); return [e.className + ' «' + e.textContent.trim().slice(0, 30) + '»', s.color, s.backgroundColor, s.backgroundImage]; }); }); const mal = m.filter(x => x.slice(1).some(t => rgb(t).some(marron))); cierto(!mal.length, 'marrón en «' + r + '»: ' + mal.slice(0, 3).map(x => x.join(' ')).join(' | ')); }
    igual(errores || [], [], 'errores'); await c.close(); }
});

/* ---------- gráficos de Inicio ---------- */
prueba('inicio: los gráficos dicen lo mismo que las cifras', async () => {
  const { p, errores } = await aparato({ ancho: 1440 }); const avisos = []; p.on('console', m => { if (m.type() === 'warning') avisos.push(m.text()); });
  const mira = () => p.evaluate(() => { const n = x => Number(String(x).replace(/[^0-9]/g, '')), q = s => document.querySelector(s); const tips = [...document.querySelectorAll('.homeg .hit')].map(e => e.dataset.tip).filter(t => /Gastado/.test(t)); return { barra: n(q('.rleg b').textContent), ritmo: n(tips[tips.length - 1].split('|')[1]), casilla: n(q('.tiles4 .tile4:nth-child(2) .v').textContent), anillo: n(q('.donut .dnum').textContent), partes: [...document.querySelectorAll('.dlegend b')].reduce((s, e) => s + n(e.textContent), 0), hucha: [...document.querySelectorAll('.grid2 .hit')].map(e => n(e.dataset.tip.split('|')[1])), prev: FF.forecast12(App.state, {}).rows.map(r => Math.round(r.hucha)) }; });
  await ir(p, 'inicio'); await p.evaluate(() => App.render()); for (let i = 0; i < 2; i++) { const r = await mira(); igual(r.ritmo, r.barra, 'cómo va el gasto'); igual(r.anillo, r.casilla, 'en qué se va el dinero'); igual(r.partes, r.casilla, 'las partes'); igual(r.hucha, r.prev, 'la hucha mes a mes'); await gasto(p, 'mas' + i, 137); await p.evaluate(() => App.render()); }
  await p.locator('.homeg .hit').nth(4).hover(); cierto(/Día 5/.test(await p.innerText('#gtip')), 'la cifra del día'); igual(avisos, [], 'avisos'); igual(errores || [], [], 'errores');
});

/* ---------- archivos ---------- */
/* saldo de la persona que pasa el dinero al ahorro y a la hucha: con los cobros de abril apuntados el día 28 */
const conCobros = (p, saldo) => p.evaluate(saldo => { App.mutate(() => { const s = App.state; if (saldo != null) FF.account(s, 'cc_b').track = { date: '2027-03-30', balance: saldo, checked: '2027-03-30', min: 100 };
  FF.adults(s).forEach((a, i) => FF.addMovement(s, { type: 'ingreso', incomeKind: 'nomina', date: '2027-03-28', month: '2027-04', amount: s.incomePlan['2027-04'][a.id].amount, personId: a.id, recurringId: i ? 'rec_nom_b' : 'rec_nom_a', desc: 'Nómina' }, { allowDuplicate: true })); }, null); location.hash = '#/inicio'; App.render(); }, saldo);
const escribe = async (p, v) => { await p.fill('#sl-in', v); await p.locator('[data-act=sl-ok]').click(); await p.waitForTimeout(60); };
prueba('saldo: el día del cierre se pregunta, dice si le llega y no cambia ningún importe', async () => {
  const { p, errores } = await aparato({ dia: '2027-03-31', hora: '21:00' }); await ir(p, 'inicio'); igual(await p.locator('#sl-in').count(), 0, 'sin los cobros apuntados no se pregunta'); await conCobros(p); const importes = () => p.locator('.fm .mv .a').allInnerTexts(); const antes = await importes();
  await escribe(p, '2.280,00'); const t = await p.innerText('.fm .sl'); cierto(/A Luis le llega abril/.test(t) && /310 €/.test(t), 'le llega: ' + t); igual(await importes(), antes, 'importes');
  igual(await p.evaluate(() => { const e = FF.ccAfterSteps(App.state, FF.account(App.state, 'cc_b'), '2027-04'); return [e.now, e.trans, e.ahorro, e.after, e.entra, e.gastos, e.end]; }), [2280, 245, -1490, 1035, 0, -725, 310], 'la cuenta hecha a mano');
  for (const k of ['trans', 'hucha', 'ahorro']) { await p.locator('.fm .btn[data-act=ms-' + k + ']').click(); await p.waitForTimeout(40); igual(await p.evaluate(() => { const e = FF.ccAfterSteps(App.state, FF.account(App.state, 'cc_b'), '2027-04'); return e.end; }), 310, 'tras ' + k + ' sale lo mismo'); }
  euros(await p.evaluate(() => FF.ccMonthEnd(App.state, FF.account(App.state, 'cc_b'), '2027-04-01').end), 310, 'lo que queda con todo hecho'); euros(await hucha(p), 1490, 'hucha'); igual(errores, [], 'errores');
});
prueba('saldo: si no llega lo avisa, y «Ahora no» deja seguir', async () => {
  const { p } = await aparato({ dia: '2027-03-31', hora: '21:00' }); await conCobros(p); await p.locator('[data-act=sl-no]').click(); igual(await p.locator('.fm .sl').count(), 0, 'ahora no'); igual(await p.locator('.fm .btn[data-act^=ms-]').count(), 3, 'botones');
  const o = await aparato({ dia: '2027-03-31', hora: '21:00' }); await conCobros(o.p, 1850); await escribe(o.p, '1850'); const t = await o.p.innerText('.fm .sl'); cierto(/faltarían 120 €/.test(t) && /Ana le pase 120 €/.test(t), t); igual(await o.p.evaluate(() => App.state.movements.filter(m => m.type === 'ajuste').length), 0, 'si cuadra no se apunta nada');
});
prueba('saldo: lo apuntan los dos a la vez y queda una vez; cada uno solo ve su botón', async () => {
  const nube = OneDrive(), a = await aparato({ nube, dia: '2027-03-31', hora: '21:00' }); await conCobros(a.p, 1850); await alDia(a.p); const b = await aparato({ nube, quien: 'luis', dia: '2027-03-31', hora: '21:00' }); await ir(b.p, 'inicio');
  await escribe(a.p, '1800'); await escribe(b.p, '1800'); for (const x of [a, b, a, b]) await alDia(x.p); for (const x of [a, b]) { igual(await x.p.evaluate(() => App.state.movements.filter(m => m.type === 'ajuste').map(m => m.amount)), [50], 'un ajuste'); euros(await x.p.evaluate(() => FF.ccBalance(App.state, FF.account(App.state, 'cc_b')).value), 1800, 'saldo'); igual(await x.p.locator('#sl-in').count(), 0, 'ya no se pregunta'); }
});
prueba('saldo: al empezar hoy, lo de hoy ya apuntado no se resta y lo de después sí', async () => {
  const { p } = await aparato(); const g = n => p.evaluate(n => { FF.addMovement(App.state, { type: 'gasto', date: U.today(), subId: 'supermercado', amount: n, personId: App.state.members[1].id, accountId: 'cc_b', desc: 'Compra' + n }, { allowDuplicate: true }); return FF.ccBalance(App.state, FF.account(App.state, 'cc_b')); }, n);
  await g(20); await p.evaluate(() => FF.ccStart(App.state, FF.account(App.state, 'cc_b'), 500, U.today())); euros((await g(30)).value, 470, 'saldo');
});
/* «Lo que nos debemos» tiene que decir siempre lo mismo que Inicio */
const nd = async p => { const t = (await p.innerText('.nd-a')).replace(/\s+/g, ' '), m = t.match(/(Ana|Luis) deb(?:e|ía) a (?:Ana|Luis) ([\d.,]+) €/); return m ? (m[1] === 'Luis' ? 1 : -1) * Number(m[2].replace(/\./g, '').replace(',', '.')) : /En paz/.test(t) ? 0 : NaN; };
const ndMovs = p => p.locator('.nd-b .mvs .r').evaluateAll(l => l.map(x => x.textContent.replace(/[✓\s]/g, '')).sort());
const fmMovs = p => p.evaluate(() => [...document.querySelectorAll('.fm .mv')].map(x => (x.querySelector('.t').textContent + x.querySelector('.a').textContent).replace(/\s/g, '')).sort());
const sumaDet = p => p.evaluate(() => { const v = [...document.querySelectorAll('.nd-a .compr')].map(x => x.querySelector('.num').textContent.trim()).map(t => (/^[−-]/.test(t) ? -1 : 1) * Number(t.replace(/[^\d,]/g, '').replace(',', '.'))); return [U.round2(U.sum(v.slice(0, -1))), v[v.length - 1]]; });
prueba('entre nosotros: la misma cifra y los mismos movimientos que Inicio, antes, durante y después', async () => {
  await Promise.all([[705, null], [705, 'ahorro'], [705, 'cuenta'], [100, 'ahorro'], [-100, 'ahorro'], [-705, 'cuenta'], [0, null]].map(async ([deuda, modo], i) => { const q = deuda + ' ' + modo; const { p, c, errores } = await aparato({ dia: '2027-03-31', hora: '21:00', ancho: i % 2 ? 1440 : 390 }); await conDeuda(p, deuda); if (modo) await elegir(p, modo);
    const compara = async (debe, que) => { await ir(p, 'inicio'); await p.evaluate(() => document.querySelectorAll('.fm details').forEach(d => { d.open = true; })); const a = await fmMovs(p); await p.evaluate(() => { location.hash = '#/liquidacion'; }); await p.waitForSelector('.nd-a'); igual(await ndMovs(p), a, 'movimientos, ' + que + ' ' + q); euros(await nd(p), debe, 'cifra, ' + que + ' ' + q); const [x, y] = await sumaDet(p); euros(x, y, 'el desglose suma, ' + que + ' ' + q); euros(Math.abs(y), Math.abs(debe), 'y acaba en la cifra, ' + que + ' ' + q); igual(await p.locator('.nd [data-act^=ms-],.nd [data-chg]').count(), 0, 'aquí no se marca nada'); };
    const debe = () => p.evaluate(() => FF.monthTransfer(App.state, '2027-04').prevNet); await compara(deuda, 'sin hacer'); await ir(p, 'inicio'); await p.evaluate(() => A['ms-ahorro']()); await compara(await debe(), 'a medias'); await ir(p, 'inicio'); for (const k of ['hucha', 'trans']) await p.evaluate(k => A['ms-' + k](), k); await compara(modo ? 0 : deuda, 'hecho');
    if (modo === 'ahorro') { const t = await p.innerText('#view'); cierto(/ya están en el ahorro de/.test(t), 'dice dónde ha ido ' + q); if (deuda === 705) cierto(!/245,00 €\s*de Ana a Luis/.test(t) && !/Ana → Luis/.test(await p.innerText('.nd-b .mvs')), 'no inventa una transferencia'); }
    await p.clock.setFixedTime(new Date('2027-04-02T10:00:00+02:00')); await p.evaluate(() => { App.ym = '2027-04'; App.render(); }); euros(await nd(p), modo ? 0 : deuda, 'dos días después ' + q); await gasto(p, 'abril', 50); await p.waitForTimeout(60); euros(await nd(p), (modo ? 0 : deuda) + 25, 'una compra nueva suma su mitad ' + q);
    euros(await nd(p), await p.evaluate(() => { const c = U.clone(App.state); FF.pendingRecurring(c, '2027-04').filter(m => m.type === 'aportacion' || (FF.sub(c, m.subId) || {}).advance).forEach(m => c.movements.push(FF.prepareMovement(c, m))); return FF.runningBalance(c, '2027-04', '2027-04').saldoA; }), 'igual que el saldo de siempre con lo fijo ya apuntado ' + q); igual(errores, [], 'errores'); await c.close(); }));
});
prueba('entre nosotros: antes del último día no hay movimientos, y los meses pasados siguen', async () => {
  const { p } = await aparato({ dia: '2027-03-24' }); await ir(p, 'liquidacion'); euros(await nd(p), await p.evaluate(() => FF.deudaHoy(App.state).net), 'cifra'); cierto(!/podría devolver/.test(await p.innerText('#view')), 'sin orientación de devolver');
  await p.clock.setFixedTime(new Date('2027-03-28T10:00:00+02:00')); await p.evaluate(() => App.render()); cierto(/Todavía no hay que mover nada. El 31 saldrán/.test(await p.innerText('.nd-b')), 'lo dice'); euros(await nd(p), await p.evaluate(() => FF.monthTransfer(App.state, '2027-04').prevNet), 'la de «Fin de mes»');
  await p.evaluate(() => { document.querySelectorAll('#view details').forEach(d => { d.open = true; }); }); const f = await p.evaluate(() => FF.runningBalance(App.state, '2027-02', '2027-02').saldoA), t = (await p.innerText('.nd-c')).replace(/\s+/g, ' '), m = /Febrero[^€]*?([\d.,]+) €/i.exec(t); cierto(m && Math.abs(aNum(m[1]) - Math.abs(f)) < 1, 'lo que se debía al acabar febrero, en «Ver los meses»: ' + t.slice(0, 300));
});
prueba('saldo: un recibo apuntado con fecha de mañana no baja el saldo de hoy, pero sí el de final de mes', async () => {
  const { p } = await aparato(); const ve = (cc, d) => p.evaluate(([cc, d]) => { const e = FF.ccMonthEnd(App.state, FF.account(App.state, cc), d); return [e.now, e.end]; }, [cc, d]);
  const recibo = (cc, i, date, month) => p.evaluate(([cc, i, date, month]) => { FF.addMovement(App.state, { id: 'rm' + cc + date, type: 'gasto', date, month, subId: 'seguro', amount: 90, personId: App.state.members[i].id, accountId: cc, desc: 'Recibo' }, { allowDuplicate: true }); }, [cc, i, date, month]);
  for (const [cc, i] of [['cc_b', 1], ['cc_a', 0]]) for (const orden of ['antes', 'después']) {
    await p.evaluate(([cc]) => { App.state.movements = App.state.movements.filter(m => !/^rm/.test(m.id)); FF.ccStart(App.state, FF.account(App.state, cc), 1000, U.today()); }, [cc]); const [, sin] = await ve(cc);
    await recibo(cc, i, '2027-03-25', '2027-03'); if (orden === 'antes') await p.evaluate(cc => FF.ccStart(App.state, FF.account(App.state, cc), 1000, U.today()), cc);
    igual(await ve(cc), [1000, sin - 90], cc + ' hoy, saldo puesto ' + (orden === 'antes' ? 'después del recibo' : 'antes del recibo')); igual(await ve(cc, '2027-03-25'), [910, sin - 90], cc + ' mañana'); }
  const [, e0] = await ve('cc_a'); await recibo('cc_a', 0, '2027-03-30', '2027-04'); await recibo('cc_a', 0, '2027-04-02', '2027-03'); igual((await ve('cc_a'))[1], e0, 'lo del mes que viene no cuenta en este');
  await p.evaluate(() => ccAjustar(FF.account(App.state, 'cc_b'), U.today(), FF.ccBalance(App.state, FF.account(App.state, 'cc_b')).value - 990)); igual((await ve('cc_b'))[0], 990, 'al cuadrar no se cuenta el recibo de mañana'); euros(await p.evaluate(() => App.state.movements.find(m => m.type === 'ajuste').amount), 10, 'diferencia');
});
prueba('saldo: en fin de mes también cuenta un recibo apuntado para el mes que empieza', async () => {
  const { p } = await aparato({ dia: '2027-03-31', hora: '21:00' }); await conCobros(p, 2280); const mira = () => p.evaluate(() => { const e = FF.ccAfterSteps(App.state, FF.account(App.state, 'cc_b'), '2027-04'); return [e.now, e.after, e.gastos, e.end]; }); igual(await mira(), [2280, 1035, -725, 310], 'sin recibo');
  for (const [id, date] of [['r1', '2027-04-01'], ['r2', '2027-04-05']]) await p.evaluate(([id, date]) => FF.addMovement(App.state, { id, type: 'gasto', date, month: '2027-04', subId: 'seguro', amount: 50, personId: App.state.members[1].id, accountId: 'cc_b', desc: 'Recibo' }, { allowDuplicate: true }), [id, date]); igual(await mira(), [2280, 1035, -825, 210], 'con dos recibos');
});
/* ---------- compras del supermercado: la tienda, los productos y los importes son inventados ---------- */
const TIENDA = { nombre: 'Súper Uno', busca: 's[uú]per uno', desde: '2027-03', base: 'supermercado', bolsa: ['supermercado', 'bebe', 'gato'], otro: 'resto', opciones: ['ropa', 'regalo'],
  grupos: [{ id: 'bebe', n: 'Bebé', sub: 'bebe' }, { id: 'gato', n: 'Gato', sub: 'gato' }, { id: 'resto', n: 'Lo demás' }, { id: 'ropa', n: 'Ropa', suelto: true }, { id: 'regalo', n: 'Regalo', sub: 'varios', suelto: true }, { id: 'bazar', n: 'Bazar', pide: true }], reglas: [['bazar', '-0\\d{6}$'], ['bebe', 'BOLQUERS'], ['gato', '\\bGAT\\b'], ['resto', 'LINEA|BANANA|\\bPA\\b|LLET']] };
const CAMBIO = { cambio: 1, id: 'compras-1', titulo: 'Compras', tipos: [{ id: 'bebe', cat: 'otros', como: 'supermercado', nombre: 'Bebé' }, { id: 'gato', cat: 'otros', como: 'bares', nombre: 'Gato' }],
  presupuesto: [{ tipo: 'supermercado', desde: '2027-03', de: 800, a: 650 }, { tipo: 'bebe', desde: '2027-03', de: 0, a: 110 }, { tipo: 'gato', desde: '2027-03', de: 0, a: 40 }],
  compras: { cfg: TIENDA, tickets: [{ d: '2027-01-10', h: '10:00', t: 500, l: [['PA', 200, 50, 250], ['LLET', 300, 0, 300]] }] } };
const activa = p => p.evaluate(c => { App.mutate(() => FF.applyCambio(App.state, FF.readCambio(JSON.stringify(c))), null); }, CAMBIO);
const TICKET = (prod, total, pie = '0001   000001/01          24.03.27   11.18') => [' '.repeat(39) + 'EUR', ...prod, '-'.repeat(42), 'Total' + total.padStart(33), '', pie];
const linea = (n, v, l = 'B') => n.padEnd(40 - v.length) + v + ' ' + l;
const COMPRA = TICKET([linea('BOLQUERS TALLA 2', '30,00', 'C'), linea('PINSO GAT', '12,00'), linea('LÍNEA 0% SABORS  1,50x   2', '3,00', 'A'), '     Desc.'.padEnd(35) + '-0,50', linea('BANANA', '5,50', 'A')], '50,00');
/* dibuja un ticket con las letras de muestra de la app, como la imagen que da la tienda */
const dibuja = (p, L, esc = 1) => p.evaluate(([L, esc]) => { const c = document.createElement('canvas'); c.width = 1080; c.height = 400 + L.length * 46 + 300; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); const D = x.getImageData(0, 0, c.width, c.height), b = atob(FF.LETRAS.d), K = Array.from(FF.LETRAS.k);
  L.forEach((l, k) => Array.from(l).forEach((ch, i) => { const q = K.indexOf(ch); if (q < 0) return; const X = Math.round(57.4 + i * 23.524 - 4), Y = Math.round(300 + k * 45.815); for (let j = 0; j < 576; j++) { const v = b.charCodeAt(q * 576 + j); [v >> 4, v & 15].forEach((t, z) => { const n = 2 * j + z, o = 4 * ((Y + Math.floor(n / 24)) * c.width + X + n % 24), g = 255 - t * 17; for (const r of [0, 1, 2]) D.data[o + r] = Math.min(D.data[o + r], g); }); } })); x.putImageData(D, 0, 0);
  const e = document.createElement('canvas'); e.width = Math.round(c.width * esc); e.height = Math.round(c.height * esc); const y = e.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, e.width, e.height); return e.toDataURL('image/png').split(',')[1]; }, [L, esc]);
const carga = async (p, L, esc) => { await ir(p, 'compras'); await p.setInputFiles('#comfile', [{ name: 'ticket.png', mimeType: 'image/png', buffer: Buffer.from(await dibuja(p, L, esc), 'base64') }]); await p.waitForFunction(() => !App._comLee && (App.com.cola.length || App.com.fallos.length || document.querySelector('.toast'))); await p.waitForTimeout(80); };
const comp = p => p.evaluate(() => App.state.movements.filter(m => m.month === '2027-03' && (m.id === 'c1' || m.tkDe || m.id.startsWith('h'))).map(m => [m.subId, m.amount, m.personId === App.state.members[0].id]).sort());
const dinero = p => p.evaluate(() => { const st = App.state, t = U.today(), M = FF.monthStatus(st, '2027-03', t); return [M.tope, M.spend, M.gastado, FF.monthLibre(st, '2027-03', t), FF.monthTransfer(st, '2027-04').net, FF.auditState(st).length]; });
prueba('compras: sin los datos de la tienda, la app es la de siempre', async () => {
  const { p } = await aparato({ ancho: 1200 }); cierto(!/Compras/.test(await p.innerText('#nav')), 'no sale en el menú'); igual(await p.evaluate(() => FF.budgetRows(App.state, '2027-03', U.today()).some(r => r.juntos || r.lim != null)), false, 'sin bolsa común');
  await activa(p); cierto(/Compras del Súper Uno/.test(await p.innerText('#nav')), 'con ellos, sí');
});
prueba('compras: el cambio preparado reparte el presupuesto sin cambiar el total ni los meses terminados', async () => {
  const { p } = await aparato(); const ve = () => p.evaluate(() => ['2027-01', '2027-02', '2027-03', '2027-12'].map(m => FF.monthSummary(App.state, m).presupuestoVigente)); const a = await ve(), d = await dinero(p); await activa(p); igual(await ve(), a, 'total del presupuesto'); igual(await dinero(p), d, 'dinero del mes');
  igual(await p.evaluate(() => ['supermercado', 'bebe', 'gato'].map(x => [FF.budgetVal(App.state, '2027-02', x, 'current'), FF.budgetVal(App.state, '2027-03', x, 'current')])), [[800, 650], [0, 110], [0, 40]], 'importes'); igual(await p.evaluate(() => App.state.tickets.length), 1, 'historial');
  igual(await p.evaluate(c => { try { FF.readCambio(JSON.stringify(c)); return 'vale'; } catch (e) { return 'no'; } }, Object.assign({}, CAMBIO, { compras: { cfg: TIENDA, tickets: [{ d: '2027-01-10', t: 1, l: [['PA', 2]] }] } })), 'no', 'un historial que no cuadra');
});
prueba('compras: lee el ticket de la imagen, también a otro tamaño, y no acepta uno que no cuadra', async () => {
  const { p, errores } = await aparato(); await activa(p);
  for (const e of [1, 0.75]) { await carga(p, COMPRA, e); igual(await p.evaluate(() => App.com.cola.map(t => [t.d, t.h, t.t, t.l])), [['2027-03-24', '11:18', 5000, [['BOLQUERS TALLA 2', 3000, 0, 3000, 0], ['PINSO GAT', 1200, 0, 1200, 0], ['LÍNEA 0% SABORS', 250, 50, 150, 0], ['BANANA', 550, 0, 550, 0]]]], 'lo leído a tamaño ' + e); }
  await carga(p, TICKET([linea('BANANA', '5,50', 'A')], '5,60')); igual(await p.evaluate(() => [App.com.cola.length, App.state.tickets.length]), [0, 1], 'no se guarda nada'); cierto(/suman 5,50.€ y el total es 5,60/.test(await p.innerText('#view')), 'dice por qué'); igual(errores, [], 'errores');
});
prueba('compras: repartir no cambia el total, quién paga ni el dinero del mes, y se puede deshacer', async () => {
  const { p } = await aparato(); await activa(p); await gasto(p, 'c1', 50, { desc: 'Súper Uno' }); const d = await dinero(p); await ir(p, 'presupuesto'); cierto(/Falta un ticket, 50,00.€ por repartir/.test(await p.innerText('#view')), 'aviso de que falta');
  await carga(p, COMPRA); await p.click('[data-act=com-si]'); igual(await comp(p), [['bebe', 30, true], ['gato', 12, true], ['supermercado', 8, true]], 'el reparto'); igual(await dinero(p), d, 'dinero del mes'); await ir(p, 'presupuesto'); cierto(!/por repartir/.test(await p.innerText('#view')), 'ya no falta');
  igual(await p.evaluate(() => [FF.suggestFromDesc(App.state, 'Súper Uno').subId, FF.subForEstab(App.state, 'Súper Uno').subId]), ['supermercado', 'supermercado'], 'Apuntar sigue proponiendo el supermercado');
  await carga(p, COMPRA); igual(await p.evaluate(() => [App.com.cola.length, App.state.tickets.length]), [0, 2], 'el mismo ticket no entra dos veces');
  await p.evaluate(() => A['com-ver']({ dataset: { id: App.state.tickets.find(t => t.mv).id } })); await p.waitForTimeout(100); await p.evaluate(() => A['com-g']({ dataset: { i: '3', g: 'gato' } })); await p.click('[data-act=com-si]'); igual(await comp(p), [['bebe', 30, true], ['gato', 17.5, true], ['supermercado', 2.5, true]], 'corregido a mano'); igual(await p.evaluate(() => FF.tkClas(App.state)('BANANA')), 'gato', 'se recuerda');
  await p.evaluate(() => App.mutate(() => FF.tkQuitar(App.state, App.state.tickets.find(t => t.mv)), null)); igual(await comp(p), [['supermercado', 50, true]], 'deshecho'); igual(await dinero(p), d, 'dinero del mes');
});
prueba('compras: con tickets sin cargar, los tipos de la bolsa se cubren entre ellos y solo avisa si se pasan juntos', async () => {
  const { p } = await aparato(); await activa(p); const ve = () => p.evaluate(() => { const R = FF.budgetRows(App.state, '2027-03', U.today()).filter(r => r.juntos); return [R.map(r => [r.subId, r.norm, r.lim, r.status]), FF.alerts(App.state, '2027-03', U.today()).filter(a => /Supermercado/.test(a.title)).map(a => a.title), FF.auditState(App.state).length, FF.coverable(App.state, '2027-03', U.today()).items.filter(x => x.grp === 'extra').length]; });
  await gasto(p, 'c1', 20, { desc: 'Súper Uno' }); const [r, a, au, ex] = await ve(); igual(r.map(x => x.slice(0, 3)).sort(), [['bebe', 0, 58.67], ['gato', 0, 21.33], ['supermercado', 720, 720]], '720 de 650: lo cubren los otros'); igual([a.filter(x => /supera/.test(x)), au, ex], [[], 0, 0], 'sin avisos de más');
  await ir(p, 'presupuesto'); await p.evaluate(() => { App.render(); }); cierto(/70.€ los cubre lo que queda en los otros/.test(await p.innerText('.qcols')), 'se explica');
  await gasto(p, 'c2', 180, { desc: 'Súper Uno' }); const [r2, a2, au2] = await ve(); euros(r2.reduce((s, x) => s + x[2], 0), 800, 'la suma sigue siendo el presupuesto'); igual(a2.length, 1, 'un solo aviso'); cierto(/juntos, supera/.test(a2[0]), a2[0]); igual(au2, 0, 'cuentas');
});
prueba('compras: lo apartado a mano se respeta, lo dudoso se pregunta y un mes terminado no cambia', async () => {
  const { p } = await aparato(); await activa(p); await gasto(p, 'c1', 30, { desc: 'Súper Uno' }); await gasto(p, 'h1', 20, { desc: 'Súper Uno - regalo', subId: 'varios' }); const B = (n, v) => linea(n, v, 'C');
  await carga(p, TICKET([B('JOGUINES-0523711', '20,00'), B('SAMARRETA-0523712', '10,00'), B('BOLQUERS TALLA 2', '15,00'), B('BANANA', '5,00')], '50,00')); igual(await p.locator('.cpreg').count(), 2, 'preguntas'); cierto(await p.locator('[data-act=com-si]').isDisabled(), 'no reparte sin respuesta'); igual(await p.locator('.cpreg .chipbtn.on').allInnerTexts(), ['Regalo'], 'lo apartado ya está contestado');
  await p.locator('.cpreg').nth(1).locator('[data-g=ropa]').click(); await p.click('[data-act=com-si]'); igual(await comp(p), [['bebe', 15, true], ['supermercado', 15, true], ['varios', 20, true]], 'reparto'); igual(await p.evaluate(() => Object.keys(App.state.ticketCfg.prod)), [], 'los regalos no se recuerdan');
  await p.evaluate(() => { App.state.closed.push('2027-03'); }); const antes = await comp(p); igual(await p.evaluate(() => { try { FF.tkQuitar(App.state, App.state.tickets.find(t => t.mv)); return 'cambia'; } catch (e) { return 'no'; } }), 'no', 'mes terminado');
  await carga(p, TICKET([B('BOLQUERS TALLA 2', '9,00')], '9,00')); await p.click('[data-act=com-si]'); igual(await comp(p), antes, 'un ticket tarde no cambia el mes'); igual(await p.evaluate(() => App.state.tickets.length), 3, 'pero queda para mirar');
});
prueba('compras: una compra apuntada entera en otro tipo de gasto se queda ahí', async () => {
  const { p } = await aparato(); await activa(p); await gasto(p, 'h1', 50, { desc: 'Súper Uno - regalo', subId: 'varios' }); await carga(p, COMPRA); cierto(/ya está apuntada entera en «Otros gastos»/.test(await p.innerText('#view')), 'lo dice'); await p.click('[data-act=com-si]'); igual(await comp(p), [['varios', 50, true]], 'no cambia');
  await p.evaluate(() => App.mutate(() => FF.tkQuitar(App.state, App.state.tickets.find(t => t.mv)), null)); igual(await comp(p), [['varios', 50, true]], 'ni al quitar el ticket');
});
prueba('compras: lo que la app no reconoce se pregunta, no se reparte sin contestar y se recuerda', async () => {
  const T = (pie) => TICKET([linea('GALETES MEL', '4,00'), linea('LLET GAT', '6,00'), linea('BANANA', '5,00', 'A')], '15,00', pie), p = (await aparato({ dia: '2027-03-25' })).p; await activa(p); await p.evaluate(() => App.mutate(() => { FF.addMovement(App.state, { id: 'c1', type: 'gasto', date: '2027-03-22', amount: 15.2, subId: 'supermercado', personId: App.state.members[0].id, desc: 'Súper Uno', source: 'personal' }); return true; }, null)); const antes = await dinero(p);
  await carga(p, T()); const ver = () => p.evaluate(() => [[...document.querySelectorAll('.cpreg b')].map(x => x.textContent), (document.querySelector('[data-act=com-si]') || {}).disabled]);
  let v = await ver(); cierto(v[0].length === 3 && /Cuál de estos/.test(v[0][0]) && /Galetes/i.test(v[0][1]) && /Llet gat/i.test(v[0][2]) && v[1] === true, 'pregunta el gasto y los dos productos: ' + JSON.stringify(v));
  await p.click('[data-act=com-ap]'); await p.click('.cpreg [data-i="0"][data-g=bebe]'); cierto((await ver())[1] === true, 'con una sin contestar no se reparte'); await p.click('.cpreg [data-i="1"][data-g=gato]'); await p.click('[data-act=com-si]'); await p.waitForTimeout(80);
  const c = await comp(p); igual(c.map(x => x.slice(0, 2)), [['bebe', 4], ['gato', 6], ['supermercado', 5.2]], 'reparto con lo contestado'); igual(await dinero(p), antes, 'dinero del mes');
  await carga(p, T('0001   000002/01          25.03.27   10.05')); v = await ver(); igual(v, [[], false], 'la segunda vez no pregunta');
});
prueba('compras: lo que se deja sin contestar o fue un regalo se vuelve a preguntar', async () => {
  const T = pie => TICKET([linea('GALETES MEL', '4,00'), linea('BANANA', '5,00', 'A')], '9,00', pie), p = (await aparato({ dia: '2027-03-25' })).p; await activa(p); await p.evaluate(() => App.mutate(() => { ['2027-03-23', '2027-03-24'].forEach((d, i) => FF.addMovement(App.state, { id: 'c' + (i + 1), type: 'gasto', date: d, amount: 9, subId: 'supermercado', personId: App.state.members[0].id, desc: 'Súper Uno', source: 'personal' })); return true; }, null));
  const n = () => p.evaluate(() => document.querySelectorAll('.cpreg').length); await carga(p, T('0001   000001/01          23.03.27   09.00')); igual(await n(), 1, 'pregunta'); await p.click('[data-act=com-entero]'); await p.waitForTimeout(80);
  await p.evaluate(() => App.go('compras', { ver: 'ticket', id: App.state.tickets.find(t => t.d === '2027-03-23').id })); igual(await n(), 1, 'al volver a abrirlo sigue la pregunta');
  await carga(p, T('0001   000002/01          24.03.27   09.00')); igual(await n(), 1, 'en el siguiente ticket también'); await p.click('.cpreg [data-g=regalo]'); await p.click('[data-act=com-si]'); await p.waitForTimeout(80);
  await carga(p, T('0001   000003/01          25.03.27   09.00')); igual(await n(), 1, 'tras un regalo, vuelve a preguntar');
});
prueba('compras: los dos móviles cargan el mismo ticket a la vez y se reparte una vez', async () => {
  const nube = OneDrive(); const a = await aparato({ nube }); await activa(a.p); await gasto(a.p, 'c1', 50, { desc: 'Súper Uno' }); await alDia(a.p); const b = await aparato({ nube, quien: 'luis' }); await alDia(b.p);
  for (const x of [a, b]) { await carga(x.p, COMPRA); await x.p.click('[data-act=com-si]'); } await alDia(a.p); await alDia(b.p); await alDia(a.p);
  for (const x of [a, b]) { igual(await comp(x.p), [['bebe', 30, true], ['gato', 12, true], ['supermercado', 8, true]], 'reparto'); igual(await x.p.evaluate(() => App.state.tickets.length), 2, 'tickets'); }
});
/* ---------- nuestro año: ingresos, gastos, hucha y ahorro en una pantalla ---------- */
const celda = (que, quien, ym) => `.anot input[data-chg="${que}"][${que === 'anual-inc' ? 'data-p' : 'data-sub'}="${quien}"][data-ym="${ym}"]`;
const plan = (p, y) => p.evaluate(y => FF.anoPlan(App.state, y).map(r => ({ ym: r.ym, entra: r.entra, gastos: r.gastos, hucha: r.hucha, ahorro: r.ahorro, libre: r.libre, mano: r.aMano })), y);
const verAno = async (p, y) => { await ir(p, 'anual'); await p.click('[data-act=anual-year][data-y="' + y + '"]'); };
prueba('año: la tabla dice lo mismo que Presupuesto, la previsión y la hucha de cada mes', async () => {
  const { p } = await aparato({ ancho: 1440 }); await verAno(p, 2027); await p.click('[data-act=anual-todo]');
  const D = await p.evaluate(() => { const num = t => t === '·' || t === '' ? 0 : Number(t.replace(/\./g, '').replace(',', '.').replace('−', '-')), T = {}; document.querySelectorAll('.anot tbody tr').forEach(tr => { T[tr.cells[0].innerText.replace(/^[▸▾]/, '').replace('Añadir', '').trim()] = [...tr.cells].slice(1).map(c => num(c.querySelector('input') ? c.querySelector('input').value || '0' : c.innerText.trim())); });
    const F = FF.forecast12(App.state, { to: '2027-12' }).rows, P = {}; ['2027-04', '2027-08', '2027-12'].forEach(m => { App.setMonth(m); App.go('presupuesto'); P[m] = FF.monthPlanNow(App.state, m, U.today()); }); return { T, F, P }; });
  for (let i = 3; i < 12; i++) { const f = D.F[i - 2]; for (const [n, k] of [['Entra', 'entra'], ['Gastos', 'gastos'], ['A la hucha', 'reserva'], ['Ahorro', 'ahorro'], ['Quedará en la hucha', 'hucha']]) cierto(Math.abs(D.T[n][i] - f[k]) <= 0.5, n + ' de ' + f.ym + ': tabla ' + D.T[n][i] + ', previsión ' + f[k]); }
  for (const m in D.P) { const i = Number(m.slice(5)) - 1; igual([D.T.Entra[i], D.T.Gastos[i], D.T.Ahorro[i], D.T['Sobra o falta'][i]], [D.P[m].entra, D.P[m].gastos, D.P[m].ahorro, D.P[m].libre], 'Presupuesto de ' + m); }
  igual(D.T.Ana[4] + D.T.Luis[4] + D.T['Otros ingresos'][4], D.T.Entra[4], 'los ingresos suman'); igual(['Vivienda', 'Alimentación', 'Transporte', 'Ocio', 'Otros'].reduce((a, k) => a + D.T[k][4], 0), D.T.Gastos[4], 'los grupos suman'); igual(D.T.Gastos[12], 30000, 'total del año');
});
prueba('año: preparar uno nuevo como acaba el anterior, con el ahorro calculado, y cambiarlo', async () => {
  const s = await (async () => { const { p, c } = await aparato(); const x = await p.evaluate(() => { const s = U.clone(App.state); s.settings.savingsSplit = 'capacidad'; Object.keys(s.incomePlan).filter(m => m > '2027-12').forEach(m => { delete s.incomePlan[m]; delete s.budget.current[m]; }); s.budget.current['2028-01'] = { alquiler: 900 }; ['2027-09', '2027-10', '2027-11', '2027-12'].forEach(m => { s.budget.current[m].internet = 60; }); return s; }); await c.close(); return x; })();
  const { p, errores } = await aparato({ ancho: 1440, estado: s }); const a27 = await plan(p, 2027); await verAno(p, 2028); const [A, B] = s.members.map(m => m.id);
  cierto(/Faltan los ingresos de 2028/.test(await p.innerText('.anrev')) && /Supermercado \(800/.test(await p.innerText('.anrev')), 'dice qué falta'); igual((await plan(p, 2028)).map(r => r.ahorro), Array(12).fill(0), 'sin ingresos no se inventa el ahorro');
  await p.click('[data-act=anual-copia]'); await p.locator('#modal-root button', { hasText: 'Empezar así' }).click(); await p.waitForTimeout(200); let v = await plan(p, 2028);
  for (const r of v) { igual([r.entra, r.gastos, r.hucha, r.mano], [3600, 2510, 80, false], r.ym); igual(r.ahorro, 1010, 'ahorro calculado de ' + r.ym); } igual(await plan(p, 2027), a27, '2027 no cambia'); cierto(/Internet: 60 €/.test(await p.innerText('.anrev')), 'marca lo que cambió en 2027'); cierto(/12\.120/.test(await p.innerText('.antiles')), 'total del ahorro');
  await p.fill(celda('anual-inc', B, '2028-06'), '1000'); await p.press(celda('anual-inc', B, '2028-06'), 'Tab'); await p.waitForTimeout(80); igual(await p.evaluate(() => document.activeElement.dataset.ym), '2028-07', 'el tabulador sigue en la casilla de al lado'); v = await plan(p, 2028); igual(v.slice(4, 7).map(r => r.ahorro), [1010, 410, 1010], 'el ahorro de junio baja solo');
  await p.locator('.toast button', { hasText: 'Igual hasta diciembre' }).last().click(); await p.waitForTimeout(80); igual((await plan(p, 2028)).map(r => r.ahorro), [1010, 1010, 1010, 1010, 1010, 410, 410, 410, 410, 410, 410, 410], 'lo mismo hasta diciembre');
  await p.click('[data-act=anual-abre][data-k=vivienda]'); await p.fill(celda('anual-edit', 'alquiler', '2028-02'), '1100'); await p.press(celda('anual-edit', 'alquiler', '2028-02'), 'Enter'); await p.waitForTimeout(80); igual((await plan(p, 2028)).slice(0, 3).map(r => r.ahorro), [1010, 910, 1010], 'un gasto también'); igual(await p.evaluate(a => FF.anoPlan(App.state, 2028)[7].personas[a].v, A), 2000, 'el otro ingreso no cambia');
  await p.click('[data-act=anual-mirado]'); await p.waitForTimeout(80); igual(await p.locator('.anrev').count(), 0, 'mirado'); igual(await p.evaluate(() => FF.auditState(App.state)), [], 'las pantallas cuadran'); igual(errores, [], 'errores de la página');
});
prueba('año: lo puesto a mano no se toca, los meses terminados tampoco, y solo cambia quien lleva las cuentas', async () => {
  const { p } = await aparato({ ancho: 1440 }); await verAno(p, 2027); igual(await p.locator('.anot input[data-ym="2027-01"],.anot input[data-ym="2027-02"]').count(), 0, 'meses terminados sin casillas'); igual(await p.locator('[data-act=anual-copia]').count(), 0, 'un año en marcha no se puede sustituir');
  cierto(await p.evaluate(() => { try { FF.anoComoAcaba(App.state, 2027); return false; } catch (e) { return true; } }), 'ni por dentro'); const b = await p.evaluate(() => App.state.members[1].id); await p.fill(celda('anual-inc', b, '2027-05'), '1500'); await p.press(celda('anual-inc', b, '2027-05'), 'Enter'); await p.waitForTimeout(80);
  igual((await plan(p, 2027)).map(r => r.ahorro), Array(12).fill(600), 'el ahorro puesto a mano se queda'); igual((await plan(p, 2027))[4].libre, 320, 'y se ve lo que sobra');
  const nube = OneDrive(); const a = await aparato({ nube }); await alDia(a.p); await a.c.close(); const l = await aparato({ nube, quien: 'luis', ancho: 1440 }); if (await l.p.evaluate(() => Role.user())) { await ir(l.p, 'anual'); igual(await l.p.evaluate(() => [...document.querySelectorAll('.anot input')].filter(i => !i.disabled).length), 0, 'la otra persona lo ve sin cambiarlo'); }
});
prueba('año: en el móvil se cambia un mes y los siguientes, y el ahorro sale al escribir', async () => {
  const { p, errores } = await aparato(); await verAno(p, 2027); await p.locator('.anlist .ylrow').nth(5).click(); const b = await p.evaluate(() => App.state.members[1].id); await p.fill(`[name="p_${b}"]`, '1400'); await p.waitForTimeout(60); cierto(/Ahorro de junio: 600 €/.test((await p.innerText('#an-sale')).replace(/\u00a0/g, ' ')), await p.innerText('#an-sale')); await p.check('[name=sig]'); await p.locator('#modal-root button', { hasText: 'Guardar' }).click(); await p.waitForTimeout(100);
  igual((await plan(p, 2027)).map(r => r.entra), [3600, 3600, 3600, 3600, 3600, 3400, 3400, 3400, 3400, 3400, 3400, 3400], 'de junio a diciembre'); for (const y of [2026, 2028]) if (await p.locator('[data-act=anual-year][data-y="' + y + '"]').count()) await verAno(p, y); await p.evaluate(() => { location.hash = '#/previsiones'; }); await p.waitForTimeout(100); igual(await p.evaluate(() => App.route), 'anual', 'los enlaces antiguos a Previsión siguen valiendo'); igual(errores, [], 'errores de la página');
  cierto(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sin barra lateral');
});
prueba('año: el botón para ajustar el ahorro está a la vista, dice cuánto cambia y se puede deshacer', async () => {
  for (const ancho of [1440, 390]) { const { p, errores } = await aparato({ ancho }); await verAno(p, 2027); const txt = async () => (await p.innerText('.anaj')).replace(/\u00a0/g, ' '), antes = await plan(p, 2027), hecho = await p.evaluate(() => JSON.stringify((App.state.savingsByMonth || {})['2027-03'] || null));
    const L = await p.evaluate(() => FF.ahorroAjuste(App.state, 2027)); igual(L.map(x => x.ym), antes.filter(r => r.mano && r.ym > '2027-03').map(r => r.ym), 'los meses que se pueden ajustar'); cierto(L.length === 9 && L.every(x => x.ahora !== 600), 'lo puesto a mano no es lo que cabe'); const suma = 7200 + L.reduce((a, x) => a + x.ahora - x.antes, 0), eu = v => String(v).replace(/\B(?=(\d{3})+$)/g, '.');
    cierto((await txt()).includes('pasa de 7.200 € a ' + eu(suma) + ' €'), 'dice cuánto cambia: ' + await txt()); const y = await p.evaluate(() => document.querySelector('.anaj .btn').getBoundingClientRect().bottom); cierto(y < 844, 'el botón se ve sin bajar: ' + y);
    await p.click('.anaj [data-act=cap-apply]'); igual(await p.locator('#modal-root .ajl').count(), 10, 'lo enseña mes a mes'); igual(await plan(p, 2027), antes, 'todavía no ha cambiado nada'); await p.locator('#modal-root button', { hasText: 'Ajustar' }).click(); await p.waitForTimeout(100);
    let v = await plan(p, 2027); igual(v.slice(3).map(r => [r.ahorro, r.mano]), L.map(x => [x.ahora, false]), 'lo aplica'); igual(v.slice(0, 3), antes.slice(0, 3), 'los meses terminados y el que está en curso no cambian'); igual(await p.evaluate(() => JSON.stringify((App.state.savingsByMonth || {})['2027-03'] || null)), hecho, 'el mes en curso, tampoco por dentro'); igual(v.reduce((a, r) => a + r.ahorro, 0), suma, 'el total anunciado');
    cierto(/ya está ajustado/.test(await txt()) && await p.locator('.anaj .btn').count() === 0, 'y lo dice'); igual(await p.evaluate(() => FF.auditState(App.state)), [], 'las pantallas cuadran'); await p.locator('.toast button', { hasText: 'Deshacer' }).last().click(); await p.waitForTimeout(150); igual(await plan(p, 2027), antes, 'deshacer');
    if (ancho === 390) { await p.locator('.anlist .ylrow').nth(5).click(); await p.locator('#modal-root button', { hasText: 'Cambiar el ahorro' }).click(); await p.fill('[name=rem]', '50'); await p.fill('[name=car]', '0'); await p.locator('#modal-root button', { hasText: 'Guardar' }).click(); await p.waitForTimeout(100); igual((await plan(p, 2027)).slice(4, 7).map(r => r.ahorro), [600, 50, 600], 'en el móvil se cambia el ahorro de un mes');
      await p.locator('.anlist .ylrow').nth(5).click(); await p.locator('#modal-root button', { hasText: 'Cambiar el ahorro' }).click(); await p.locator('#modal-root button', { hasText: 'Que lo calcule el programa' }).click(); await p.locator('#modal-root button', { hasText: 'Ajustar' }).click(); await p.waitForTimeout(100); v = await plan(p, 2027); igual([v[5].ahorro, v[5].mano, v[6].ahorro], [L[2].ahora, false, 600], 'y se devuelve al cálculo solo ese mes'); }
    igual(errores, [], 'errores de la página'); }
});
/* ---------- lo cobrado frente a lo previsto ----------
   Ana tiene previstos 2.000 € y Luis 1.600 €; con «cada uno lo que puede» y 2.500 € de gastos y 100 € de hucha caben 1.000 € */
const cobra = (p, quien, amount, mas) => p.evaluate(([q, amount, mas]) => { const m = App.state.members[q], x = App.mutate(() => FF.addMovement(App.state, Object.assign({ type: 'ingreso', date: U.today(), month: '2027-04', amount, personId: m.id, accountId: q ? 'cc_b' : 'cc_a', incomeKind: 'nomina', desc: 'Cobro' }, mas), { allowDuplicate: true })); return x.id; }, [quien, amount, mas]);
const abrilSolo = async (o = {}) => { const s = await (async () => { const { p, c } = await aparato(); const x = await p.evaluate(() => { const s = U.clone(App.state); s.settings.savingsSplit = 'capacidad'; s.movements = s.movements.filter(m => !(m.type === 'ingreso' && m.month === '2027-04')); s.savingsByMonth = Object.assign({}, s.savingsByMonth, { '2027-04': { rem: 0, car: 0, auto: true } }); FF.refreshAutoSavings(s); return s; }); await c.close(); return x; })(); return Object.assign(await aparato(Object.assign({ estado: s, dia: '2027-03-30' }, o)), { s }); };
const abril = p => p.evaluate(() => { const st = App.state, X = FF.ahorroConLoCobrado(st, '2027-04'); return { ahorro: FF.savingGoal(st, '2027-04'), de: FF.adults(st).map(a => Math.round(FF.savingGoal(st, '2027-04') * FF.savingsShare(st, '2027-04')[a.id])), dif: FF.ingresoCompara(st, '2027-04').cambian.map(x => x.dif), antes: X && X.antes }; });
prueba('cobrado: si entra más de lo previsto el ahorro sube solo, lo pone quien cobra más y se dice en todas partes', async () => {
  for (const ancho of [390, 1440]) { const { p, errores } = await abrilSolo({ ancho }); const a = await abril(p); igual(a.dif, [], 'sin cobrar no hay diferencia'); await cobra(p, 1, 1000); igual(await abril(p), a, 'con una parte cobrada sigue lo previsto'); await cobra(p, 1, 700, { incomeKind: 'prestacion' }); const b = await abril(p);
    igual([b.ahorro, b.dif, b.antes], [a.ahorro + 100, [100], a.ahorro], 'cien más, sin esperar al último día'); igual(b.de, [a.de[0], a.de[1] + 100], 'los pone quien los ha cobrado'); igual(await p.evaluate(() => FF.incomeOf(App.state, '2027-04', App.state.members[0].id).amount), 2000, 'de quien no ha cobrado, lo previsto');
    const dice = /Luis ha cobrado 100 € más de lo previsto/, lee = async s => (await p.innerText(s)).replace(/\u00a0/g, ' '); await ir(p, 'movimientos'); await p.evaluate(() => App.setMonth('2027-04')); await p.waitForTimeout(80); cierto(dice.test(await lee('.mvt-i')), 'Movimientos'); await p.click('.mvt-i'); const f = await lee('#modal-root'); cierto(/100 € más de lo previsto, que eran 1\.600 €/.test(f) && /Cómo cambia el ahorro de abril/.test(f), 'ficha de ingresos: ' + f); await p.evaluate(() => App.closeModal()); await p.waitForTimeout(150);
    await ir(p, 'presupuesto'); await p.evaluate(() => App.setMonth('2027-04')); await p.waitForTimeout(80); cierto(dice.test(await lee('#view')), 'Presupuesto'); await p.evaluate(() => { const e = document.createElement('button'); e.dataset.f = 'ahorro'; e.dataset.ym = '2027-04'; A.ficha(e); }); await p.waitForTimeout(80); cierto(dice.test(await lee('#modal-root')), 'ficha de ahorro');
    cierto(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sin barra lateral'); igual(await p.evaluate(() => FF.auditState(App.state)), [], 'las pantallas cuadran'); igual(errores, [], 'errores'); }
});
prueba('cobrado: si entra menos baja el último día, y al abrir la app ya está recalculado', async () => {
  const { p, errores } = await abrilSolo(); const a = await abril(p); await cobra(p, 0, 2000); await cobra(p, 1, 1500); igual((await abril(p)).ahorro, a.ahorro, 'antes del último día puede faltar un cobro'); await p.evaluate(() => App.flush());
  await p.clock.setFixedTime(new Date('2027-03-31T09:00:00+02:00')); await p.reload(); await p.waitForFunction(() => App.state && App.ym); const b = await abril(p); igual([b.ahorro, b.dif], [a.ahorro - 100, [-100]], 'al abrir, sin tocar nada'); await ir(p, 'inicio'); cierto(/Luis ha cobrado 100 € menos de lo previsto/.test((await p.innerText('.fm')).replace(/\u00a0/g, ' ')), 'lo dice la tarjeta de fin de mes');
  await p.click('.fm [data-act=ms-ahorro]'); const ok = p.locator('#modal-root button.primary'); if (await ok.count()) await ok.first().click(); await p.waitForTimeout(150); euros(await p.evaluate(() => U.sum(App.state.movements.filter(m => m.month === '2027-04' && m.type === 'aportacion' && FF.SAV_IDS.includes(m.recurringId)), m => m.amount)), a.ahorro - 100, 'el primer «Hecho» apunta el ahorro bueno'); igual(errores, [], 'errores');
});
prueba('cobrado: con la app abierta de un día para otro también se recalcula', async () => {
  const { p } = await abrilSolo(); const a = await abril(p); await cobra(p, 0, 1900); await p.clock.setFixedTime(new Date('2027-03-31T09:00:00+02:00')); await vuelve(p); igual((await abril(p)).ahorro, a.ahorro - 100, 'al cambiar de día');
});
prueba('cobrado: un extra suma al llegar; con el ahorro ya hecho no lo cambia y dice cuánto se podría poner', async () => {
  const { p } = await abrilSolo({ dia: '2027-03-31' }); const a = await abril(p); await cobra(p, 0, 2000); await cobra(p, 1, 1600); await cobra(p, 0, 200, { incomeKind: 'variable' }); let b = await abril(p); igual([b.ahorro, b.dif, b.de[1]], [a.ahorro + 200, [200], a.de[1]], 'el extra es de quien lo cobra');
  await paso(p, 'ahorro'); await cobra(p, 1, 150, { incomeKind: 'variable' }); b = await abril(p); igual(b.ahorro, a.ahorro + 200, 'lo ya hecho no se mueve'); igual(await p.evaluate(() => Math.round(FF.ahorroConLoCobrado(App.state, '2027-04').sinPoner)), 150, 'y dice lo que queda');
  igual(await p.evaluate(() => App.state.savingsByMonth['2027-04'].previsto), a.ahorro, 'lo previsto al principio se conserva'); await p.evaluate(() => App.flush()); await p.clock.setFixedTime(new Date('2027-05-20T09:00:00+02:00')); await p.reload(); await p.waitForFunction(() => App.state && App.ym); igual(await p.evaluate(() => [App.state.savingsByMonth['2027-04'].previsto, FF.incomeForecast(App.state, '2027-04', 'realista')]), [a.ahorro, 3600], 'también cuando el mes ya ha pasado');
});
prueba('cobrado: el ahorro puesto a mano no se toca, y dos aparatos no se pisan', async () => {
  const x = await abrilSolo(); await x.p.evaluate(() => App.mutate(() => FF.setSavingsPlan(App.state, '2027-04', { rem: 100, car: 200 }, 'solo'))); await cobra(x.p, 1, 1700); const b = await abril(x.p); igual([b.ahorro, b.dif], [300, [100]], 'a mano'); igual(await x.p.evaluate(() => FF.ahorroConLoCobrado(App.state, '2027-04').mano), true, 'y lo dice');
  const nube = OneDrive(), u = await aparato({ nube, estado: x.s, dia: '2027-03-30' }), v = await aparato({ nube, quien: 'luis', dia: '2027-03-30' }); await cobra(u.p, 1, 1700); await alDia(u.p); await alDia(v.p); const e = nube.leer('datos.json').savingsByMonth['2027-04']; await alDia(u.p); await alDia(v.p); igual(nube.leer('datos.json').savingsByMonth['2027-04'], e, 'no se reescribe'); igual(await abril(u.p), await abril(v.p), 'los dos ven lo mismo');
});
prueba('previsto y real: compara los meses acabados con lo que se esperaba al empezarlos, y cuadra con Meses pasados', async () => {
  for (const ancho of [390, 1440]) { const { p, errores } = await aparato({ ancho }); await p.evaluate(() => { const st = App.state, b = st.members[1].id, cer = st.closed; st.closed = cer.filter(m => m !== '2027-02'); st.monthPlans = Object.assign({}, st.monthPlans); delete st.monthPlans['2027-02']; FF.ensureMonthStart(st, '2027-02-01'); st.budget.current['2027-02'].bares += 77; FF.addMovement(st, { type: 'ingreso', date: '2027-02-02', month: '2027-02', amount: 100, personId: b, accountId: 'cc_b', incomeKind: 'variable', desc: 'Extra' }, { allowDuplicate: true }); st.savingsByMonth = Object.assign({}, st.savingsByMonth, { '2027-02': { rem: 150, car: 450, auto: true, previsto: 550 } }); st.closed = cer; App.save(); App.render(); });
    await verAno(p, 2027); const L = await p.evaluate(() => FF.anoCompara(App.state, 2027)); igual(L.map(x => x.ym), ['2027-01', '2027-02'], 'solo los meses acabados'); igual([L[1].entra.p, L[1].entra.r, L[1].ahorro.p, L[1].tipos.bares.p], [3600, 3700, 550, 300], 'lo previsto es lo de antes de cambiarlo');
    const S = await p.evaluate(() => ['2027-01', '2027-02'].map(m => { const x = FF.monthSummary(App.state, m); return [x.ingresos, U.round2(x.normalizado - x.reservas), x.ahorro]; })); igual(L.map(x => [x.entra.r, x.gastos.r, x.ahorro.r]), S, 'lo real es lo de las demás pantallas'); for (const x of L) for (const k of ['p', 'r']) euros(Object.values(x.tipos).reduce((a, o) => a + o[k], 0), x.gastos[k], 'los tipos de gasto suman el total de ' + x.ym);
    const lee = async s => (await p.innerText(s)).replace(/\u00a0/g, ' '); cierto(await p.locator('.cmp').isVisible() && /100 € más/.test(await lee('.cmpt')) && /Marzo se sumará cuando acabe/.test(await lee('.cmp')), 'se ve: ' + await lee('.cmp')); cierto(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sin barra lateral');
    await p.locator('.cmpt tbody tr').nth(1).locator('button').nth(1).click(); await p.waitForTimeout(100); const f = await lee('#modal-root'); const g = L[1].tipos, mas = Object.keys(g).filter(k => Math.round(g[k].r) > Math.round(g[k].p)); cierto(/Gastos de febrero: previsto y real/.test(f) && /Hemos gastado menos/.test(f) === Object.keys(g).some(k => Math.round(g[k].r) < Math.round(g[k].p)) && /Hemos gastado más/.test(f) === mas.length > 0, 'por tipo de gasto: ' + f);
    await p.evaluate(() => App.closeModal()); await p.waitForTimeout(150); await p.click('.cmpk button'); await p.waitForTimeout(100); cierto(/Gastos de 2027: previsto y real/.test(await lee('#modal-root')), 'y de lo que va de año'); igual(errores, [], 'errores'); }
});
prueba('previsto y real: hasta que acaba el primer mes lo dice, y un año por venir no enseña nada', async () => {
  const { p } = await aparato({ dia: '2027-01-10' }); await verAno(p, 2027); cierto(/cuando acabe enero/.test(await p.innerText('.cmp')), 'en enero'); await verAno(p, 2028); igual(await p.locator('.cmp').count(), 0, 'el año que viene');
});
/* ---------- Movimientos ---------- */
const movs = async (p, L) => { await p.evaluate(L => { const [a, b] = App.state.members.map(m => m.id); L.forEach((o, i) => { const m = Object.assign({ id: 'mv' + i, type: 'gasto', desc: '', subId: null, personId: a, accountId: 'cc_a', toAccountId: null, date: '2027-03-10', createdAt: '2027-03-10T10:00:00.000Z', source: 'manual' }, o); m.month = o.month || m.date.slice(0, 7); if (m.personId === 'b') { m.personId = b; m.accountId = 'cc_b'; } App.state.movements.push(m); }); App.save(); App.render(); }, L); };
const buscaMov = async (p, q) => { await p.fill('[data-inp=flt-q]', q); await p.waitForTimeout(220); return p.evaluate(() => [...document.querySelectorAll('.mvt-r .t')].map(e => e.title)); };
const euro = s => Number(s.replace(/[^0-9,−-]/g, '').replace('−', '-').replace(',', '.'));
for (const ancho of [390, 1440]) prueba('movimientos: buscar encuentra por palabras sueltas, importe y en todos los meses (' + ancho + ' px)', async () => {
  const { p, errores } = await aparato({ ancho }); await movs(p, [{ desc: 'Zapatería Sol - botas de agua', subId: 'varios', amount: 45.9, date: '2027-02-11' }, { desc: 'Taller - ruedas', subId: 'seguro', amount: 45 }, { desc: 'A la remunerada', type: 'transferencia', amount: 77, toAccountId: 'remunerada' }]); await ir(p, 'movimientos');
  cierto(await p.locator('[data-inp=flt-q]').isVisible(), 'el buscador está a la vista'); igual(await buscaMov(p, 'agua zapateria'), ['Zapatería Sol - botas de agua'], 'dos palabras en otro orden, de otro mes'); cierto(/Febrero 2027/.test(await p.innerText('.mvt-m')), 'dice de qué mes es');
  igual((await buscaMov(p, '45')).sort(), ['Taller - ruedas', 'Zapatería Sol - botas de agua'], 'importe sin céntimos'); igual(await buscaMov(p, '45,90 €'), ['Zapatería Sol - botas de agua'], 'importe exacto'); igual((await buscaMov(p, 'ocio')).length, 6, 'por grupo, en los tres meses'); igual(await buscaMov(p, 'entre cuentas'), ['A la remunerada'], 'por lo que es');
  igual(await buscaMov(p, 'esto no está'), [], 'nada'); cierto(/en todos los meses/.test(await p.innerText('#movtable')), 'y se dice dónde se ha mirado'); await p.click('#movtable [data-act=flt-reset]'); cierto((await p.locator('.mvt-r').count()) > 10, 'se quita'); igual(errores, [], 'errores');
});
prueba('movimientos: los gastos y los ingresos del mes son los de Inicio y Presupuesto, y lo demás va aparte', async () => {
  const { p } = await aparato({ ancho: 1440 }); await movs(p, [{ desc: 'Taller', subId: 'seguro', amount: 310 }, { desc: 'Vuelta', type: 'devolucion', subId: 'varios', amount: 20 }]);
  for (const ym of ['2027-03', '2027-02']) { await ir(p, 'movimientos'); await p.evaluate(ym => App.setMonth(ym), ym); const c = await p.evaluate(() => [...document.querySelectorAll('.mvt-s > div')].map(d => [d.lastChild.textContent, d.querySelector('b').textContent])); const v = k => euro((c.find(x => x[0] === k) || [0, '0'])[1].replace('.', ''));
    const f = async t => { await p.evaluate(([t, ym]) => App.ficha(t, { ym }), [t, ym]); const x = euro((await p.innerText('.modal.ficha')).match(/([\d.]+)\s€/)[1].replace('.', '')); await p.evaluate(() => App.closeModal()); return x; };
    igual(v('gastos del mes'), await f('gastos'), 'gastos de ' + ym); igual(v('ingresos'), await f('ingresos'), 'ingresos de ' + ym); igual(v('pagos futuros'), ym === '2027-03' ? 310 : 0, 'pagos futuros de ' + ym);
    igual(v('gastos del mes') + v('pagos futuros'), Math.round(await p.evaluate(ym => App.state.movements.filter(m => m.month === ym).reduce((t, m) => t + FF.signedSpend(m), 0), ym)), 'entre las dos, todo lo apuntado'); }
  await ir(p, 'inicio'); const t = (await p.innerText('.tiles4.casa')).replace(/\u00a0/g, ' '); await ir(p, 'movimientos'); await p.evaluate(() => App.setMonth('2027-03')); cierto(t.includes((await p.innerText('.mvt-s b')).replace(/\u00a0/g, ' ')), 'la de Inicio: ' + t);
});
prueba('movimientos: «solo de» no es «ya devuelto», en la lista y en el detalle', async () => {
  const { p } = await aparato(); await movs(p, [{ desc: 'Libro', subId: 'varios', amount: 12, compensado: true }, { desc: 'Cena', subId: 'bares', amount: 30, compensado: '2027-03' }]); await ir(p, 'movimientos');
  for (const [d, si, no] of [['Libro', /solo de Ana/, /ya devuelto/], ['Cena', /ya devuelto/, /solo de/]]) { const f = p.locator('.mvt-r', { hasText: d }).first(), t = await f.innerText(); cierto(si.test(t) && !no.test(t), t); await f.click(); await p.waitForTimeout(80); const x = await p.innerText('.modal.ficha'); cierto(si.test(x) && !no.test(x), x); await p.evaluate(() => App.closeModal()); }
});
prueba('movimientos: un mes se ve entero aunque tenga muchos apuntes', async () => {
  const { p } = await aparato(); await movs(p, Array.from({ length: 260 }, (_, i) => ({ desc: 'Compra ' + i, subId: 'supermercado', amount: 1 + i / 100 }))); await ir(p, 'movimientos'); const n = await p.evaluate(() => App.state.movements.filter(m => m.month === '2027-03').length + App.state.valuations.filter(v => v.date.startsWith('2027-03')).length); igual(await p.locator('.mvt-r').count(), n, 'apuntes'); igual(await p.locator('[data-act=mov-page]').count(), 0, 'sin páginas');
  await buscaMov(p, 'compra'); igual(await p.locator('.mvt-r').count(), 200, 'al buscar en todos, por páginas'); await p.locator('[data-act=mov-page][data-d="1"]').click(); igual(await p.locator('.mvt-r').count(), 60, 'segunda página');
});
prueba('movimientos: los filtros se ven, se quitan de uno en uno y no se quedan al salir; «Ver en Movimientos» cuadra', async () => {
  const { p, errores } = await aparato(); await movs(p, [{ desc: 'Cine', subId: 'viajes', amount: 18 }, { desc: 'Vuelta de la cena', type: 'devolucion', subId: 'bares', amount: 10 }]); await ir(p, 'inicio'); await p.evaluate(() => App.ficha('sub', { k: 'bares', ym: '2027-03' })); const v = euro((await p.innerText('.modal.ficha')).match(/(\d+)\s€/)[1]); await p.locator('.modal.ficha button', { hasText: 'Ver en Movimientos' }).click(); await p.waitForTimeout(150);
  igual(euro(await p.innerText('.mvt-s b')), v, 'la misma cifra que el detalle'); cierto(/Bares y restaurantes/.test(await p.innerText('.mvt-p')), 'se ve el filtro'); await p.click('.mvt-p [data-k=sub]'); await p.click('.mvt-p [data-k=type]').catch(() => {}); igual(await p.locator('.mvt-p').count(), 0, 'quitado');
  await p.click('.mvt-c [data-t=ingreso]'); igual(await p.locator('.mvt-r').count(), 2, 'solo ingresos'); await p.click('[data-act=flt-toggle]'); await p.selectOption('[data-chg=flt-person]', { label: 'Luis' }); igual(await p.locator('.mvt-r').count(), 1, 'y de una persona'); cierto(/Luis/.test(await p.innerText('.mvt-p')), 'a la vista');
  await ir(p, 'inicio'); await ir(p, 'movimientos'); igual([await p.locator('.mvt-p').count(), await p.locator('.mvt-f').count(), await p.locator('.mvt-c .on').innerText()], [0, 0, 'Todo'], 'al volver, limpio'); igual(errores, [], 'errores');
});
for (const ancho of [390, 1440]) prueba('movimientos: cambiar, copiar, borrar y deshacer desde el detalle (' + ancho + ' px)', async () => {
  const { p, errores } = await aparato({ ancho }); await movs(p, [{ desc: 'Ferretería Norte - tornillos', subId: 'varios', amount: 7.5 }]); await ir(p, 'movimientos'); igual(await p.locator('#movtable [data-act=mov-del]').count(), 0, 'en la lista no se borra'); const abre = async () => { await p.locator('.mvt-r', { hasText: 'Ferretería Norte' }).first().click(); await p.waitForTimeout(100); }, n = () => p.evaluate(() => App.state.movements.length), n0 = await n();
  await abre(); await p.click('.modal [data-act=mov-edit]'); await p.fill('.modal [name=amount]', '8,5'); await p.locator('.modal button[type=submit]').click(); await p.waitForTimeout(120); cierto(/8,50/.test(await p.locator('.mvt-r', { hasText: 'Ferretería Norte' }).innerText()), 'cambiado');
  await abre(); await p.click('.modal [data-act=mov-dup]'); await p.locator('.modal button[type=submit]').click(); await p.waitForTimeout(120); if (await p.locator('.modal').count()) await p.locator('.modal .btn.primary, .modal .btn.danger').last().click(); await p.waitForTimeout(120); igual(await n(), n0 + 1, 'copiado');
  await abre(); await p.click('.modal [data-act=mov-del]'); await p.waitForTimeout(100); await p.locator('.modal button', { hasText: 'Eliminar' }).click(); await p.waitForTimeout(120); igual(await n(), n0, 'borrado'); await p.locator('#toasts button, .toast button').first().click(); await p.waitForTimeout(120); igual(await n(), n0 + 1, 'deshecho');
  await p.locator('.mvt-r', { hasText: 'Valor de Cartera inventada' }).click(); await p.waitForTimeout(80); const v0 = await p.evaluate(() => App.state.valuations.length); await p.click('.modal [data-act=mov-valdel]'); await p.waitForTimeout(120); igual(await p.evaluate(() => App.state.valuations.length), v0 - 1, 'un valor también se quita'); igual(errores, [], 'errores');
});
prueba('movimientos: quien solo apunta ve lo mismo y solo cambia lo suyo', async () => {
  const { b } = await dos(); const p = b.p; await ir(p, 'movimientos'); for (const [d, n] of [['Restaurante', 1], ['Ferretería', 0]]) { await p.locator('.mvt-r:has([title="' + d + '"])').first().click(); await p.waitForTimeout(100); if (await p.evaluate(() => Role.user())) igual(await p.locator('.modal.ficha [data-act=mov-edit]:visible').count(), n, d); await p.evaluate(() => App.closeModal()); }
});
prueba('movimientos: el dinero de la hija se distingue y tiene su botón', async () => {
  const { p } = await aparato({ ancho: 1440 }); await conHija(p, true); await ir(p, 'movimientos'); const X = await p.evaluate(() => { const c = [...document.querySelectorAll('.mvt-c button')].find(b => /^\*hijo/.test(b.dataset.t || '')); if (!c) return null; App.filters.scope = 'todo'; c.click(); const f = App.state.accounts.filter(a => a.fund).map(a => a.id); return { n: document.querySelectorAll('.mvt-r').length, mal: filteredMovements().filter(m => !f.includes(m.accountId) && !f.includes(m.toAccountId)).length }; });
  cierto(X && X.n > 0, 'hay botón y apuntes'); igual(X.mal, 0, 'solo los suyos');
});
for (const ancho of [320, 390, 720, 1024, 1280, 1920]) prueba('movimientos: todo cabe, también con nombres largos (' + ancho + ' px)', async () => {
  const { p } = await aparato({ ancho }); await conHija(p, true); await movs(p, [{ desc: 'Supermercado de la avenida principal - compra de la semana y cosas para la merienda', subId: 'varios', amount: 12345.67, personId: 'b', planned: 'extraordinario', compensado: true, notes: 'Una nota' }]); await p.evaluate(() => { App.state.members[0].name = 'Maximiliana'; App.state.members[1].name = 'Bartolomeo'; App.render(); }); await ir(p, 'movimientos');
  const cabe = async q => igual(await p.evaluate(() => [...document.querySelectorAll('#view *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && !e.closest('svg') && !e.closest('.mvt-c') && e.tagName !== 'EM' && (r.right > innerWidth + 1 || r.left < -1); }).map(e => e.className || e.tagName).slice(0, 4).concat(document.documentElement.scrollWidth > innerWidth + 1 ? ['página'] : [])), [], q);
  await cabe('lista'); await p.click('[data-act=flt-toggle]'); await cabe('filtros'); await buscaMov(p, 'merienda'); await cabe('búsqueda');
});
/* ---------- ajustes ---------- */
const abreAj = async (p, r) => { await ir(p, r || 'ajustes'); }, ficha = (p, t, d) => p.evaluate(([t, d]) => App.ficha(t, d || {}), [t, d]), datosDe = p => p.evaluate(() => { const s = U.clone(App.state); delete s.meta; return JSON.stringify(s); });
const deuda = p => p.evaluate(() => FF.balanceStatus(App.state, U.today()).definitive.amount), textoV = async p => (await p.innerText('#modal-root')).replace(/\u00a0/g, ' ');
for (const ancho of [390, 1440]) prueba('ajustes: todo se encuentra, cabe y abre sin cambiar ningún dato (' + ancho + ' px)', async () => {
  const { p, errores } = await aparato({ ancho }); await p.evaluate(() => App.mutate(() => { App.state.settings.rule900.rateEnd = '2027-09-30'; })); await abreAj(p); const antes = await datosDe(p);
  const cabe = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#modal-root .modal-b')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const n = await p.locator('#view .ajr[data-act=ficha]').count(); cierto(n >= 10, 'filas: ' + n); for (let i = 0; i < n; i++) { const r = p.locator('#view .ajr[data-act=ficha]').nth(i), t = await r.innerText(); await r.click(); cierto(await p.locator('#modal-root.open .modal').count() === 1, 'se abre ' + t); cierto(await cabe(), 'cabe ' + t); await p.evaluate(() => App.closeModal()); await p.waitForTimeout(60); }
  cierto(!/IndexedDB|Application ID/.test(await p.innerText('#view')), 'sin textos técnicos'); await p.locator('.ajr[data-r=tipos]').click(); await p.waitForTimeout(150); igual(await p.locator('#view .ajr').count(), await p.evaluate(() => App.state.subs.length), 'están todos los tipos'); cierto(await cabe(), 'cabe la lista');
  await p.fill('[data-inp=aj-busca]', 'gasoli'); igual(await p.locator('#view .ajr:visible').allInnerTexts().then(l => l.map(x => x.split('\n')[0])), ['Gasolina'], 'el buscador'); await p.fill('[data-inp=aj-busca]', 'zzz'); cierto(await p.locator('#ajnada').isVisible(), 'dice que no hay'); await p.fill('[data-inp=aj-busca]', '');
  for (let i = 0; i < await p.locator('#view .ajr').count(); i++) { await p.locator('#view .ajr').nth(i).click(); cierto(await cabe(), 'cabe el tipo ' + i); await p.evaluate(() => App.closeModal()); await p.waitForTimeout(60); }
  await p.locator('.mxback').click(); await p.waitForTimeout(100); igual(await p.evaluate(() => App.route), 'ajustes', 'se vuelve'); igual(await datosDe(p), antes, 'mirar no cambia nada'); igual(errores, [], 'errores de la página');
});
prueba('ajustes: lo que mueve cifras avisa antes, y se puede dejar o deshacer', async () => {
  const { p, errores } = await aparato(); await p.evaluate(() => App.mutate(() => { App.state.closed = ['2027-01', '2027-02']; })); await abreAj(p, 'tipos'); const antes = await datosDe(p); euros(await deuda(p), 470, 'la deuda');
  const casos = [['ajTipo', { id: 'supermercado' }, q => q.locator('[data-k=liquidable]').click(), /Lo que nos debemos[\s\S]*→[\s\S]*meses que ya hemos terminado/, 430], ['ajTipo', { id: 'supermercado' }, q => q.locator('[data-chg=sub-track]').click(), /Presupuesto de marzo/, 470], ['ajDeben', {}, async q => { await q.fill('[data-chg=set-balance-from]', '2027-03'); if (await q.locator('[data-chg=set-balance-from]').count()) await q.locator('[data-chg=set-balance-from]').blur(); }, /Lo que nos debemos[\s\S]*→/, 0]];
  for (const [f, d, hace, dice, queda] of casos) for (const si of [false, true]) {
    await ficha(p, f, d); await hace(p); await p.waitForTimeout(80); const t = await textoV(p); cierto(dice.test(t), f + ' avisa: ' + t.slice(0, 400)); igual(await datosDe(p), antes, 'todavía no cambia nada');
    await p.locator('#modal-root button', { hasText: si ? 'Cambiarlo' : 'Dejarlo como está' }).click(); await p.waitForTimeout(150); cierto(await p.locator('#modal-root.open .modal.ficha').count() === 1, 'vuelve al ajuste'); if (!si) { igual(await datosDe(p), antes, 'dejarlo no cambia nada'); if (f === 'ajTipo') cierto(await p.locator('[data-k=liquidable]').isChecked(), 'la casilla vuelve a su sitio'); }
    else { euros(await deuda(p), queda, 'lo aplica'); await p.evaluate(() => App.closeModal()); await p.locator('.toast button', { hasText: 'Deshacer' }).last().click(); await p.waitForTimeout(150); igual(await datosDe(p), antes, 'deshacer lo deja igual'); }
    await p.evaluate(() => { App.closeModal(); document.querySelectorAll('.toast').forEach(t => t.remove()); }); await p.waitForTimeout(60); }
  igual(errores, [], 'errores de la página');
});
prueba('ajustes: ni un tercer adulto, ni quitar algo que se usa', async () => {
  const { p } = await aparato(); await ir(p, 'ajustes'); await p.evaluate(() => A['mem-add']()); igual(await p.locator('[name=k] option').evaluateAll(l => l.map(o => o.value)), ['dependiente', 'mascota'], 'quién se puede añadir'); await p.fill('[name=n]', 'Toby'); await p.locator('#modal-root .btn.primary').click(); await p.waitForTimeout(80);
  const quitan = () => p.evaluate(() => { App.ficha('ajPersonas'); return [...document.querySelectorAll('[data-act=mem-del]')].map(b => FF.memberName(App.state, b.dataset.id)); }); igual(await quitan(), ['Toby'], 'solo quien no sale en nada'); await p.evaluate(() => App.closeModal()); await p.evaluate(() => App.mutate(() => { App.state.members.push({ id: 'otro', name: 'Otro', kind: 'adulto', color: '#000000' }); }));
  igual(await quitan(), ['Toby', 'Otro'], 'un tercer adulto de antes se puede quitar'); await p.locator('[data-act=mem-del][data-id=otro]').click(); await p.waitForTimeout(80); cierto(await p.evaluate(() => !!FF.balanceStatus(App.state, U.today())), '«Entre nosotros» vuelve a funcionar'); await p.evaluate(() => App.closeModal());
  igual(await p.evaluate(() => App.state.categories.filter(c => FF.puedeQuitarGrupo(App.state, c.id)).map(c => c.id)), [], 'ningún grupo en uso se puede quitar'); const antes = await p.evaluate(() => App.state.subs.length + '|' + App.state.categories.length); await p.evaluate(() => App.state.categories.forEach(c => A['cat-del']({ dataset: { id: c.id } }))); igual(await p.evaluate(() => App.state.subs.length + '|' + App.state.categories.length), antes, 'y no se quita');
  await ir(p, 'tipos'); await p.click('.ajbus [data-act=sub-add]'); await p.fill('[name=n]', 'Plantas'); await p.locator('#modal-root .btn.primary').click(); await p.waitForTimeout(120); cierto(/Plantas/.test(await textoV(p)), 'se abre el nuevo'); await p.click('[data-act=sub-del]'); await p.waitForTimeout(120); cierto(!await p.evaluate(() => App.state.subs.some(s => s.name === 'Plantas')), 'sin usar, se quita'); igual(await p.evaluate(() => FF.auditState(App.state)), [], 'cuadra');
});
prueba('ajustes: borrar y restaurar dicen que es en todos los aparatos, y borrar pide escribirlo', async () => {
  const { nube, a, b } = await dos(); await abreAj(a.p); const n = await a.p.evaluate(() => App.state.movements.length); await a.p.click('#view [data-act=reset-all]'); cierto(/todos nuestros aparatos y en OneDrive/.test(await textoV(a.p)), 'lo dice');
  await a.p.locator('#modal-root .btn.danger').click(); await a.p.waitForTimeout(150); igual(await a.p.evaluate(() => App.state.movements.length), n, 'sin escribirlo no borra'); await a.p.fill('[name=ok]', 'borrar'); await a.p.locator('#modal-root .btn.danger').click(); await espera(() => a.p.evaluate(() => !App.state.movements.length), 'borrar'); await alDia(a.p); await alDia(b.p); igual([await b.p.evaluate(() => App.state.movements.length), nube.leer('datos.json').movements.length], [0, 0], 'es verdad que borra en todos');
  await a.p.evaluate(() => A['snap-list']()); cierto(/12:00/.test(await textoV(a.p)), 'la hora es la de aquí: ' + (await textoV(a.p)).slice(0, 400)); await a.p.locator('#modal-root [data-act=snap-restore]').first().click(); await a.p.waitForSelector('#modal-root .btn.danger'); cierto(/todos nuestros aparatos y en OneDrive/.test(await textoV(a.p)), 'restaurar también lo dice'); await a.p.locator('#modal-root .btn.danger').click(); await a.p.waitForSelector('#toasts >> text=restaurada'); await alDia(a.p); await alDia(b.p); igual(await b.p.evaluate(() => App.state.movements.length), n, 'y se recupera en los dos');
  await ir(b.p, 'ajustes'); cierto(await b.p.locator('.ajr').count() === 0 && /OneDrive/.test(await b.p.innerText('#view')), 'la otra persona solo ve OneDrive'); await ir(b.p, 'tipos'); cierto(await b.p.locator('.ajr').count() === 0, 'ni los tipos de gasto');
});
/* ---------- meses pasados ---------- */
prueba('meses pasados: el total suma sus filas, sin el mes en marcha, y «en qué se gastó» da ese mismo gasto', async () => {
  const { p } = await aparato({ ancho: 1440 }); await p.evaluate(() => App.mutate(() => App.state.movements.push({ id: 'seg', type: 'gasto', date: '2027-02-10', month: '2027-02', subId: 'seguro', amount: 120, personId: App.state.members[0].id, accountId: 'cc_a', desc: 'Seguro', source: 'manual' }))); await ir(p, 'informes');
  const num = t => Number(t.replace(/[^\d,−-]/g, '').replace('−', '-').replace(',', '.')), F = await p.$$eval('.mpt tbody tr', l => l.map(r => ({ tot: r.classList.contains('tot'), marcha: /en marcha|aún no/.test(r.innerText), c: [...r.querySelectorAll('td.r')].map(x => x.innerText) }))), T = F.find(x => x.tot), L = F.filter(x => !x.tot && !x.marcha);
  cierto(T && L.length > 1 && F.some(x => x.marcha), 'hay meses acabados, uno en marcha y un total'); T.c.forEach((v, i) => euros(num(v), L.reduce((a, x) => a + num(x.c[i]), 0), 'columna ' + (i + 1)));
  const D = await p.evaluate(() => { const d = reportData(); return { suma: Object.values(d.cats).reduce((a, b) => a + b, 0) + d.resto, gastos: d.gastos }; }); euros(D.suma, D.gastos, 'las categorías suman los gastos'); euros(D.gastos, num(T.c[1]), 'y es el gasto del total');
  const g = num(await p.innerText('.gsum .tot b')); cierto(Math.abs(g - D.gastos) < 0.51, 'en pantalla también');
  cierto(!/Alertas|Cómo acabará|patrimonial|interanual/.test(await p.innerText('#view')), 'sin apartados del mes en curso ni palabras raras');
  await p.evaluate(() => { App.rep = { from: '2027-03', to: '2027-03' }; App.render(); }); cierto(/De lo que va de mes/.test(await p.innerText('#view')), 'solo el mes en marcha'); igual(await p.locator('.mpt tr.tot').count(), 0, 'sin total');
  await p.evaluate(() => { App.rep = { from: '2024-01', to: '2024-03' }; App.render(); }); cierto(/No hay nada apuntado/.test(await p.innerText('#view')), 'sin apuntes no falla');
});
/* ---------- repaso de fallos ocultos (30/12/2026) ---------- */
const otroDia = async (p, dia, h = '12:00') => { await p.clock.setFixedTime(new Date(dia + 'T' + h + ':00+0' + (dia >= '2027-03-28' && dia < '2027-10-31' ? 2 : 1) + ':00')); await p.evaluate(() => App.nuevoDia()); await p.waitForTimeout(80); };
const texto = async (p, r, ym) => { await ir(p, r); if (ym) await p.evaluate(ym => { App.ym = ym; App.render(); }, ym); await p.waitForTimeout(80); return (await p.innerText('#view')).replace(/\s+/g, ' '); };
prueba('cobrado: un ingreso suelto antes que la nómina no hunde el ahorro', async () => {
  const { p } = await abrilSolo({ dia: '2027-04-01' }); const a = await abril(p); await cobra(p, 0, 40, { incomeKind: 'otros', date: '2027-04-01' });
  igual(await p.evaluate(() => { const st = App.state, I = FF.incomeOf(st, '2027-04', st.members[0].id); return [I.amount, I.cobrado, I.real]; }), [2040, 40, false], 'se sigue esperando la nómina'); cierto((await abril(p)).ahorro >= a.ahorro, 'el ahorro no baja');
  await cobra(p, 0, 1900); igual(await p.evaluate(() => FF.incomeOf(App.state, '2027-04', App.state.members[0].id).amount), 1940, 'con la nómina, lo cobrado');
  const x = await abrilSolo({ dia: '2027-04-01' }); await cobra(x.p, 0, 40, { incomeKind: 'otros' }); igual(await x.p.evaluate(() => FF.incomeOf(App.state, '2027-04', App.state.members[0].id, '2027-05-02').amount), 40, 'si el mes acaba sin nómina, solo lo que entró');
});
prueba('cambio de mes: el plan se guarda con la app abierta, con lo previsto y no con lo cobrado', async () => {
  const { p } = await abrilSolo({ dia: '2027-03-31' }); await cobra(p, 0, 2100); await cobra(p, 1, 1600); const antes = await p.evaluate(() => App.state.savingsByMonth['2027-04'].previsto), ahora = await p.evaluate(() => FF.savingGoal(App.state, '2027-04')); cierto(ahora > antes, 'se cobró de más');
  await otroDia(p, '2027-04-01'); const m = await p.evaluate(() => App.state.monthPlans['2027-04']); cierto(m, 'plan guardado sin recargar'); igual([m.entra, m.ahorro], [3600, antes], 'lo previsto'); euros(m.libre, m.entra - m.gastos - m.reserva - m.ahorro - (m.deudas || 0), 'cuadra');
  const t = (await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = budgetNowHTML(App.state, '2027-04'); return d.textContent; })).replace(/\s+/g, ' '); cierto(t.includes('Ahorro e inversión cambiar' + String(ahora).replace(/\B(?=(\d{3})+$)/g, '.') + ' €'), 'el ahorro por poner es el de ahora, ' + ahora + ': ' + t.slice(0, 900));
});
prueba('año: un mes acabado en que se cobró de más no dice que falta', async () => {
  const { p } = await abrilSolo({ dia: '2027-03-31' }); await cobra(p, 0, 2100); await cobra(p, 1, 1600); await p.evaluate(() => App.flush()); await otroDia(p, '2027-05-02'); const r = (await plan(p, 2027))[3]; igual(r.entra, 3700, 'con lo que se cobró'); cierto(r.libre > -0.5, 'llega: ' + JSON.stringify(r));
  await ir(p, 'anual'); cierto(!/Abril ?faltan/.test((await p.innerText('.anlist')).replace(/\s+/g, ' ')), 'en el móvil');
});
prueba('meses pasados: lo que sobra en el mes en marcha es el dinero del mes de Inicio', async () => {
  for (const ancho of [390, 1440]) { const { p } = await aparato({ ancho, dia: '2027-03-02' }); await p.evaluate(() => App.mutate(() => { App.state.movements = App.state.movements.filter(m => !(m.month === '2027-03' && m.subId === 'internet')); })); const r = await p.evaluate(() => [Math.round(FF.monthLibre(App.state, '2027-03')), FF.monthVa(App.state, '2027-03').porPagar]); cierto(r[1] >= 50, 'falta por salir ' + r[1]);
    const t = (await texto(p, 'informes')).replace(/\./g, ''), m = ancho < 700 ? /Marzo(?: 2027)? en marcha.{0,60}?Sobran (\d+) €/.exec(t) : /Marzo 2027.{0,200}?([−\d]+),\d\d €(?= Febrero)/.exec(t); cierto(m && Math.abs(Number(m[1].replace('−', '-')) - r[0]) <= 1, ancho + ': ' + r[0] + ' en ' + t.slice(0, 500));
    await p.evaluate(() => App.ficha('mes', { ym: '2027-03' })); cierto(/falta por salir/.test(await p.innerText('#modal-root')), 'y el detalle lo dice'); }
});
prueba('hucha: un pago con fecha sin pagar sigue pendiente dos meses, y un recibo barato cuenta como pagado', async () => {
  const { p } = await aparato({ dia: '2027-04-02' }); const v = d => p.evaluate(d => FF.provNextDue(App.state, App.state.provisions.find(x => x.id === 'p_seguro'), d), d); igual(await v('2027-04'), '2027-04', 'no se pagó en marzo'); cierto(/Seguro del coche/.test(await texto(p, 'provisiones')), 'se ve'); igual(await v('2027-05'), '2028-03', 'los meses que aún no han llegado, como siempre');
  await p.evaluate(() => App.mutate(() => FF.addMovement(App.state, { type: 'gasto', date: '2027-04-02', subId: 'seguro', amount: 340, personId: App.state.members[0].id, accountId: 'hucha', provisionId: 'p_seguro', desc: 'Seguro' }, { allowDuplicate: true }))); igual(await v('2027-04'), '2028-03', 'pagado');
  igual(await p.evaluate(() => { const s = U.clone(App.state), q = { id: 'luz', name: 'Luz', subId: 'internet', kind: 'recibo', baseAmount: 200, indexPct: 0, dueMonth: '2027-04', periodMonths: 2, active: true }; s.provisions.push(q); const a = FF.provNextDue(s, q, '2027-04'); FF.addMovement(s, { type: 'gasto', date: '2027-04-02', subId: 'internet', amount: 40, personId: s.members[0].id, accountId: 'cc_a', desc: 'Luz' }, { allowDuplicate: true }); return [a, FF.provNextDue(s, q, '2027-04')]; }), ['2027-04', '2027-06'], 'recibo');
});
prueba('hucha: el simulador no cuenta dos veces lo que se mete el último día para enero, y el momento más justo es el mismo en todas partes', async () => {
  const { p } = await aparato({ ancho: 1440 }); igual(await p.evaluate(() => { const s = App.state, a = FF.huchaOpening(s, 2027), c = U.clone(s); c.movements.filter(m => m.month === '2027-01' && m.toAccountId === 'hucha' && m.origen === 'flujo').forEach(m => { m.date = '2026-12-31'; }); return [a, FF.huchaOpening(c, 2027)]; }), [300, 300], 'arranque');
  igual(await p.evaluate(() => { const f = v => FF.huchaJusto(v.slice(1).map((h, i) => ({ ym: 'm' + i, hucha: h })), v[0]), r = v => { const x = f(v); return [x.min.ym, x.ahora]; }; return [r([500, 300, 400, 200]), r([500, 100, 400, 200]), r([50, 300, 400, 200])]; }), [['m2', false], ['m0', false], ['m2', true]], 'el menor, también si es este mes o ahora');
});
prueba('textos: la app no habla de vosotros', async () => {
  const js = HTML.slice(HTML.indexOf('const FF_APP_VERSION')); cierto(!/'[^'\n]*\b(?:[Aa]justad|[Aa]ctualizad|[Pp]odíais|[Pp]odéis|queréis|sabéis|tenéis|habéis|[Rr]evisad|[Aa]puntad|[Vv]uestr[oa]s?)\b[^'\n]*'/.test(js), 'quedan textos en vosotros');
});
/* ---------- repaso pantalla por pantalla (30/12/2026) ---------- */
prueba('presupuesto: lo pagado de pagos futuros sin la hucha sale entre lo que más ha cambiado', async () => {
  const { p } = await aparato({ dia: '2027-04-02' }); const r = await p.evaluate(() => { const s = App.state, m = s.members[0].id; s.closed = []; s.movements.push({ id: 'ad', type: 'gasto', date: '2027-03-12', month: '2027-03', subId: 'seguro', amount: 340, personId: m, accountId: 'cc_a', desc: 'Seguro', createdAt: '2027-03-12T10:00:00.000Z' }); return FF.monthOutlook(s, '2027-03').causas.filter(c => c.name === 'Pagos futuros adelantados').map(c => [c.change, c.effect]); }); igual(r, [[340, -340]], 'la causa');
});
prueba('presupuesto: en un mes sin plan guardado, lo previsto que entra es el plan de ingresos', async () => {
  const { p } = await aparato(); igual(await p.evaluate(() => { const s = App.state; delete (s.monthPlans || {})['2027-02']; s.movements.find(m => m.type === 'ingreso' && m.month === '2027-02').amount += 100; const o = FF.monthOutlook(s, '2027-02'); return [o.base.entra, o.dif.entra, U.round2(o.acabar.libre - o.base.libre - o.dif.libre)]; }), [3600, 100, 0], 'previsto y diferencia');
});
prueba('ahorro: las aportaciones ya apuntadas no cuentan la hucha', async () => {
  const { p } = await aparato(); const r = await p.evaluate(() => { const s = App.state, g = FF.generatedSavings(s, '2027-02'), h = FF.huchaAccounts(s).map(a => a.id); return [g.total, U.round2(U.sum(s.movements.filter(m => m.month === '2027-02' && m.type === 'aportacion' && !h.includes(m.toAccountId)), m => m.amount))]; }); igual(r[0], r[1], 'solo ahorro'); cierto(r[0] > 0, 'hay ahorro');
});
prueba('año: antes de empezar con la hucha, la tabla pone lo apartado de verdad', async () => {
  const { p } = await aparato(); igual(await p.evaluate(() => { const s = App.state; s.settings.provReservesFrom = '2027-02'; s.movements = s.movements.filter(m => !(m.month === '2027-01' && m.toAccountId === 'hucha')); s.budget.current['2027-01'].seguro = 80; return FF.anoPlan(s, 2027)[0].hucha; }), 0, 'enero no apartó nada');
});
prueba('meses pasados: un mes con un apunte suelto, sin ingresos ni presupuesto, se ve pero no suma', async () => {
  for (const ancho of [390, 1440]) { const { p } = await aparato({ ancho }); const antes = await p.evaluate(() => reportData().gastos); await p.evaluate(() => { App.mutate(() => App.state.movements.push({ id: 'suelto', type: 'gasto', date: '2026-11-20', month: '2026-11', subId: 'bares', amount: 12, personId: App.state.members[0].id, accountId: 'cc_a', desc: 'Suelto', createdAt: '2026-11-20T10:00:00.000Z' })); App.rep = { from: '2026-10', to: '2027-03' }; }); const t = await texto(p, 'informes');
    euros(await p.evaluate(() => reportData().gastos), antes, 'no suma'); cierto(/Noviembre/.test(t) && /no se suma/.test(t), 'se ve y se dice'); }
});
prueba('compras: el mes en marcha o sin tickets no se compara con el anterior entero', async () => {
  const { p } = await aparato({ ancho: 1440, dia: '2027-03-24' }); await activa(p); await p.evaluate(() => App.mutate(() => { App.state.tickets = ['2027-01-10', '2027-02-10', '2027-03-10'].map((d, i) => ({ id: 'tk' + i, d, h: '10:00', t: 250 * (i + 1), l: [['PA', 200, 0, 250 * (i + 1)]] })); }));
  cierto(/En todo febrero fueron 5,00.€/.test(await texto(p, 'compras', '2027-03')), 'en marcha: la cifra del anterior, sin restar'); cierto(/2,50.€ más que en enero/.test(await texto(p, 'compras', '2027-02')), 'acabado: se compara'); const t = await texto(p, 'compras', '2027-04'); cierto(/Aún no hay tickets/.test(t) && !/menos que/.test(t), 'vacío');
});
prueba('hucha: para pasar dinero al ahorro solo salen cuentas de ahorro', async () => {
  const { p } = await aparato(); igual(await p.evaluate(() => { const s = App.state; s.accounts.push({ id: 'efe', name: 'Efectivo de Ana', owner: s.members[0].id, type: 'efectivo', pocketFrom: '2027-01-01' }); return huchaDestinos(s).map(a => a[0]).sort(); }), ['cartera', 'remunerada'], 'destinos');
});
prueba('ordenador: nada vacío ni cortado al empezar el mes ni con la ventana estrecha', async () => {
  const { p } = await aparato({ ancho: 1440, dia: '2027-04-01' }); await ir(p, 'presupuesto'); cierto(await p.$$eval('.qcols > div', l => l.every(d => d.offsetHeight > 40)), 'las dos columnas con algo');
  for (const width of [901, 1024, 1131, 1240, 1431]) { await p.setViewportSize({ width, height: 850 }); await ir(p, 'inicio'); await verAno(p, 2027); if (await p.locator('[data-act=anual-todo]', { hasText: 'Abrir' }).count()) await p.click('[data-act=anual-todo]'); await p.waitForTimeout(80); igual(await p.$$eval('.anot td, .anot input', l => l.filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.value || e.textContent)), [], 'cifras cortadas a ' + width); }
  await ir(p, 'liquidacion'); cierto(await p.$$eval('.nd .q', l => l.every(e => getComputedStyle(e).boxShadow === 'none' && getComputedStyle(e).backgroundColor === 'rgba(0, 0, 0, 0)')), 'el nombre, sin recuadro');
});
prueba('textos: sin guion suelto, sin «−0 €» y sin frases a medias', async () => {
  const { p } = await aparato({ ancho: 1440 }); igual(await p.evaluate(() => ['Tienda -', 'Tienda – ', 'Tienda - pan', 'Coca-Cola', ''].map(FF.limpio)), ['Tienda', 'Tienda', 'Tienda - pan', 'Coca-Cola', ''], 'concepto');
  await p.evaluate(() => { App.mutate(() => { App.state.movements.find(m => m.month === '2027-03' && m.subId === 'supermercado').desc = 'Tienda -'; }); }); cierto(!/Tienda -/.test(await texto(p, 'movimientos', '2027-03')), 'en Movimientos');
  await p.evaluate(() => App.ficha('mes', { ym: '2026-10' })); cierto(!/−0/.test(await p.innerText('#modal-root')), 'sin −0 €');
  const js = HTML.slice(HTML.indexOf('const FF_APP_VERSION')); cierto(!/que quieres tener|Pagos fijos sin generar|no llevan dinero apuntado|sin repartir['<]|sobrarán .{0,40}sin presupuestar/.test(js), 'frases viejas');
  igual(await p.evaluate(() => { App.route = 'compras'; return App.titulo(); }), await p.evaluate(() => comNombre()), 'en ordenador, el nombre entero'); const m = await aparato(); igual(await m.p.evaluate(() => { App.route = 'compras'; return App.titulo(); }), 'Compras', 'en el móvil, corto');
});
prueba('archivos: la versión coincide y no van datos dentro', async () => {
  const v = (HTML.match(/const FF_APP_VERSION = '([^']+)'/) || [])[1], sw = fs.readFileSync(path.join(raiz, 'sw.js'), 'utf8'); if (!process.argv[2]) igual((sw.match(/const VERSION = '([^']+)'/) || [])[1], v, 'versión de sw.js');
  cierto(/window\.FF_SEED = null;/.test(HTML), 'la app no lleva datos'); cierto(!/window\.FF_SYNC_(MOCK|GRAPH_TEST) *= *[^=]/.test(HTML), 'la app no lleva el OneDrive de mentira');
  const F = JSON.parse(fs.readFileSync(path.join(raiz, 'fondos-precios.json'), 'utf8')); cierto(F.v === 1 && Array.isArray(F.fondos) && F.precios, 'fondos-precios.json se puede leer');
});

(async () => {
  navegador = await chromium.launch(process.env.CI ? { channel: 'chrome' } : {}); const lista = pruebas.filter(t => !process.env.SOLO || t.nombre.includes(process.env.SOLO)); let mal = 0; const t0 = Date.now(); const cola = lista.slice();
  const obrero = async () => { let t; while ((t = cola.shift())) { try { await t.fn(); console.log('✓ ' + t.nombre); } catch (e) { mal++; console.log('✗ ' + t.nombre + '\n    ' + String(e.message).split('\n').slice(0, 4).join('\n    ')); } } };
  await Promise.all([1, 2, 3, 4].map(obrero)); await navegador.close();
  console.log('\n' + (lista.length - mal) + ' de ' + lista.length + ' comprobaciones bien (' + Math.round((Date.now() - t0) / 1000) + ' s)' + (mal ? '. NO SE PUEDE PUBLICAR.' : '.')); process.exit(mal ? 1 : 0);
})();
