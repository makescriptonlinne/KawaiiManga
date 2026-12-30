# Auditoría externa de los seis proveedores +18

**Fecha de comprobación:** 25 de diciembre de 2026. **Alcance:** rutas públicas y contrato/documentación observables; no se usaron credenciales, sesiones, cookies ni técnicas para superar controles de acceso. Las respuestas extraídas no siempre exponen el DOM completo, por lo que una ruta visible no equivale a una prueba de lectura end-to-end.

## Hallazgos por fuente

### nhentai — `nhentai.net`

- La documentación actual es [REST API v2](https://nhentai.net/api/v2/docs), [OpenAPI](https://nhentai.net/api/v2/openapi.json), [changelog](https://nhentai.net/api/v2/changelog) y [CDN API](https://nhentai.net/api/v2/cdn). La API key se administra en [Ajustes de cuenta](https://nhentai.net/user/settings#apikeys); las galerías/listados y fichas requieren `Authorization: Key …` o el token admitido por la operación.
- `GET /api/v2/search` no aparece en el OpenAPI vigente; no se afirma que una ruta heredada nunca responda, pero no tiene contrato verificable. Para listados documentados se usa `/galleries`, `/galleries/popular` y `/galleries/tagged?tag_id=…`; las búsquedas de tags usan `POST /tags/search`, que devuelve IDs numéricos y se debe resolver antes de consultar galerías etiquetadas.
- `/tags/{type}` es paginado. El sondeo público `/tags/category?sort=popular&page=1&per_page=1` devolvió `per_page:120`, así que el cliente no debe asumir que el servidor respeta `per_page`; el código anterior solo pedía página 1.
- El adaptador previo suponía `g.pages`, `g.cover` y `g.thumbnail` en la raíz. El esquema actual coloca imágenes bajo `images` y las rutas de CDN son paths relativos que deben concatenarse intactos al servidor devuelto por `/cdn`; el código anterior anteponía `galleries/{media_id}/` y podía fabricar una URL inválida.
- No se ejecutó búsqueda/detalle autenticados; el arreglo de título-search queda explícitamente limitado porque no hay endpoint oficial documentado para búsqueda de galerías por título. La clave local preexistente sigue en almacenamiento sin cifrar; no se obtiene ni se solicita una clave en esta auditoría.

### E-Hentai / ExHentai

- El formato de búsqueda por `f_search` y cursor `next` se describe en [Gallery Search Engine](https://ehwiki.org/wiki/Gallery_Search_Engine); referencias: [API](https://ehwiki.org/wiki/API), [FAQ](https://ehwiki.org/wiki/E-Hentai_Galleries_FAQ), [búsqueda pública](https://e-hentai.org/?f_search=test), [siguiente cursor](https://e-hentai.org/?f_search=test&next=4384480), [galería observada](https://e-hentai.org/g/4431604/6bafdf0151/).
- Búsqueda y enlaces `/g/{gid}/{token}/` se observaron en respuestas públicas. Las galerías grandes dividen miniaturas en índices `?p=N`; usar el último anchor de `.ptt` no identifica necesariamente el siguiente índice y podía saltar páginas. Los enlaces con query `?p=N` deben resolverse contra la URL actual de la galería, no contra la raíz del sitio.
- El detalle observado expone título `#gn`, `Length`, etiquetas `/tag/...` e imagen `og:image` como fallbacks útiles. Las páginas lectoras usan `/s/{token}/{gid}-{n}` y una imagen `#img`; si no se publica la imagen, no se debe informar una lista incompleta como éxito.
- ExHentai/sadpanda puede exigir sesión/cookies; no se intentó entrar ni reutilizar sesión. Los links del adaptador siguen en E-Hentai público.

### HentaiEra

- Rutas observadas: [búsqueda](https://hentaiera.com/?s=test), [categoría](https://hentaiera.com/category/image-set/?page=2), [ficha](https://hentaiera.com/gallery/249942/), [lector](https://hentaiera.com/view/249942/1/), [tag](https://hentaiera.com/tag/lolicon/), [home alternativo `.to`](https://hentaiera.to/).
- La muestra de ficha usa `/gallery/{id}/`, enlaza lectores `/view/{id}/{p}/` y comunica 30 páginas. El parser anterior buscaba solo `/chapter/` o `/read/`, por lo que no encontraba esos enlaces.
- La respuesta actual de `.com` para búsqueda/ficha/categoría/lector incluyó recursos `cdn-cgi/content?id=…` y contenido parcial/no interpretable; la búsqueda de prueba no expuso resultados. La extracción del lector no reveló una imagen. La home `.to` sí fue legible, pero no demuestra que sus rutas sean equivalentes. No se cambia el host ni se sortea Cloudflare.

### IMHentai

- Rutas actuales observadas: [búsqueda](https://imhentai.to/search?q=test), [página 2 de búsqueda](https://imhentai.to/search?q=test&page=2), [índice tags](https://imhentai.to/tags?page=1), [tag](https://imhentai.to/tag/public-use?page=1) y [página 2 del tag](https://imhentai.to/tag/public-use?page=2), [ficha](https://imhentai.to/g/709719/), [página de lectura 1](https://imhentai.to/g/709719/1/).
- Búsqueda y paginación por query son coherentes; `/tags?page=1` es un índice alfabético de letras, no una lista directa de tags. El parser anterior esperaba anchors `/tag/` en esa página y acababa mostrando un fallback estático de diez términos, que no representaba todos los tags.
- La ficha enlaza `/g/{id}/{p}/`; el parser genérico anterior podía crear un capítulo por cada página, no una sola acción de lectura. El extractor público no permitió confirmar selector/URL de imagen del lector; la página expuso título/copyright sin imagen visible en la extracción.

### Hentai2Read

- Rutas observadas: [browse](https://hentai2read.com/browse), [búsqueda](https://hentai2read.com/search?q=test), [categoría paginada](https://hentai2read.com/category/16-serialized/doujinshi/page-56), [ficha](https://hentai2read.com/original/72745-would-you-hook-up-for-a-bite-of-ice-cream), [lector](https://hentai2read.com/reader/76652-the-story-of-how-i-turned-my-bratty-gyaru-childhood-friend-into-my-sex-pet/120335/page-26), [ayuda oficial](https://hentai2read.com/help), [incidencia pública tras overhaul](https://github.com/yuzono/cursed-manga-extensions/issues/112).
- La reconstrucción reciente usa rutas `/original/{id}-{slug}`, `/doujinshi/{id}-{slug}` y `/imageset/{id}-{slug}`; la URL de categorías termina `/page-{n}`, no `?page=n`. El detalle muestra `Chapters (1)` y un enlace `Read this chapter` hacia `/reader/{slug}/{chapterId}/page-{n}`. El parser anterior no reconocía `/reader/`, fabricaba el detalle mismo como capítulo y construía mal la paginación por categoría.
- La búsqueda/browse público mostró listas, pero la extracción no confirmó todos los selectores o su mecanismo de continuación. La inspección del lector halló CAPTCHA y no expuso imagen; no se intentó resolverlo. El lector nuevo solo devolverá páginas si URL/imagen están presentes en la respuesta permitida.

### Hentai Nexus

- El host enlazado por el propio sitio es [hentainexus.com](https://hentainexus.com/); el dominio solicitado [hentai-nexus.com](https://hentai-nexus.com/) no resolvió DNS en esa comprobación. Rutas observadas: [búsqueda](https://hentainexus.com/?q=artist%3AMe), [página 2](https://hentainexus.com/page/2?q=), [búsqueda para paginador](https://hentainexus.com/page/search), [categorías](https://hentainexus.com/explore/categories), [grupo Tag](https://hentainexus.com/explore/categories/tag), [grupo Parody](https://hentainexus.com/explore/categories/parody), [ficha](https://hentainexus.com/view/15350), [lector](https://hentainexus.com/read/15350), [página lectora](https://hentainexus.com/read/15350/001).
- La forma `/?q=...`, `/page/{n}?q=...`, `/view/{id}` y `/read/{id}/{ordinal}` es observable. La página de categorías enlaza grupos (Artist, Author, Circle, Event, Magazine, Parody, Publisher, Tag), cuyos filtros regresan como `?q=tipo:valor`; el parser anterior solo buscaba href que contuviera `category` y no reunía los tags reales.
- El detalle expone 75 enlaces `/read/15350/001…075`; deben representarse como páginas de una lectura, no capítulos independientes. La extracción pública del lector solo mostró `Return to gallery`, no una imagen; el parser no debe inventar URL ni afirmar lectura correcta si esa respuesta no contiene una imagen.

## Estado de pruebas externas

Los hallazgos de arriba describen rutas/documentación actuales y limitaciones de la extracción pública. No son un test instalado dentro de Android/Windows. En especial, nhentai no se probó autenticado, HentaiEra devolvió contenido parcial con señales de Cloudflare, Hentai2Read mostró CAPTCHA en lector y Hentai Nexus no expuso imágenes lectoras al extractor. Esos casos se reportan como limitados/no comprobables, no como funciones garantizadas.
