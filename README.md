# MetalFlow

**Proyecto ficticio de portafolio · Gestión comercial B2B**

[Probar la demo](https://heberyesid.github.io/MetalFlow/) · [Ver video con controles](docs/demo.webm) · [Arquitectura](docs/architecture.md) · [Pruebas](docs/testing.md)

[![Recorrido de MetalFlow desde el panel hasta la entrega parcial](docs/recorrido.webp)](docs/demo.webm)

Una empresa industrial necesita convertir una lista de productos en una oferta y entregar el pedido por partes sin perder el saldo pendiente. MetalFlow recorre ese proceso desde el catálogo hasta la remisión. La empresa, los clientes, los importes y las conversaciones son ficticios. El proyecto no representa un encargo comercial ni acredita resultados de producción.

## Pruébalo en dos minutos

1. Abre **Cotizaciones** y elige una pendiente. Revisa cantidades y precios antes de aprobar.
2. Descarga el PDF o Word. [Ejemplo de cotización](docs/cotizacion.pdf).
3. Para probar el ciclo completo, sigue el [recorrido guiado](docs/demo.md).
4. Pulsa **Restaurar demo** para volver a los datos iniciales.

La demo no pide registro. Los cambios se conservan en la sesión de la pestaña. Usa solo datos ficticios. Los mensajes se simulan y no se envían.

| Catálogo | Revisión | Remisión |
| --- | --- | --- |
| ![Importación](docs/screenshots/importacion.png) | ![Revisión](docs/screenshots/revision.png) | ![Remisión](docs/screenshots/remision.png) |

[Vista móvil](docs/screenshots/movil.png) · [Oferta aprobada](docs/screenshots/aprobada.png)

## Implementación

- **React y TypeScript** para la interfaz adaptable y los formularios.
- **Zod y Decimal.js** para validar entradas y calcular totales en COP.
- **API compartida y registro de eventos** con control de revisión y claves de idempotencia.
- **SQLite** para desarrollo local y almacenamiento de sesión para la demo pública.
- **XLSX, pdf-lib y docx** para importar productos y generar documentos en el navegador.
- **Vitest y Playwright** para probar reglas, persistencia, aislamiento y flujos comerciales.

La implementación de referencia para Workers y D1 queda separada de la demo. Los adaptadores de mensajería, IA y archivo no están conectados al sitio.

## Ejecutar localmente

Con Node.js 26 y npm instalados, ejecuta desde la raíz del proyecto.

```sh
npm ci
npm run dev
```

Abre la dirección local que muestra Vite. Para probar la API HTTP con persistencia en local.sqlite, usa `npm run dev:sqlite`. Este servidor de desarrollo carece de autenticación y debe permanecer en el equipo local. Para compilar el sitio estático usa `npm run build`.

[Reglas](docs/business-rules.md) · [API](docs/api.md) · [Decisiones técnicas](docs/technical-decisions.md) · [Seguridad](SECURITY.md)

## Autor y derechos

[HeberYesid](https://github.com/HeberYesid) · Proyecto de portafolio publicado sin licencia abierta. Las dependencias mantienen sus respectivas licencias.
