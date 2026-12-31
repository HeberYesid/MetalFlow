# Dos recorridos, un dominio

```mermaid
flowchart TD
  A[React] --> B[Cliente de solicitudes]
  B -->|Demo| C[Transporte en el navegador]
  B -->|Desarrollo con SQLite| D[Servidor local de Vite]
  C --> E[API y validación]
  D --> E
  E --> F[Dominio y reconstrucción de eventos]
  E --> G{Store}
  G -->|Demo| H[sessionStorage]
  G -->|Local| I[SQLite]
  A --> J[Excel, PDF y Word bajo demanda]
```

El despliegue entrega archivos estáticos. La demo crea el historial al abrir la pestaña y lo conserva al recargar. Una pestaña duplicada puede heredar una copia inicial. Las modificaciones posteriores son independientes. Restaurar reemplaza el historial. Empezar en blanco crea otro vacío.

La API local escucha en 127.0.0.1 y usa local.sqlite. El modo de pruebas usa SQLite en memoria. El Worker y los adaptadores de mensajería, archivo e interpretación son código de referencia para pruebas. El sitio público no despliega el Worker ni realiza llamadas a proveedores.
