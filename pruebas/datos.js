/* Familia inventada para las comprobaciones y para la app de prueba. Ningún nombre, importe ni fecha es real.
   Importes redondos a propósito: las cuentas esperadas de comprobar.js se pueden rehacer a mano.
   Situación: 24 de marzo de 2027; enero y febrero terminados; marzo en curso.

   Cada mes entran 3.600 € y está previsto: 2.500 € de gastos, 600 € de ahorro y 100 € para la hucha. */
function datosInventados(FF) {
  const U = FF.U, s = FF.emptyState();
  const [a, b] = Object.keys(FF.defaultSplit({}, null));   // los identificadores internos de las dos personas
  const half = { [a]: 0.5, [b]: 0.5 };
  s.members = [{ id: a, name: 'Ana', kind: 'adulto', color: '#2F5D9B' }, { id: b, name: 'Luis', kind: 'adulto', color: '#A5466F' }];
  s.accounts = [
    { id: 'cc_a', name: 'Cuenta de Ana', entity: 'Banco Uno', owner: a, type: 'corriente', track: { date: '2026-12-31', balance: 2000, min: 200 } },
    { id: 'cc_b', name: 'Cuenta de Luis', entity: 'Banco Dos', owner: b, type: 'corriente' },
    { id: 'remunerada', name: 'Cuenta remunerada', entity: 'Banco Tres', owner: 'compartida', type: 'remunerada', defaultSplit: half, tae: 2 },
    { id: 'cartera', name: 'Cartera inventada', entity: 'Banco Tres', owner: 'compartida', type: 'inversion', defaultSplit: half },
    { id: 'hucha', name: 'Hucha de pagos futuros', entity: 'Banco Dos', owner: 'compartida', type: 'hucha', defaultSplit: half }];
  s.categories = [['vivienda', 'Vivienda', '#0F4C5C'], ['comida', 'Alimentación', '#5E8C6A'], ['transporte', 'Transporte', '#2F7F9B'], ['ocio', 'Ocio', '#7A5C99'], ['otros', 'Otros', '#6D6A5E']]
    .map(([id, name, color], order) => ({ id, name, color, order }));
  const presupuesto = {};
  const tipo = (id, catId, name, alMes, kind, mas) => { if (alMes) presupuesto[id] = alMes; s.subs.push(Object.assign({ id, catId, name, kind, need: 'basico', nature: 'ordinaria', aliases: [], liquidable: true, advance: false, active: true }, mas)); };
  tipo('alquiler', 'vivienda', 'Alquiler', 1000, 'fijo', { advance: true });
  tipo('internet', 'vivienda', 'Internet', 50, 'fijo');
  tipo('supermercado', 'comida', 'Supermercado', 800, 'diario');
  tipo('gasolina', 'transporte', 'Gasolina', 150, 'diario');
  tipo('bares', 'ocio', 'Bares y restaurantes', 300, 'ocasional');
  tipo('varios', 'otros', 'Otros gastos', 200, 'ocasional');
  tipo('seguro', 'transporte', 'Seguro del coche', 0, 'fijo', { nature: 'provisionable' });
  tipo('viajes', 'ocio', 'Viajes', 0, 'ocasional', { nature: 'provisionable' });
  const pago = (id, name, subId, baseAmount, dueMonth, mas) => s.provisions.push(Object.assign({ id, name, subId, accountId: 'hucha', baseAmount, indexPct: 0, dueMonth, periodMonths: 12, active: true }, mas));
  pago('p_seguro', 'Seguro del coche', 'seguro', 360, '2027-03');
  pago('p_viajes', 'Viaje de verano', 'viajes', 600, '2027-08', { takesSurplus: true });
  pago('p_imprevistos', 'Colchón para imprevistos', null, 240, null, { takesSurplus: true });
  const fijo = o => s.recurring.push(Object.assign({ active: true, from: '2027-01', day: 2 }, o));
  fijo({ id: 'rec_alq', name: 'Alquiler', type: 'gasto', subId: 'alquiler', amountFrom: 'budget', personId: a, accountId: 'cc_a', day: 28 });
  fijo({ id: 'rec_net', name: 'Internet', type: 'gasto', subId: 'internet', amountFrom: 'budget', personId: a, accountId: 'cc_a', day: 5 });
  fijo({ id: 'rec_nom_a', name: 'Nómina de Ana', type: 'ingreso', amountFrom: 'incomePlan', personId: a, day: 28 });
  fijo({ id: 'rec_nom_b', name: 'Nómina de Luis', type: 'ingreso', amountFrom: 'incomePlan', personId: b, day: 28 });
  fijo({ id: 'rec_ahorro_rem', name: 'Ahorro a la remunerada', type: 'aportacion', toAccountId: 'remunerada', personId: b, amountFrom: 'savPart', savPart: 'rem', savWhole: true, compensar: true, origen: 'flujo' });
  fijo({ id: 'rec_ahorro_car', name: 'Ahorro a la cartera', type: 'aportacion', toAccountId: 'cartera', personId: b, amountFrom: 'savPart', savPart: 'car', savWhole: true, compensar: true, origen: 'flujo' });
  // el ahorro lo pasa entero una persona; las líneas de la otra existen, pero apagadas
  ['rem', 'car'].forEach(k => fijo({ id: 'rec_ahorro_' + k + '_c', name: 'Ahorro (la otra persona)', type: 'aportacion', toAccountId: k === 'rem' ? 'remunerada' : 'cartera', personId: a, amountFrom: 'savPart', savPart: k, savWhole: true, origen: 'flujo', active: false }));
  Object.assign(s.settings, { cutDay: 25, inflationPct: 0, savingsTargetMonthly: 600, savingsSplit: 'mitad', savSplitCap: true, savingsBase: { rem: 200, car: 400 }, balanceFrom: '2027-01', provReservesFrom: '2027-01', monthPlanFrom: '2027-01', derivedBudgetFrom: '2027-01', sobranteFrom: '2027-02', supportFrom: '2027-01', reserveWho: b,
    clasif2612: true, cutOrderSet: true });   // datos ya al día: sin las conversiones de versiones antiguas
  s.settings.rule900 = { enabled: false, monthlyMin: 0, accountIds: ['cartera'], rateEnd: null };
  U.monthRange('2027-01', '2028-02').forEach(ym => {
    s.budget.current[ym] = Object.assign({}, presupuesto);
    s.incomePlan[ym] = { [a]: { amount: 2000, certainty: 'confirmado', kind: 'nomina' }, [b]: { amount: 1600, certainty: 'confirmado', kind: 'nomina' } };
  });
  let n = 0;
  const ap = o => s.movements.push(Object.assign({ id: 'inv' + (++n), desc: '', subId: null, personId: null, accountId: null, toAccountId: null, month: o.date.slice(0, 7), createdAt: o.date + 'T18:00:00.000Z', source: 'manual' }, o));
  ap({ date: '2026-12-31', type: 'aportacion', amount: 5000, toAccountId: 'remunerada', origen: 'inicial', split: half, desc: 'Saldo inicial' });
  ap({ date: '2026-12-31', type: 'aportacion', amount: 3000, toAccountId: 'cartera', origen: 'inicial', split: half, desc: 'Saldo inicial' });
  ap({ date: '2026-12-31', type: 'aportacion', amount: 300, toAccountId: 'hucha', origen: 'inicial', split: half, desc: 'Saldo inicial' });
  const cuotas = { p_seguro: 30, p_viajes: 50, p_imprevistos: 20 };
  [['2027-01', '2026-12-28'], ['2027-02', '2027-01-28'], ['2027-03', '2027-02-28']].forEach(([month, antes]) => {
    const d = dia => month + '-' + U.pad(dia);
    ap({ date: antes, month, type: 'ingreso', incomeKind: 'nomina', amount: 2000, personId: a, desc: 'Nómina', recurringId: 'rec_nom_a' });
    ap({ date: antes, month, type: 'ingreso', incomeKind: 'nomina', amount: 1600, personId: b, desc: 'Nómina', recurringId: 'rec_nom_b' });
    ap({ date: antes, month, type: 'gasto', subId: 'alquiler', amount: 1000, personId: a, accountId: 'cc_a', desc: 'Alquiler', recurringId: 'rec_alq' });
    ap({ date: d(5), type: 'gasto', subId: 'internet', amount: 50, personId: a, accountId: 'cc_a', desc: 'Internet', recurringId: 'rec_net' });
    ap({ date: d(2), type: 'aportacion', amount: 200, toAccountId: 'remunerada', personId: b, origen: 'flujo', split: half, compensar: true, desc: 'Ahorro a la remunerada', recurringId: 'rec_ahorro_rem' });
    ap({ date: d(2), type: 'aportacion', amount: 400, toAccountId: 'cartera', personId: b, origen: 'flujo', split: half, compensar: true, desc: 'Ahorro a la cartera', recurringId: 'rec_ahorro_car' });
    ap({ date: d(2), type: 'aportacion', amount: 100, toAccountId: 'hucha', personId: b, origen: 'flujo', split: half, compensar: true, reparto: Object.assign({}, cuotas), desc: 'Dinero para pagos futuros', recurringId: 'rec_reservas' });
    [[3, 'supermercado', 180, a, 'Súper del barrio'], [6, 'gasolina', 60, a, 'Gasolinera'], [9, 'supermercado', 170, b, 'Mercado'], [12, 'bares', 80, b, 'Restaurante'], [15, 'varios', 70, a, 'Ferretería'],
      [17, 'supermercado', 190, a, 'Súper del barrio'], [20, 'bares', 90, a, 'Cafetería'], [22, 'gasolina', 60, b, 'Gasolinera'], [23, 'supermercado', 160, b, 'Frutería']]
      .forEach(([dia, subId, amount, personId, desc]) => ap({ date: d(dia), type: 'gasto', subId, amount, personId, accountId: personId === a ? 'cc_a' : 'cc_b', desc }));
  });
  s.valuations = [{ id: 'val1', accountId: 'cartera', date: '2027-02-28', value: 3850, createdAt: '2027-02-28T20:00:00.000Z' }, { id: 'val2', accountId: 'cartera', date: '2027-03-20', value: 4275, createdAt: '2027-03-20T20:00:00.000Z' }];
  s.closed = ['2027-01', '2027-02'];
  s.settings.sobSkip = { '2027-01': 0, '2027-02': 0 };   // los sobrantes anteriores ya se decidieron
  return s;
}
if (typeof module !== 'undefined') module.exports = datosInventados;
