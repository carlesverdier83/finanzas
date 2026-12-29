import re,html,subprocess,json
def get(u,*a):
    r=subprocess.run(['curl','-sSL','--compressed','-m','25','-w','\n%{http_code} %{url_effective}',*a,u],capture_output=True);t=r.stdout.decode('utf8','replace');return t.rsplit('\n',1)+[r.stderr.decode()[:120]]
# 1. ¿Finect lleva dentro más decimales, la divisa y precios de más días?
for i in ['LU0309035367','IE00B67T5G21','LU0396183112']:
    h,s,_=get('https://www.finect.com/fondos-inversion/'+i);print('\n==',i,s,len(h))
    for k in ['2026-12-2','14.08','101225','147.9','"currency"','"isin"','liquidative','netAsset','lastPrice','/api/','"nav']:
        m=[x.start() for x in re.finditer(re.escape(k),h)];print(k,len(m),[h[max(0,p-90):p+110].replace('\n',' ') for p in m[:2]])
# 2. tipos del BCE
h,s,_=get('https://data-api.ecb.europa.eu/service/data/EXR/D.JPY.EUR.SP00.A?startPeriod=2026-12-21&format=csvdata');print(s);print('\n'.join(','.join(l.split(',')[6:9]) for l in h.splitlines()))
# 3. condiciones y robots
for u in ['https://www.finect.com/robots.txt','https://www.quefondos.com/robots.txt','https://www.boursorama.com/robots.txt','https://www.blackrock.com/robots.txt','https://am.pictet.com/robots.txt','https://www.amundi.es/robots.txt','https://www.vanguard.co.uk/robots.txt','https://www.es.vanguard/robots.txt','https://www.generali-investments.com/robots.txt','https://www.erste-am.com/robots.txt']:
    h,s,e=get(u);print('\n--',s,e);print(h[:900] if '<html' not in h.lower() else 'html')
