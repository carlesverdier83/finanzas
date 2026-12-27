/* Un OneDrive de mentira, en memoria: contesta a lo que la app pide a Microsoft con datos inventados.
   No sale nada a internet. Lo usan las comprobaciones y la app de prueba.
   Dos personas: «ana» es la dueña de la carpeta y «luis» entra por la carpeta compartida. */
function oneDriveInventado(guardado) {
  const D = { archivos: (guardado && guardado.archivos) || {}, carpetas: (guardado && guardado.carpetas) || { 'Finanzas familiares': 1 }, n: (guardado && guardado.n) || 0 };
  const raiz = 'Finanzas familiares', bytes = t => (typeof Buffer !== 'undefined' ? Buffer.byteLength(t) : new TextEncoder().encode(t).length);
  const json = (status, body) => ({ status, body: JSON.stringify(body || {}) });
  const item = (ruta, a) => ({ id: 'id-' + ruta, name: ruta.split('/').pop(), eTag: '"' + a.v + '"', size: bytes(a.texto), lastModifiedDateTime: a.cuando, lastModifiedBy: { user: { displayName: a.quien } }, '@microsoft.graph.downloadUrl': 'https://descarga.invalid/' + encodeURIComponent(ruta) });
  const api = {
    D, peticiones: [], fallar: null,   // fallar(metodo, ruta) puede devolver un número de error, para simular cortes
    carpetaDe: quien => ({ driveId: 'disco-inventado', folderId: 'carpeta-inventada', name: raiz, webUrl: 'https://onedrive.invalid/', owner: quien === 'ana', sharedBy: quien === 'ana' ? '' : 'Ana' }),
    leer: nombre => { const a = D.archivos[raiz + '/' + nombre]; return a ? JSON.parse(a.texto) : null; },
    poner(nombre, dato, quien) { const ruta = raiz + '/' + nombre; D.archivos[ruta] = { texto: typeof dato === 'string' ? dato : JSON.stringify(dato), v: ++D.n, cuando: new Date().toISOString(), quien: quien || 'ana' }; return D.archivos[ruta]; },
    atender(metodo, url, cab, cuerpo) {
      const u = new URL(url), p = decodeURIComponent(u.pathname); const quien = String(cab.authorization || cab.Authorization || '').replace('Bearer tok-', ''); api.peticiones.push(metodo + ' ' + p + u.search);
      if (u.hostname === 'descarga.invalid') { const a = D.archivos[p.slice(1)]; return a ? { status: 200, body: a.texto } : json(404); }
      const f = api.fallar && api.fallar(metodo, p); if (f) return json(f);
      if (p === '/v1.0/me/drive/root:/' + raiz) return quien === 'ana' ? json(200, { id: 'carpeta-inventada', name: raiz, webUrl: 'https://onedrive.invalid/', parentReference: { driveId: 'disco-inventado' } }) : json(404);
      let m = p.match(/^\/v1\.0\/drives\/disco-inventado\/items\/carpeta-inventada\/children$/);
      if (m && metodo === 'POST') { const b = JSON.parse(cuerpo), r = raiz + '/' + b.name; if (D.carpetas[r]) return json(409); D.carpetas[r] = 1; return json(201, { id: 'id-' + r, name: b.name, folder: {} }); }
      m = p.match(/^\/v1\.0\/drives\/disco-inventado\/items\/carpeta-inventada:\/([^:]+)(:\/(content|children))?$/); if (!m) return json(400, { error: 'petición no prevista: ' + metodo + ' ' + p });
      const ruta = raiz + '/' + m[1], a = D.archivos[ruta], carpeta = ruta.split('/').slice(0, -1).join('/');
      if (m[3] === 'children') return D.carpetas[ruta] ? json(200, { value: Object.keys(D.archivos).filter(r => r.startsWith(ruta + '/')).map(r => item(r, D.archivos[r])) }) : json(404);
      if (!m[3]) return a ? json(200, item(ruta, a)) : json(404);
      if (!D.carpetas[carpeta]) return json(404);
      const si = cab['if-match'] || cab['If-Match'];
      if (si && (!a || si !== '"' + a.v + '"')) return json(412);
      if (a && u.searchParams.get('@microsoft.graph.conflictBehavior') === 'fail') return json(409);
      api.poner(m[1], cuerpo, quien); return json(a ? 200 : 201, item(ruta, D.archivos[ruta]));
    }
  };
  return api;
}
if (typeof module !== 'undefined') module.exports = oneDriveInventado;
