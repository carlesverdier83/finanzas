import re,html,subprocess,concurrent.futures as cf
def get(u,*a):
    r=subprocess.run(['curl','-sSL','--compressed','-m','25','-w','\n%{http_code} %{url_effective}',*a,u],capture_output=True);t=r.stdout.decode('utf8','replace');return t.rsplit('\n',1)+[r.stderr.decode()[:120]]
def txt(h): return re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',re.sub(r'(?is)<(script|style).*?</\1>',' ',h))))
def bour(u):
    h,s,_=get(u);t=txt(h);i=t.find('dernier cours connu');return u[-12:]+' '+s[:3]+' '+t[max(0,i-330):i+45]
B=['MP-354995','0P00011FPY','MP-74729','0P0001BHMC','0P00011MU2','MP-489369','0P0000A82V','0P0000VJRQ','0P00000W6H']
with cf.ThreadPoolExecutor(3) as x:
    for o in x.map(bour,['https://www.boursorama.com/bourse/opcvm/cours/'+b+'/' for b in B]):print('B',o)
def ver(u):
    h,s,e=get(u);t=txt(h);o=[f'\n## {u} -> {s} {len(h)} {e}',t[:250]]
    for i in ['IE00B03HD191','LU1654546347','LU0996175948','LU0396183112','LU0309035367','IE00B67T5G21','LU0995332854','AT0000A1XLV3']:
        for m in list(re.finditer(i,h))[:2]:o.append(f'  {i}: '+h[max(0,m.start()-150):m.end()+250].replace('\n',' '))
    o+=['  enl '+l for l in sorted(set(re.findall(r'(?:href=|<loc>)"?([^"<> ]*(?:LU0396183112|euro-bond-1-3|euro-bond-1-3y|global-stock-index|us-government-bond-index|euro-government-bond-index|LU0996175948|A1XLV3|responsible-reserve|short-term-money-market-jpy|usd-government)[^"<> ]*)',h,re.I)))[:12]]
    return '\n'.join(o)
U=['https://www.es.vanguard/','https://www.es.vanguard/sitemap.xml','https://www.es.vanguard/profesional/producto','https://www.amundi.es/sitemap.xml','https://www.amundi.es/inversores-particulares/product/view/LU0996175948','https://www.amundi.es/retail/product/view/LU0996175948','https://www.amundi.lu/retail/product/view/LU0996175948','https://www.amundietf.es/es/particulares/productos/equity/x/lu0996175948',
'https://www.generali-investments.com/sitemap.xml','https://www.generali-investments.com/lu/en/institutional/fund-page/generali-investments-sicav-euro-bond-1-3-years-bx-LU0396183112','https://www.generali-investments.com/es/es/institutional/our-funds','https://www.erste-am.com/en/private-investors/funds/x/AT0000A1XLV3','https://am.pictet.com/es/es/intermediarios/fondos/x/LU0309035367','https://www.am.pictet/es/spain/funds/LU0309035367','https://www.assetmanagement.pictet/es/spain/funds/LU1654546347']
with cf.ThreadPoolExecutor(8) as x:
    for o in x.map(ver,U):print(o)
