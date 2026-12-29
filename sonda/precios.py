import datetime, html, json, re, subprocess, sys, zoneinfo
A = 'fondos-precios.json'
F = json.load(open(A, encoding='utf8'))
hoy = datetime.datetime.now(zoneinfo.ZoneInfo('Europe/Madrid')).date().isoformat()
# La gestora, cuando publica sus precios en una página abierta, va por delante de los buscadores de fondos.
VG = 'https://www.es.vanguard/profesionales/producto/fondo/'
GESTORA = {
    'IE00B03HD191': VG + 'renta-variable/9837/global-stock-index-fund-eur-acc',
    'IE0007472990': VG + 'renta-fija/9971/euro-government-bond-index-fund-eur-acc',
    'IE0007471471': VG + 'renta-fija/9284/us-government-bond-index-fund-eur-hedged-acc',
}
MES = {m: n for n, m in enumerate('ene feb mar abr may jun jul ago sep oct nov dic'.split(), 1)}
num = lambda t: float(t.replace('.', '').replace(',', '.'))
def pagina(u):
    r = subprocess.run(['curl', '-sSL', '--compressed', '-m', '40', '--retry', '2', u], capture_output=True)
    return r.stdout.decode('utf8', 'replace')
def texto(h):
    h = re.sub(r'(?is)<(script|style).*?</\1>', ' ', h)
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', h)))
def vanguard(i):   # tabla con los últimos diez días
    if i not in GESTORA: return {}
    t = texto(pagina(GESTORA[i]))
    if 'ISIN: ' + i not in t or 'Fecha Valor de activos neto (EUR)' not in t: return {}
    t = t.split('Fecha Valor de activos neto (EUR)', 1)[1].split('Descargar', 1)[0]
    return {f'{a}-{MES[m[:3]]:02d}-{int(d):02d}': num(p)
            for d, m, a, p in re.findall(r'(\d{1,2}) ([a-z]{3})\w* (\d{4}) ([\d.]+,\d+) €', t) if m[:3] in MES}
def finect(i):     # datos de Morningstar, con la divisa indicada
    h = pagina('https://www.finect.com/fondos-inversion/' + i)
    d = re.search(r'Datos a <time dateTime="(\d{4}-\d\d-\d\d)', h)
    p = re.search(r'"productID":"isin:' + i + r'".*?"offers":\{"@type":"Offer","price":"([\d.]+)","priceCurrency":"([A-Z]{3})"', h, re.S)
    if not d or not p: return {}
    d, v = d[1], float(p[1])
    if p[2] != 'EUR':   # el fondo en yenes: se pasa a euros con el cambio oficial del BCE de ese mismo día
        c = pagina(f'https://data-api.ecb.europa.eu/service/data/EXR/D.{p[2]}.EUR.SP00.A?startPeriod={d}&endPeriod={d}&format=csvdata')
        c = re.search(re.escape(d) + r',([\d.]+)', c)
        if not c: return {}
        v = round(v / float(c[1]), 4)
    return {d: v}
def quefondos(i):
    m = re.search(r'Valor liquidativo:\s*([\d.]+,\d+)\s*EUR.{0,120}?Fecha:\s*(\d\d)/(\d\d)/(\d{4})',
                  texto(pagina('https://www.quefondos.com/es/fondos/ficha/index.html?isin=' + i)))
    return {f'{m[4]}-{m[3]}-{m[2]}': num(m[1])} if m else {}
fallos = []
for f in F['fondos']:
    i = f['isin']; s = F['precios'].setdefault(i, []); ult = s[-1][0] if s else ''
    margen = .01 if i == 'LU0309035367' else .001   # en yenes, cada web usa un cambio algo distinto
    leido, nuevos, err = {}, dict(map(tuple, s)), None
    for web in (vanguard, finect, quefondos):
        r = {d: v for d, v in web(i).items() if d <= hoy and v > 0}
        print(i, web.__name__, max(r.items()) if r else 'sin precio')
        for d, v in r.items(): leido.setdefault(d, []).append(v)
    if not leido: err = 'ninguna web ha dado precio'
    for d in sorted(leido):
        if d <= ult: continue   # lo ya guardado no se cambia
        v = leido[d]; antes = nuevos[max(nuevos)] if nuevos else v[0]
        if max(v) / min(v) - 1 > margen: err = f'las webs no coinciden el {d}: {v}'
        elif abs(v[0] / antes - 1) > .15: err = f'cambio de más del 15 %: {antes} -> {v[0]}'
        else: nuevos[d] = v[0]
    s[:] = [list(x) for x in sorted(nuevos.items())]
    print('  ', ult, '->', s[-1] if s else 'nada', err or '')
    if err: fallos.append(i)
if len(fallos) == len(F['fondos']): sys.exit('Ningún fondo se ha podido leer: no se guarda nada')
F['consulta'] = {'fecha': hoy, 'fallos': fallos}
json.dump(F, open(A, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
