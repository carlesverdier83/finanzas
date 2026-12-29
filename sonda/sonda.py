import re,html,subprocess,json
def get(u,*a):
    r=subprocess.run(['curl','-sSL','--compressed','-m','25','-w','\n%{http_code} %{url_effective}',*a,u],capture_output=True);t=r.stdout.decode('utf8','replace');return t.rsplit('\n',1)
def txt(h): return re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',re.sub(r'(?is)<(script|style).*?</\1>',' ',h))))
h,s=get('https://www.generali-investments.com/lu/en/institutional/fund-page/generali-investments-sicav-euro-bond-1-3-years-bx-LU0396183112');t=txt(h);print('GEN',s[:3]);
for m in list(re.finditer(r'NAV|2[2-9][/.]12[/.]2026|2026-12-2\d|Dec\w* 2026',t))[:14]:print('  G',t[max(0,m.start()-60):m.end()+90])
for m in list(re.finditer(r'(?i)"nav\w*"|2026-12-2[2-9]',h))[:8]:print('  Gh',h[max(0,m.start()-90):m.end()+120].replace('\n',' '))
h,s=get('https://www.es.vanguard/profesionales/sitemap.xml');L=re.findall(r'<loc>([^<]+)',h);print('VAN',s,len(L));print('\n'.join(l for l in L if re.search('index|bond|producto|fond',l,re.I))[:2500])
h,s=get('https://www.es.vanguard/profesionales');print(len(h))
for m in list(re.finditer(r'IE00B03HD191|IE0007472990|IE0007471471|navPrice|"nav"|2026-12-2[3-9]',h))[:10]:print('  V',h[max(0,m.start()-250):m.end()+250].replace('\n',' '))
# ¿Trae Finect la divisa y los cierres de otros días? Estructura alrededor de lastQuote
h,s=get('https://www.finect.com/fondos-inversion/LU0995332854')
for k in ['lastQuote','itemProp="price','"offers"']:
    for m in list(re.finditer(re.escape(k),h))[:2]:print('F',k,h[max(0,m.start()-500):m.end()+300].replace('\n',' '))
