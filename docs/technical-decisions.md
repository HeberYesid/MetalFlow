# Decisiones técnicas

- **Historial de eventos.** Una operación válida añade un cambio. El dominio reconstruye el estado con replay. Esto facilita reproducir decisiones y conservar documentos. El coste de lectura crece con el historial, por lo que una versión de alto volumen necesitaría mediciones y puntos de control.
- **Reintentos.** Una clave UUID y el resumen de ruta y cuerpo permiten reconocer la misma solicitud. Una revisión obsoleta requiere refrescar antes de guardar.
- **Almacenamiento.** Store desacopla el dominio de SQLite y de la sesión. El navegador es controlado por el visitante. Su contenido no ofrece garantías de autenticidad.
- **Descargas.** Excel y los generadores de documentos se cargan bajo demanda. Se pueden descargar documentos sin enviarlos a un servicio externo.
- **Límites.** La persistencia depende del espacio de almacenamiento de la pestaña. No hay cuentas, sincronización entre equipos ni entregas reales de mensajes.
