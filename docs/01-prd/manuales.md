# PRD: módulo Manuales (nivel Modular)

## Problema
Los procesos viven en Notion. El equipo necesita consultarlos desde la intranet, siempre al día y sin cuenta de Notion.

## Alcance de la primera versión
- Menú "Manuales" > "Manuales de Procesos" (quedan abiertos otros tipos).
- Página propia: buscador, filtro por grupo y tarjetas agrupadas (grupo, subsección, título, fecha de edición, estado del video).
- Lectura del manual dentro de la intranet, con texto e imágenes.
- Videos (llegan después) en una unidad compartida de Google Drive con acceso restringido: se pega el enlace en el backoffice. Sin enlace: "Video pronto".
- Backoffice: grupos (páginas de Notion a sincronizar), "Sincronizar ahora", estado de la última sincronización, ocultar manuales y poner videos.
- Acceso: todos los miembros de la intranet ven todos los manuales.

## Fuera de alcance
Editar en la intranet, escribir en Notion, permisos por grupo, generar videos, bases de datos de Notion.

## Criterios de aceptación
1. Un cambio en Notion se ve en la intranet en máximo una hora, o al pulsar "Sincronizar ahora".
2. Una página nueva bajo un grupo aparece sola; una eliminada deja de mostrarse.
3. Si Notion falla, la intranet sigue mostrando la última versión buena.
4. Sin sesión de miembro no se lee ningún manual ni imagen.
5. Las plantillas no se publican.
6. Si el manual se edita después de publicar el video, se ve "Video por actualizar".
