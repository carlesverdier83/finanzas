import re,html,subprocess,json
def get(u,*a):
    r=subprocess.run(['curl','-sSL','--compressed','-m','25','-w','\n%{http_code} %{url_effective}',*a,u],capture_output=True);t=r.stdout.decode('utf8','replace');return t.rsplit('\n',1)
def txt(h): return re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',re.sub(r'(?is)<(script|style).*?</\1>',' ',h))))
h,s=get('https://www.es.vanguard/profesionales/sitemap.xml');L=re.findall(r'<loc>([^<]+)',h)
C=[l for l in L if re.search(r'/fondo/.*/(global-stock-index-fund|euro-government-bond-index-fund|us-government-bond-index-fund)',l)];print('VAN',len(C));print('\n'.join(C))
for l in C:
    if not re.search(r'eur(-hedged)?-acc$|eur-acc$',l):continue
    h,s=get(l);t=txt(h);print('\n##',s,len(h),re.findall(r'IE00\w{8}',h)[:3])
    for m in list(re.finditer(r'2[2-9][ /.](?:dic|12)\w*[ /.]2026|2026-12-2[2-9]|(?i:valor liquidativo)|"navPrice|"nav"',h))[:6]:print('  V',h[max(0,m.start()-160):m.end()+160].replace('\n',' '))
for p in ['229558','LU0995332854']:
    h,s=get('https://www.blackrock.com/es/profesionales/productos/'+p+'/');t=txt(h);print('\nBLK',s,len(h),t[:120])
    for m in list(re.finditer(r'2[2-9][ /.](?:dic|12)\w*[ /.]2026',t))[:4]:print('  K',t[max(0,m.start()-120):m.end()+60])
