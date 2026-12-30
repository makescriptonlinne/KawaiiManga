# Notas verificadas para implementación de APIs

Fecha de consulta: 29 de diciembre de 2026.

## Rule34.xxx

- Documentación oficial: `https://api.rule34.xxx/` y guía `https://rule34.xxx/?page=help&topic=dapi`.
- Endpoint de posts: `https://api.rule34.xxx/index.php?page=dapi&s=post&q=index`.
- Parámetros documentados: `limit` (máximo 1000 por petición), `pid` (número de página), `tags` (combinaciones válidas del buscador), `id`, `json=1`, `fields=tag_info`.
- API devuelve una respuesta de error “Missing authentication” en prueba no explícita `tags=rating:safe&limit=1&json=1`; la guía requiere `user_id` y `api_key` personales. No incluir credenciales propias de la app.
- Términos oficiales `https://rule34.xxx/?page=tos`: uso de API/CDN prohíbe anuncios y paywalls en todos los clientes (apps y webs); no más de una API key por usuario; automatización de consultas solo mediante API y sin saturar.
- Términos del sitio: no menores ni contenido sexual de menores, no uso automatizado salvo buscadores o API autorizada. La app debe incorporar exclusiones y no recuperar medios que contradigan esos límites.
- La API es para posts/ilustraciones etiquetadas, no se verificaron capítulos o episodios. Una ficha de app puede presentar post, tags, rating, score, preview y link oficial; no presentarlo como catálogo de episodios ni fuente de anime regular.

## MangaUpdates

- API oficial `https://api.mangaupdates.com/v1`, OpenAPI `https://api.mangaupdates.com/openapi.yaml`.
- Búsqueda: `POST /series/search`; JSON usa `search`, `page`, `perpage`, `orderby`, `genre`, `type`, entre otros. Respuesta tiene `total_hits`, `page`, `per_page`, `results[].record`.
- Resultado: `series_id`, `title`, `url`, `description`, `image.url.original`, `image.url.thumb`, `type`, `year`, `bayesian_rating`, `genres[].genre`, `last_updated`.
- Prueba pública POST de búsqueda de `Naruto` respondió 200, con campos anteriores y `series_id=17360452316`. GET `/series/{id}` respondió 200 e incluyó `associated[]` (títulos alternativos), descripción y datos editoriales.
- GET `/genres` respondió 200 con lista de géneros, incluidos `Adult` y `Hentai`; el adaptador visible no debe pasar estos filtros ni mezclar categorías adultas sin una puerta explícita.
- Política en `https://api.mangaupdates.com/`: búsquedas de series/release/forum alrededor de 2 req/s por cliente; User-Agent identificable, caché, backoff en 429/503, atribución y link al origen, no espejo masivo; uso comercial desaconsejado.
- Esta API solo ofrece metadatos; no entrega páginas lectoras.

## Comprobaciones adicionales durante la implementación

- `POST /v1/series/search` devuelve HTTP 400 si `search` es una cadena vacía: la API exige longitud de 1 a 400 caracteres. Por eso el catálogo usa una búsqueda amplia no vacía y siempre permite introducir un título; no se simula un endpoint de catálogo que la API no ofrece.
- Una petición `GET /v1/series?page=1&perpage=3&orderby=rating` devolvió 405 (solo permite POST/OPTIONS), así que el adaptador usa el endpoint de búsqueda POST.
- El esquema OpenAPI `SeriesSearchRequestV1` confirma `type` y `genre` como arreglos de strings, `page`/`perpage` como enteros, `orderby` como campo enumerado y categorías de orden como `rating`, `date_added`, etc. `SeriesSearchResponseV1` proporciona `total_hits`, `page`, `per_page`.
- Se validó búsqueda pública `search='a'` y `search='Naruto'` con HTTP 200; la búsqueda amplia permite devolver resultados aunque no se pueda consultar con query vacía.
