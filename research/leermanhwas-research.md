# Investigación técnica: LeerManhwas

Fecha de verificación: 25-12-2026. Se consultaron páginas oficiales en línea y repositorio público de solicitudes de fuentes.

## Fuentes consultadas
- Página oficial: https://leermanhwas.com/
- Búsqueda oficial usada como prueba: https://leermanhwas.com/search/?s=solo
- Prueba de parámetro erróneo: https://leermanhwas.com/search/?q=solo (no encuentra; el form usa `s`)
- Ficha oficial: https://leermanhwas.com/manhwa/me-corrompere-junto-al-emperador/
- Página de resultados por género: https://leermanhwas.com/genero/drama/
- Página 2 de catálogo: https://leermanhwas.com/page/2/
- Capítulo de prueba: https://leermanhwas.com/manhwa/me-corrompere-junto-al-emperador/capitulo-208/
- Solicitud técnica de fuente: https://github.com/keiyoushi/extensions-source/issues/16810 (confirma contenido manhwa/español, búsqueda, fichas, capítulos e imágenes; cerrada como duplicada)
- Solicitud duplicada con clasificación: https://github.com/keiyoushi/extensions-source/issues/12533 (indica expresamente 18+/NSFW = yes; cerrada como duplicada)

## Hallazgos observados directamente
- El HTML de inicio se sirve como página de catálogo con rutas de fichas `/manhwa/<slug>/`. Las portadas exponen `img.img-latest`, `data-src`/`src` y nombres alternativos en `alt`.
- Formulario oficial de búsqueda: `GET /search/` con input `name="s"`. `/search/?s=solo` devolvió fichas y paginación; `?q=solo` no produjo resultados.
- Paginación de búsqueda, catálogo y géneros es HTML bajo `#pagination`; los enlaces visibles muestran `data-page` y `href`. El sitio usa páginas numeradas; el buscador probado comienza con `/search/?s=solo&page=1`, y la siguiente URL es `/search/?s=solo&page=2`. Para la portada, `/page/2/` devolvió página 2. Las categorías usan `/genero/<slug>/page/<n>/`.
- Géneros van por `/genero/<slug>/`; ficha de prueba expuso enlaces Drama, Fantasía y Romance bajo `/genero/.../`.
- Ficha de manga: título en `h1.main-info-title`, portada `img.img-cover`, metadatos en `.main-info`, géneros en un `<li>` cuyo h5 es “Géneros”, estado en una sección con h5 “Estado”, aliases/títulos alternativos en el primer `<li>` de `.main-info-list`, capítulos en `ul.chapter-list` con enlaces `.leermos` y `title`/`.chapter-name`.
- La página del lector probada no usa iframe; imágenes reales se exponen en `<img>` con URLs `https://cdn01.leermanhwas.com/online/<id>/<capítulo>/<página>-60.jpg`. Hay que considerar atributos lazy (`data-src`) además de `src`; la ruta de capítulo es el slug bajo `/manhwa/<slug>/capitulo-<id>/`.
- El sitio se etiqueta públicamente como 18+/NSFW; el proveedor debe registrarse como `adult: true`, no mezclarse en `API.searchAll()` y quedar tras el acceso opcional y el menú “Proveedores adicionales”.

## Límites de la investigación
- Se verificaron de forma directa un término de búsqueda, una ficha, una página de género, página 2 de catálogo y una página de lectura. El mapa completo de géneros, el total exacto de resultados/páginas y las variaciones del marcado por serie quedan sujetos a comprobaciones sintéticas/de integración antes de finalizar.
