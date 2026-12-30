# Evaluación de proveedor: Manhwa18

## Veredicto: condicionado; no integrar aún como lector

El dominio canónico indicado por el propio HTML es `https://manhwa18.net`. Las variantes `www` y HTTP también responden, pero anuncian el host HTTPS sin `www` como canónico; no redirigen al abrir la portada, así que el adaptador tendría que normalizar explícitamente el host y usar HTTPS. [1] [2] [3]

La portada expone navegación Browse, campo de búsqueda y enlaces a ficha y capítulo; el sitemap publica `/manga-list`, `/ranking` y `/search`, además de índices de manga y capítulos. Esto demuestra una superficie de catálogo navegable, pero no valida cada operación del adaptador ni la forma actual de sus respuestas. [1] [5] [6]

No encontré una API oficial documentada. `robots.txt` excluye `/api/` y las URL de búsqueda con parámetros; no consulté esas rutas. Un issue de una extensión de terceros describe datos JSON internos dentro de `data-page` del HTML, y un repositorio comunitario describe un scraper basado en Cheerio con una API propia. Son indicios de que alguien puede parsear páginas, no de que Manhwa18 publique, soporte o autorice una API de integración. [4] [7] [8]

La estructura de fichas/capítulos parece técnicamente abordable por scraping, pero es frágil: el issue de terceros documenta una corrección necesaria para leer fechas de capítulos. La portada y sitemap estaban disponibles durante esta revisión; esto no acredita SLA ni estabilidad del HTML. [6] [7]

**No verificado:** acceso anónimo al lector y entrega de imágenes. No abrí capítulos ni imágenes de obras. Por la misma razón, no se confirma si el lector exige login, aplica controles de edad o entrega imágenes directamente en WebView. [1]

**Permiso y condiciones:** las rutas consultadas `/terms`, `/terms-of-service`, `/privacy` y `/dmca` respondieron 404, y no encontré enlaces legales en la portada inspeccionada. No hay evidencia aquí de autorización para reutilizar, alojar, redistribuir o mostrar las obras. Una página pública o datos técnicamente accesibles no conceden esos derechos. [1] [9] [10] [11]

### Pasos concretos antes de reconsiderar

1. Obtener autorización escrita del operador y de los titulares pertinentes para indexar y mostrar fichas, capítulos e imágenes en una app de terceros, incluyendo territorios, duración, atribución y reglas de retirada.
2. Solicitar al operador una API/feed documentado y permiso expreso para consumirlo; aclarar por escrito cualquier incompatibilidad con las exclusiones de `robots.txt`. No depender de `/api/` ni de parámetros de búsqueda bloqueados sin permiso.
3. Acordar con el operador una prueba autorizada con material no explícito o de prueba para validar autenticación, WebView, origen de imágenes, hotlink/CORS, cambios de esquema, límites de solicitudes y estabilidad. Hasta completar esa prueba, `pages` debe figurar como no soportado/no verificado.
4. Si solo se obtiene permiso para catálogo, integrar como máximo metadatos y enlaces al sitio oficial; no implementar extracción ni redistribución de páginas.

## Referencias

[1]: https://manhwa18.net/ "Portada oficial de Manhwa18"
[2]: https://www.manhwa18.net/ "Variante www del dominio"
[3]: http://manhwa18.net/ "Variante HTTP del dominio"
[4]: https://manhwa18.net/robots.txt "Robots.txt oficial"
[5]: https://manhwa18.net/sitemap.xml "Índice de sitemap oficial"
[6]: https://manhwa18.net/sitemap-static.xml "Sitemap de páginas estáticas"
[7]: https://github.com/keiyoushi/extensions-source/issues/14375 "Issue técnico de extensión comunitaria sobre Manhwa18"
[8]: https://github.com/mrluffyx/adult-manhwa-scrapper "Scraper comunitario de Manhwa18"
[9]: https://manhwa18.net/terms "Ruta /terms consultada"
[10]: https://manhwa18.net/privacy "Ruta /privacy consultada"
[11]: https://manhwa18.net/dmca "Ruta /dmca consultada"
