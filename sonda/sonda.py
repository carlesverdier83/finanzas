import subprocess,json
for k in 1,2:
    r=subprocess.run(['python3','sonda/precios.py'],capture_output=True,text=True);print('PASADA',k,r.returncode);print(r.stdout,r.stderr[-800:])
    F=open('fondos-precios.json').read()
    if k==2:print('IGUAL',F==G)
    G=F
print('JSON',json.dumps(json.loads(G)))
