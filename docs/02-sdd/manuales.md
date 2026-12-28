# SDD: módulo Manuales

```mermaid
flowchart LR
  N[Notion] -->|API solo lectura| S[Edge Function sync_notion]
  C[Cron cada hora] --> S
  B[Backoffice: Sincronizar ahora] --> S
  S --> T[(Tablas de manuales)]
  S --> I[(Bucket privado de imagenes)]
  T -->|RLS is_member| P[Intranet: manuales.html]
  I -->|URL firmada| P
```

## Datos
- `manual_groups`: página raíz de Notion, nombre, orden, visible.
- `manuals`: grupo, página de Notion, subsección, título, editado en Notion, contenido (bloques propios en JSON), visible, enlace del video en Drive, versión y fecha del video.
- `manual_sync`: inicio, fin, resultado y errores de cada sincronización.

## Reglas
- Las subpáginas de un manual se leen dentro de él (`parent_id`); no tienen tarjeta propia.
- La página vive en `index.html` (vista `#manuales`), con su código en `assets/manuales.js`.
- Lectura solo para miembros; escritura de contenido solo por la función; admins editan grupos, visibilidad y video.
- El token de Notion es un secreto de la función (`NOTION_TOKEN`). Nunca en el repositorio ni en el navegador.
- Solo se reprocesan las páginas con fecha de edición nueva, por lotes (límite de Notion: unas 3 peticiones por segundo).
- Las imágenes de Notion caducan: se copian al bucket privado.
- El contenido se dibuja nodo por nodo, sin HTML crudo. Bloques no soportados: aviso "Ver en Notion".
- Solo se ocultan manuales cuando la sincronización del grupo terminó completa.

## Riesgos
- Videos (decisión 2026-12-28): Drive en lugar de YouTube, porque un video "No listado" lo ve cualquiera con el enlace. El permiso del video lo controla Drive, no la intranet: quien entra con correo externo necesita que se le comparta. El video se abre en Drive en una pestaña nueva (sin reproductor incrustado). Solo se aceptan enlaces `https://drive.google.com/file/d/<id>`.
- La estructura real de Notion aún no se ha inspeccionado: validar con una primera lectura antes de construir la vista.
- Manuales muy largos o con muchas imágenes pueden exceder el tiempo de la función: procesar por lotes y reanudar.

## Construcción por cortes
1. Conexión con Notion y lectura de la estructura.
2. Sincronización de texto y lista en la intranet.
3. Lectura del manual con imágenes.
4. Backoffice, cron y video.
