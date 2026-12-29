import re,html,subprocess
from concurrent.futures import ThreadPoolExecutor as P
def get(u,*a):
    r=subprocess.run(['curl','-sSL','--compressed','-m','25','-w','\n%{http_code} %{url_effective}',*a,u],capture_output=True);t=r.stdout.decode('utf8','replace');return t.rsplit('\n',1)
def txt(h): return re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',re.sub(r'(?is)<(script|style).*?</\1>',' ',h))))
K=re.compile(r'(?i)robot|scrap|raspad|automatiz|automátic|automated|spider|crawler|data mining|minería|uso personal|personal use|no comercial|reproduc')
def legal(b):
    h,s=get(b);E=sorted({(m[1],re.sub('<[^>]+>','',m[2]).strip()) for m in re.finditer(r'(?is)<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>',h) if re.search(r'(?i)legal|condicion|términos|terms|aviso',m[1]+re.sub('<[^>]+>','',m[2]))})
    o=['\nLEGAL '+b+' '+s];vis=set()
    for u,n in E:
        if u.startswith('/'):u=re.match(r'https?://[^/]+',s.split(' ',1)[1])[0]+u
        if not u.startswith('http') or u in vis or len(vis)>5 or u.lower().endswith('.pdf'):continue
        vis.add(u);h2,s2=get(u);t=txt(h2);o.append(f' - {n[:50]} {s2} {len(t)}');o+=['     · '+t[max(0,m.start()-170):m.end()+170] for m in list(K.finditer(t))[:9]]
    return '\n'.join(o)
with P(5) as x:
    for o in x.map(legal,['https://www.finect.com/fondos-inversion','https://www.es.vanguard/profesionales','https://www.blackrock.com/es/profesionales','https://www.quefondos.com/es/fondos/ficha/index.html?isin=IE00B03HD191','https://www.erste-am.com/en']):print(o)
h,s=get('https://www.es.vanguard/profesionales/producto/fondo/renta-variable/9837/global-stock-index-fund-eur-acc')
print('TABLA',re.findall(r'<th[^>]*scope="row"[^>]*>\s*(\d{1,2} \w+ \d{4})\s*</th><td[^>]*>(?:<!-+>)*\s*([\d.,]+)&nbsp;(\S+)',h));t=txt(h);i=t.find('24 dic 2026');print(t[max(0,i-500):i+400])
