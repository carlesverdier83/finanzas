import concurrent.futures as cf,html,re,subprocess,time,urllib.robotparser as rp,urllib.parse as up
I='IE00B03HD191 LU0995332854 IE0007472990 LU1654546347 LU0996175948 LU0396183112 LU0309035367 AT0000A1XLV3 IE00B67T5G21 IE0007471471'.split()
W=['https://www.finect.com/fondos-inversion/{}','https://www.quefondos.com/es/fondos/ficha/index.html?isin={}',
'https://www.fondsweb.com/de/{}','https://www.onvista.de/fonds/{}','https://www.finanzen.net/fonds/{}','https://www.comdirect.de/inf/fonds/{}',
'https://www.fundsquare.net/search-results?ajaxContentView=renderContent&isISIN=O&lang=EN&search={}','https://www.ariva.de/{}','https://www.boerse-frankfurt.de/fund/{}',
'https://global.morningstar.com/es/buscar?query={}','https://www.morningstar.es/es/util/SecuritySearch.ashx?q={}','https://www.quantalys.com/Recherche?q={}',
'https://www.boursorama.com/recherche/?query={}','https://www.fundinfo.com/en/LandingPage/Data?query={}','https://www.cnmv.es/portal/consultas/busqueda?isin={}',
'https://www.erste-am.at/de/private-anleger/fonds/x/{}','https://www.dasinvestment.com/fonds/{}','https://www.wallstreet-online.de/suche?q={}',
'https://www.fondsdiscount.de/fonds/{}/','https://www.rankia.com/fondos-de-inversion/{}','https://www.fundssociety.com/?s={}','https://www.moneycontroller.es/fondos-de-inversion/{}','https://www.ebn24.com/?searchWhat=isin&searchFor={}']
D=re.compile(r'\b(?:2[1-9][./-]12[./-](?:20)?26|2026-12-2[1-9]|(?:2[1-9]) (?:dic|Dec|Dez|déc)\w*\.? (?:de )?2026|Dec(?:ember)? 2[1-9], 2026)\b')
def get(u):
    r=subprocess.run(['curl','-sSL','--compressed','-m','25','-w','\n%{http_code} %{url_effective}',u],capture_output=True);t=r.stdout.decode('utf8','replace');return t.rsplit('\n',1)+[r.stderr.decode()[:100]]
def txt(h):
    h=re.sub(r'(?is)<style.*?</style>',' ',h);return re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',h)))
def una(w):
    o=['\n=== '+w];p=up.urlsplit(w);b,s,_=get(f'{p.scheme}://{p.netloc}/robots.txt');R=rp.RobotFileParser();R.parse(b.splitlines() if s.startswith('200') and '<html' not in b.lower() else [])
    ok=R.can_fetch('*',w.format(I[0]));o.append(f'robots {s[:3]} permitido={ok}')
    if not ok:return o
    for n,i in enumerate(I):
        h,s,e=get(w.format(i));t=txt(h);V=[(m[0],t[max(0,m.start()-70):m.end()+40]) for m in D.finditer(t)]
        o.append(f'{i} {s[:170]} {len(h)} {e} fechas={sorted({v[0] for v in V})}');[o.append('     '+v[1]) for v in V[:3 if n<3 else 2]]
        if n==1 and not V and not any('     ' in x for x in o):o.append('  texto: '+t[:300]);break
        time.sleep(1)
    return o
with cf.ThreadPoolExecutor(12) as x:
    for o in x.map(una,W):print('\n'.join(o))
