# Comprobaciones

Nada de esta carpeta lleva datos reales ni se publica con la app.

- `comprobar.js`: abre la app con una familia inventada y un OneDrive de mentira, y comprueba las cuentas, el cierre del mes, la hucha, la sincronización, las copias y que se abran todas las pantallas. `node pruebas/comprobar.js`
- `app-de-prueba.js`: hace la app de prueba. `node pruebas/app-de-prueba.js salida.html`. No se debe servir desde github.io: compartiría el almacenamiento del navegador con la app de verdad (se niega a arrancar allí).
- `datos.js` y `onedrive-inventado.js`: los datos y el OneDrive inventados.

Al cambiar la app: subir los cambios a una rama, esperar a que «Comprobar y publicar» salga en verde y solo entonces pasarlos a `main`. La versión va en `index.html` y en `sw.js`.
Un fallo nuevo se arregla añadiendo primero su comprobación.
