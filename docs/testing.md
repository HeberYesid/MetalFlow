# Verificación reproducible

Desde una copia limpia con Node.js 26 ejecuta los comandos en orden.

```sh
npm ci
npm run lint
npm run coverage
npm run build
npm run test:sqlite
npx playwright install chromium
npm run test:e2e
npm audit
npm audit --omit=dev
```

Vitest mide las unidades importadas en las pruebas. La cobertura excluye las pantallas que se comprueban mediante Playwright. La prueba SQLite crea un almacén temporal en memoria, verifica una escritura, su reintento y el rechazo de otro origen.

Playwright usa dos contextos a 390 y 1366 px. Comprueba pestañas independientes, recarga, restauración, importación con errores y correcta, aprobación, descarga de Word y PDF y saldo de entrega parcial. El recorrido falla si detecta tráfico HTTP externo o solicitudes HTTP a la API. Para grabar el escritorio, define DEMO_VIDEO=1 antes de la prueba. Los resultados quedan en test-results.
