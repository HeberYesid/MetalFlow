# Contrato de solicitudes

El modo SQLite usa HTTP. La demo llama a la misma función api dentro de la pestaña. El sitio estático no ofrece una API pública.

| Operación | Finalidad |
| --- | --- |
| GET /api/state | Reconstruir el estado actual y evaluar vencimientos |
| POST /api/imports/preview | Comparar el catálogo sin guardar |
| POST /api/imports/confirm | Registrar productos |
| POST /api/customers | Guardar una ficha |
| POST /api/review | Previsualizar un documento |
| POST /api/quotes | Registrar una cotización |
| POST /api/quotes/{id}/approve | Aprobar |
| POST /api/delivery-notes | Emitir remisión |
| GET /api/documents/C-{id} | Recuperar datos para generar la cotización |

Las escrituras reciben JSON con revision y data, origen coincidente e Idempotency-Key UUID. La API devuelve 409 ante una revisión desactualizada, 400 para datos inválidos y 403 para solicitudes no permitidas. El navegador genera los archivos a partir de los datos del documento.
