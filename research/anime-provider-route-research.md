# Investigación de rutas de proveedores Anime — consolidado

**Fecha de comprobación de los datos fuente:** 6 de diciembre de 2026.  
**Alcance:** consolidación de los siete resultados suministrados; no se realizó investigación web nueva. Las afirmaciones reflejan las observaciones reportadas y no implican una nueva comprobación de disponibilidad al momento de leer este informe.

## Resumen ejecutivo

Los resultados describen siete proveedores con estados muy distintos. Se observaron rutas públicas utilizables en TioAnime, AnimeAV, MonosChinos (host observado: `vww.monoschinos2.net`), HenaoJara y, mediante extracción web pese a limitaciones de acceso, JK2Anime. AnimeFLV tiene portada, catálogo, filtro de género y fichas confirmados, pero no búsqueda ni ruta de episodio legibles en las pruebas disponibles. AnimeJara está **sin resolver por DNS** en la comprobación directa; sus rutas interiores no deben tratarse como vigentes por una extracción de portada que podría ser cacheada.

Se repiten tres problemas de diseño de adaptadores: selectores rígidos que no siguen el DOM vigente; confusión entre texto visible, slug y parámetro real; y supuestos de APIs/rutas de episodios o servidores que no fueron observados. El criterio recomendado es implementar solo rutas sustentadas por hrefs, formularios, HTML o JavaScript público observado; etiquetar expresamente lo no confirmado y devolver resultados vacíos con diagnóstico recuperable cuando falte evidencia o contenido.

## Convenciones para leer las rutas

- **Hecho observado / confirmada:** la fuente reporta una respuesta pública o una ruta/formulario/JS observado y, cuando se indica, una prueba concreta. La plantilla general puede tener menos certeza que el ejemplo individual.
- **Inferida / no confirmada:** la ruta se deduce del código heredado, de un enlace no comprobado o de un ejemplo aislado; no debe anunciarse como funcional.
- **Prueba negativa:** el intento no produjo contenido legible o falló antes de obtener respuesta HTTP. Esto **no equivale por sí solo a un 404**.
- Las etiquetas de servidores se refieren a nombres visibles reportados; no se siguieron ni reprodujeron medios. Los hosters pueden variar según episodio.

## Vista comparativa

| Proveedor y host observado | Estado observado | Lo más importante para el adaptador |
|---|---|---|
| TioAnime — `tioanime.com` | Activo; avisos PHP de falta de espacio en varias páginas | Selectores y géneros heredados no coinciden; sugerencias POST confirmadas, sin endpoint independiente de episodios/servidores. |
| AnimeAV — `animeav1.com` | Activo | Búsqueda usa `search`, no `q`; portada y catálogo son semánticamente distintos; filtros son menú/casillas, no `<select>`. |
| MonosChinos — `vww.monoschinos2.net` | Activo en el host exacto observado | Paginación AJAX devuelve HTML por POST a `/anime/ajax_pagination`, no el JSON/ruta que espera el adaptador antiguo. |
| JK2Anime — `jkanime.net` | Páginas legibles por extractor; navegador interactivo desafió Cloudflare y petición HTTP básica dio 403 | HTML GET observado; no API JSON confirmada. Mantener fallos de acceso como recuperables y no eludir desafío. |
| AnimeFLV — `www4.animeflv.net` | Portada, browse, género y ficha extraíbles; algunas pruebas sin contenido | Búsqueda, episodios y servidores siguen sin confirmación; no deducirlos ni convertir falta de extracción en 404. |
| AnimeJara — `animejara.com` | **Fallo DNS / no disponible en verificación directa** | No actualizar el adaptador con rutas interiores heredadas hasta que el host resuelva y las páginas se verifiquen. |
| HenaoJara — `ww1.henaojara.net` | Activo; aviso PHP en un módulo de portada | `buscar` y slugs de género confirmados; distinguir recientes agregados de emisión; POST `/hj` solo documentado, no ejecutado. |

## Hallazgos por proveedor

### 1. TioAnime (`tioanime`)

**Hechos observados.** El dominio configurado `tioanime.com` está activo y sirve portada, directorio, ficha y página de episodio. La portada presenta episodios recientes; `/directorio` presenta catálogo paginado; `/directorio?q=number%206` devolvió resultados; la ficha de No. 6 expone título, sinopsis, géneros y datos de episodios; `/ver/number-6-1` respondió como página de episodio. La búsqueda de sugerencias `POST /api/search`, con campo `value=<texto>`, fue probada con HTTP 200 y JSON según el JS público. El JS de ficha expone `anime_info`, `episodes` y `episodes_details`; no se observó endpoint independiente para episodios. En episodios, `var videos` contiene nombres de servidores, pero no se abrieron reproductores. Géneros usan valores slug: el formulario envía `genero[]`, y las fichas enlazan la variante singular `genero=accion`. Varias páginas mostraron avisos PHP repetidos `session_start()/No space left on device`; aun así, parte del contenido se servía.

**Rupturas identificadas en el adaptador.** El selector de búsqueda/directorio no corresponde a las tarjetas actuales `article.anime` bajo `ul.animes`; portada usa `article.episode` bajo `ul.episodes`. `p.genres span.badge` no encuentra los géneros revisados: son enlaces a `/directorio?genero=slug`. Enviar el nombre traducido de género no es equivalente al slug. La miniatura inferida `/uploads/thumbs/{slug}-{episodio}.jpg` no coincide con la muestra: ficha usa `/uploads/thumbs/{id}.jpg` para imagen de episodios. La ruta `/servers` no se observó.

**Acciones concretas.** Mantener el host oficial observado. Parsear enlaces que comiencen `/anime/` y `/ver/` dentro de los artículos semánticos y evitar cadenas largas de contenedores. En ficha tomar `h1.title`, `p.sinopsis`, `div.thumb img`; recopilar género por href `/directorio?genero=` y conservar el slug. Leer los arreglos JS de forma tolerante y validar antes de construir `/ver/{slug}-{número}`; no fabricar miniaturas a partir de slug. Para sugerencias usar el POST documentado como capacidad opcional, y para resultados completos mantener `/directorio?q=...`. Manejar HTML vacío/avisos del servidor sin cambiar a dominios homónimos.

**Rutas y evidencia.**

| Uso | Ruta observada y método | Evidencia | Estado/alcance |
|---|---|---|---|
| Últimos episodios | `GET https://tioanime.com/` | [Portada](https://tioanime.com/) | Confirmada. |
| Directorio | `GET https://tioanime.com/directorio` | [Directorio](https://tioanime.com/directorio) | Confirmada; tarjetas `article.anime`. |
| Sugerencias | `POST https://tioanime.com/api/search`, `value=<texto>` | [JS oficial](https://tioanime.com/assets/js/tio.js?v=1.2.3) | Confirmada; mínimo de 2 caracteres según JS público. |
| Búsqueda completa | `GET https://tioanime.com/directorio?q={texto}` | [Prueba `number 6`](https://tioanime.com/directorio?q=number%206) | Confirmada para muestra. |
| Ficha y arreglo de episodios | `GET https://tioanime.com/anime/{slug}` | [Ficha No. 6](https://tioanime.com/anime/number-6) | Confirmada; el arreglo está embebido, sin endpoint independiente observado. |
| Episodio y nombres de servidores | `GET https://tioanime.com/ver/{slug}-{número}` | [Episodio No. 6, 1](https://tioanime.com/ver/number-6-1) | Confirmada para ejemplo; solo nombres visibles, permanencia del formato de `videos` menos segura. |
| Género, formulario | `GET https://tioanime.com/directorio?genero%5B%5D={slug}` | [Filtro Acción](https://tioanime.com/directorio?genero%5B%5D=accion) | Confirmado; formulario plural y valor slug. |
| Género, enlace de ficha | `GET https://tioanime.com/directorio?genero={slug}` | [Ficha No. 6](https://tioanime.com/anime/number-6) | La ficha enlaza esta variante singular, confirmada para el género observado. |

**Servidores nombrados en muestra:** Mega, StreamSB (`embedsb.com`), Amus (`v.tioanime.com`), Okru (`ok.ru`), Mepu (`v.tioanime.com`), YourUpload (`yourupload.com`), Netu (`hqq.tv`). La lista no es contrato estable.

### 2. AnimeAV (`animeav`)

**Hechos observados.** `animeav1.com` respondió con páginas públicas de catálogo, búsqueda, ficha, episodio y portada. El formulario de búsqueda usa `search`; `?search=naruto` devolvió resultados, mientras `?q=naruto` cargó el catálogo predeterminado. La portada tiene secciones de episodios actualizados y animes agregados, sin API separada observada. Las fichas enlazan episodios bajo `/media/{slug}/{número}`. La ruta de filtro con slug `?genre=historico&page=3` devolvió un listado filtrado y hay enlaces de género observados. El menú de filtros, no obstante, usa casillas `genre[]` con valores numéricos; no se confirmó el resultado del envío de ese formulario. La lista de servidores se ve en página de episodio, pero no se observó endpoint independiente ni se verificó contrato de hidratación `data.embeds.SUB/DUB`.

**Rupturas y acciones.** El método de episodios recientes del adaptador consulta `/catalogo?page=1`, que es catálogo y no la lista pública de la portada. Leer recientes desde la portada si esa es la semántica deseada. Cambiar parámetro de búsqueda a `search`; no asumir un `<select>` para géneros ni afirmar que el formulario de `genre[]` se probó. Extraer detalles y episodios de enlaces internos y tratar JSON/hidratación como optimización no contractual. Limitar servidores a nombres visibles; no asumir Voe, Byse o MP4Upload como hosts confirmados. Las imágenes observadas incluyen `cdn.animeav1.com/covers/{id}.jpg` y `/backdrops/{id}.jpg`, pero validar cada recurso antes de depender de todos los IDs.

**Rutas y evidencia.**

| Uso | Ruta observada y método | Evidencia | Estado/alcance |
|---|---|---|---|
| Catálogo | `GET https://animeav1.com/catalogo?page=1` | [Catálogo](https://animeav1.com/catalogo?page=1) | Confirmada. |
| Búsqueda | `GET https://animeav1.com/catalogo?search={texto}` | [Búsqueda Naruto](https://animeav1.com/catalogo?search=naruto) | Confirmada; `search` es el nombre del campo. |
| Parámetro alternativo | `GET https://animeav1.com/catalogo?q={texto}` | [Prueba negativa `q`](https://animeav1.com/catalogo?q=naruto) | No es búsqueda confirmada; muestra catálogo predeterminado. |
| Ficha | `GET https://animeav1.com/media/{slug}` | [One Piece](https://animeav1.com/media/one-piece) | Confirmada. |
| Episodio | `GET https://animeav1.com/media/{slug}/{número}` | [Episodio 9](https://animeav1.com/media/kikansha-no-mahou-wa-tokubetsu-desu-2nd-season/9) | Confirmada para ejemplo. |
| Servidores | La página pública del episodio, misma ruta anterior | [Episodio 9](https://animeav1.com/media/kikansha-no-mahou-wa-tokubetsu-desu-2nd-season/9) | Lista visible confirmada; endpoint separado no observado. |
| Género | `GET https://animeav1.com/catalogo?genre={slug}&page={n}` | [Histórico, página 3](https://animeav1.com/catalogo?genre=historico&page=3) | Ruta filtrada confirmada para el ejemplo; no confundir slug de enlace con valores numéricos de casillas. |
| Portada/actualizados | `GET https://animeav1.com/` | [Portada](https://animeav1.com/) | Confirmada; secciones diferenciadas. |

**Servidores:** nombres reportados HLS, Voe, Byse, MP4Upload; solo la lista visible en la página examinada está respaldada y no hay confirmación de exhaustividad o de dominios individuales.

### 3. MonosChinos (`jkanime`; host exacto `vww.monoschinos2.net`)

**Hechos observados.** El host exacto suministrado respondió el 6 de diciembre de 2026. `/animes` sirve catálogo y paginación; `?buscar=naruto` devuelve búsqueda. La ficha `/anime/koori-no-jouheki` fue observada. JavaScript público documenta un POST relativo `./ajax_pagination`, que desde ficha resuelve a `/anime/ajax_pagination`; la prueba de la ficha respondió HTTP 200 con HTML y 24 enlaces de episodio. Parámetros observados: `acc=episodes`, `i={id}`, `u={slug}`, `p={página}` como `application/x-www-form-urlencoded`. No es la ruta antigua `/ajax_pagination/{id}` ni `/anime/{slug}/ajax_pagination`, y el resultado no es el JSON `eps/paginate_url/caps` que esperaba el código heredado. Página de episodio `/ver/koori-no-jouheki-episodio-1` confirmada; nombres visibles de servidores, no API separada. El filtro de géneros se representa mediante `li[data-value]` dentro del control `data-name=genero`; `/genero/comedia` y `?genero=comedia&pag=1` funcionaron en las pruebas reportadas.

**Rupturas y acciones.** Actualizar la llamada AJAX según método, ruta, parámetros y HTML observados; validar status/cuerpo y deduplicar episodios. No buscar anclas `/genero/` para enumerar el filtro: extraer `li[data-value]` y preservar etiqueta y slug. La descripción aparece en un `<p>` sin clase en la muestra, por lo que los selectores de sinopsis deben ser semánticos y tolerantes. Resolver imágenes con `data-src` o `src`. Aclarar semántica de “latest”: `/animes` es catálogo mientras portada `/` lista últimos capítulos enlazados a `/ver/`. No sustituir el host observado por un homónimo.

**Rutas y evidencia.**

| Uso | Ruta observada y método | Evidencia | Estado/alcance |
|---|---|---|---|
| Catálogo | `GET https://vww.monoschinos2.net/animes` | [Catálogo](https://vww.monoschinos2.net/animes) | Confirmada. |
| Búsqueda | `GET https://vww.monoschinos2.net/animes?buscar={consulta}` | [Búsqueda Naruto](https://vww.monoschinos2.net/animes?buscar=naruto) | Confirmada para muestra. |
| Ficha | `GET https://vww.monoschinos2.net/anime/{slug}` | [Ficha Koori no Jouheki](https://vww.monoschinos2.net/anime/koori-no-jouheki) | Ejemplo confirmado; patrón generalizado con confianza media. |
| Episodios paginados | `POST https://vww.monoschinos2.net/anime/ajax_pagination` con `acc=episodes&i=...&u=...&p=...` | [JS público](https://vww.monoschinos2.net/cdn/index.js?v=1796548483) | Confirmada en la prueba reportada, HTTP 200/24 enlaces HTML. |
| Episodio y servidores visibles | `GET https://vww.monoschinos2.net/ver/{slug}-episodio-{n}` | [Episodio 1](https://vww.monoschinos2.net/ver/koori-no-jouheki-episodio-1) | Ejemplo confirmado; lista por episodio puede variar. |
| Opciones de género | HTML de `GET /animes`, `li[data-value]` | [Catálogo](https://vww.monoschinos2.net/animes) | DOM confirmado; no anclas `/genero/` para enumeración. |
| Género | `GET https://vww.monoschinos2.net/genero/{slug}` | [Comedia](https://vww.monoschinos2.net/genero/comedia) | Confirmada para Comedia. |
| Género/paginación | `GET https://vww.monoschinos2.net/animes?genero={slug}&pag={n}` | [Comedia, página 1](https://vww.monoschinos2.net/animes?genero=comedia&pag=1) | Confirmada para muestra; generalización media-alta. |

**Servidores nombrados en muestra:** Bysesukior (`bysesukior.com`), Doodstream (`doodstream.com`), Dhcplay (`dhcplay.com`), Voe (`voe.sx`), Veev (`veev.to`), Mixdrop (`mixdrop.ag`), Mp4upload (`mp4upload.com`). Son etiquetas visibles, no garantía de disponibilidad.

### 4. JK2Anime (`jk2anime`; `jkanime.net`)

**Hechos observados.** El extractor web pudo leer páginas públicas. La raíz muestra catálogo/episodios recientes; `/buscar/tokyo/` devuelve resultados; fichas como Tokyo Revengers y Dragon Ball Super y episodios enlazados responden en extracción. El género Romance y su paginación `?p=2` se observaron. No se confirmó API JSON/JS pública. La página de episodio muestra control/opciones de servidor, sin ruta independiente. Hay discrepancia entre extracciones: una muestra indicó Desu/Magi; otra también Mega, Streamwish, Vidhide, VOE, Filemoon, Mixdrop, Mp4upload, Streamtape y Doodstream. **Limitación de acceso:** navegador interactivo mostró desafío de Cloudflare y petición HTTP básica a raíz devolvió 403. No se intentó eludirlos.

**Pruebas negativas y rupturas.** `/generos/` no produjo contenido extraíble y no se considera válida. `/directorio` entregó texto para solicitar animes, no catálogo completo. La ruta literal `/buscar/$` no sirve como plantilla; el ejemplo verificado es `/buscar/tokyo/`. No debe afirmarse que el inventario de servidores sea exhaustivo ni idéntico entre herramientas.

**Acciones concretas.** Consumir las páginas GET observadas, generar URL desde hrefs extraídos y parsear DOM por contexto/destino, no por posición. Codificar consulta y validar resultados. Descubrir episodios desde ficha. Respetar `?p=` para páginas de género. Implementar errores recuperables ante CAPTCHA/HTML vacío/403; no declarar catálogo exhaustivo de géneros hasta observar un índice público. Solo leer nombres visibles de servidores; no seguir medios ni resolver tokens.

**Rutas y evidencia.**

| Uso | Ruta observada y método | Evidencia | Estado/alcance |
|---|---|---|---|
| Portada/catálogo reciente | `GET https://jkanime.net/` | [Raíz](https://jkanime.net/) | Página confirmada por extractor; acceso básico/interactivo limitado. |
| Búsqueda | `GET https://jkanime.net/buscar/{consulta}/` | [Tokyo](https://jkanime.net/buscar/tokyo/) | Ejemplo confirmado; patrón generalizado. |
| Ficha | `GET https://jkanime.net/{slug}/` | [Tokyo Revengers](https://jkanime.net/tokyo-revengers-santen-sensou-hen/) | Ejemplo confirmado; patrón con confianza media. |
| Episodio y servidores visibles | `GET https://jkanime.net/{slug}/{número}/` | [Episodio 8](https://jkanime.net/tokyo-revengers-santen-sensou-hen/8/) | Ejemplo confirmado; lista variable/inconsistente entre extracciones. |
| Género/paginación | `GET https://jkanime.net/genero/{slug}/?p={n}` | [Romance](https://jkanime.net/genero/romance/) | Romance y `?p=2` confirmados; plantilla general media-baja; índice exhaustivo no confirmado. |
| Ruta descartada como válida | `GET https://jkanime.net/generos/` | [Prueba de `/generos/`](https://jkanime.net/generos/) | Sin contenido extraíble; no usar como ruta confirmada. |
| Ruta candidata inválida | `/buscar/$` | [Búsqueda verificada que la contradice](https://jkanime.net/buscar/tokyo/) | No válida como plantilla; usar href/ruta comprobada. |

**Servidores:** en las muestras se reportaron Desu, Magi, Mega, Streamwish, Vidhide, VOE, Filemoon, Mixdrop, Mp4upload, Streamtape y Doodstream; discrepancia explícita entre extracciones, así que lista variable y no exhaustiva.

### 5. AnimeFLV (`animeflv`; host exacto `www4.animeflv.net`)

**Hechos observados.** `fetch` extrajo portada, directorio, filtro por género y fichas. La portada muestra últimos episodios; `/browse` muestra lista, filtros y paginación; `?genre=accion` confirmó el filtro Acción; fichas como `/anime/dandelion` y Hokuto no Ken respondieron con título, sinopsis y géneros. Sin embargo, `browse?q=naruto` y `browse?q=one%20piece` devolvieron cero contenido extraíble; la URL candidata `/ver/hokuto-no-ken-fist-of-the-north-star-14` también devolvió cero contenido. El navegador falló en portada con `net::ERR_HTTP_RESPONSE_CODE_FAILURE`, aunque `fetch` sí extrajo. La ficha mostraba encabezado “Lista de episodios”, pero el texto extraído no mostró filas enlazadas; no se determinó si son dinámicas.

**Qué no está confirmado.** Búsqueda por `q` es solo una hipótesis de baja confianza; no se verificó formulario ni nombre del campo. La ruta candidata `/ver/...` no confirma una ruta de episodio: sin contenido extraíble no se sabe si existe, es válida pero dinámica, o falló la extracción. No hay servidores observados ni endpoint de servidores confirmado. Estas pruebas no prueban un 404.

**Acciones concretas.** Mantener host sin cambiar a homónimos. Usar la portada para recientes, `/browse` para catálogo, género probado y hrefs reales `/anime/{slug}` para fichas. Antes de implementar búsqueda, comprobar el formulario público (action, method, name) y una consulta de prueba. No construir endpoints de episodio/servidor hasta obtener página pública legible; devolver vacío con diagnóstico. Resolver hrefs relativos contra el host y no inferir slugs desde títulos.

**Rutas y evidencia.**

| Uso | Ruta observada y método | Evidencia | Estado/alcance |
|---|---|---|---|
| Recientes | `GET https://www4.animeflv.net/` | [Portada](https://www4.animeflv.net/) | Confirmada por extracción, sección últimos episodios. |
| Directorio | `GET https://www4.animeflv.net/browse` | [Browse](https://www4.animeflv.net/browse) | Confirmada. |
| Filtro de género | `GET https://www4.animeflv.net/browse?genre=accion` | [Acción](https://www4.animeflv.net/browse?genre=accion) | Confirmada para ese slug; no todos probados. |
| Búsqueda candidata | `GET https://www4.animeflv.net/browse?q={consulta}` | [Prueba Naruto](https://www4.animeflv.net/browse?q=naruto) y [One Piece](https://www4.animeflv.net/browse?q=one%20piece) | **No confirmada**; cero contenido extraíble. No equivale a 404. |
| Ficha | `GET https://www4.animeflv.net/anime/{slug}` | [Dandelion](https://www4.animeflv.net/anime/dandelion) | Confirmada; no se observaron filas de episodios en el texto extraído. |
| Episodio candidato | `GET https://www4.animeflv.net/ver/hokuto-no-ken-fist-of-the-north-star-14` | [Candidato probado](https://www4.animeflv.net/ver/hokuto-no-ken-fist-of-the-north-star-14) | **No confirmado**: cero contenido extraíble; no demuestra 404 ni ruta válida. |
| Servidores | Ninguna ruta establecida | [Mismo candidato de episodio](https://www4.animeflv.net/ver/hokuto-no-ken-fist-of-the-north-star-14) | **No confirmados**; ningún hoster observado. |

### 6. AnimeJara (`animejara`; `animejara.com`)

**Hechos observados.** La extracción de la portada oficial mostró enlaces a `/emision` y `/catalogo`. Pero la comprobación directa del 6 de diciembre de 2026 falló: navegador `ERR_NAME_NOT_RESOLVED`; resolución DNS `gaierror(-5, 'No address associated with hostname')`. Las solicitudes a `/`, `/catalogo`, `/emision`, búsqueda, ficha indexada, `/robots.txt` y `/sitemap.xml` fallaron antes de respuesta HTTP. La extracción de portada contradice el resultado directo y puede ser contenido cacheado; no prueba operación actual.

**Rutas no confirmadas/caídas.** No están confirmados `/catalogo?estado=Emision`, `?q=...`, `/anime/{slug}` o el fallback `/movie/{slug}`, `/episode/{slug}-1x{n}`, `?tag={género}`, ni `TEMPORADAS_DATA`, `movieLinks` o la lista de servidores asumidos por el código. Todos los datos de búsqueda, detalle, episodio, género y servidores son de baja confianza o no verificados. La única evidencia útil es el enlace de portada extraído, que no resuelve la falla DNS.

**Acciones concretas.** No cambiar rutas basándose en el adaptador heredado ni elegir otro dominio sin evidencia primaria. Mantener proveedor en estado temporal de indisponibilidad DNS. Cuando vuelva a resolver, inspeccionar el formulario y páginas públicas enlazadas, confirmar ficha y episodio antes de adaptar. Usar hrefs descubiertos, admitir `src`/`data-src`/`data-lazy-src`, parsear datos embebidos tolerando variación y deduplicar por identificador. No extraer destinos/tokens privados ni contenido restringido.

**Rutas y evidencia.**

| Uso | Ruta candidata | Evidencia | Estado/alcance |
|---|---|---|---|
| Emisión | `https://animejara.com/emision` | [Portada oficial extraída](https://animejara.com/) | Enlace reportado en portada; endpoint no respondió a comprobación actual por DNS. |
| Catálogo | `https://animejara.com/catalogo` | [Portada oficial extraída](https://animejara.com/) | Enlace reportado; parámetro local `estado=Emision` no confirmado. |
| Búsqueda | `https://animejara.com/catalogo?q={consulta}` | [Prueba Naruto](https://animejara.com/catalogo?q=naruto) | **No confirmada**; fallo DNS antes de HTTP. |
| Ficha | `/anime/{slug}`; fallback local `/movie/{slug}` | [Ficha candidata](https://animejara.com/anime/shunkashuutou-daikousha-haru-no-mai) | **No confirmada**; extracción de ficha falló, no usar snippet como prueba. |
| Episodio | `/episode/{slug}-1x{n}` | [Portada](https://animejara.com/) | Inferida del adaptador, no confirmada. |
| Género | `/catalogo?tag={género}` | [Catálogo candidato](https://animejara.com/catalogo) | Inferida del código, no confirmada. |
| Servidores | Página candidata de episodio o películas | [Portada](https://animejara.com/) | **No verificados**; no se observó respuesta o nombre de servidor. |

### 7. HenaoJara (`henaojara`; `ww1.henaojara.net`)

**Hechos observados.** El host respondió a rutas públicas. La portada muestra “Nuevos Animes Agregados” y enlaces a fichas, pero un módulo de episodios nuevos presenta `Invalid argument supplied for foreach()`. `/animes` sirve catálogo, filtros y paginación; `/animes?estado=en-emision` es un filtro de emisión confirmado, pero no tiene la misma semántica que nuevos agregados. El formulario oficial busca con GET y clave `buscar`; `?buscar=amatsuki` devuelve Amatsuki. Filtro `?genero=drama` confirmado; hrefs usan slugs normalizados (p. ej. `fantasia`, `ciencia-ficcion`), no rótulos acentuados. La ficha `/anime/amatsuki` presenta `var eps` y episodios 1–13. La página de episodio de ejemplo muestra etiquetas de hosters. JavaScript público declara `$.post('./hj', o)`, que resuelve a `/hj` por base raíz, pero la llamada no fue ejecutada y no se verificó respuesta; no se decodificaron datos cifrados.

**Rupturas y acciones.** Separar en interfaz la semántica de “nuevos agregados” y “en emisión”; no presentar `/animes?estado=en-emision` como equivalencia de recientes. Tomar slug de enlaces oficiales, no de texto visible, y usar URI builder para `buscar`. Parsear HTML con selectores alternativos; imágenes `data-src`/`src`; lectura tolerante de `var eps`, orden numérico de episodios y preferencia por enlaces observados. No llamar ni depender de `/hj` ni procesar valores cifrados en este alcance; mostrar solo nombres visibles.

**Rutas y evidencia.**

| Uso | Ruta observada y método | Evidencia | Estado/alcance |
|---|---|---|---|
| Inicio/nuevos agregados | `GET https://ww1.henaojara.net/` | [Inicio](https://ww1.henaojara.net/) | Confirmada; advertencia PHP en módulo de episodios nuevos. |
| Catálogo | `GET https://ww1.henaojara.net/animes` | [Catálogo](https://ww1.henaojara.net/animes) | Confirmada. |
| Emisión | `GET https://ww1.henaojara.net/animes?estado=en-emision` | [Filtro emisión](https://ww1.henaojara.net/animes?estado=en-emision) | Confirmada como emisión, no como agregados recientes. |
| Búsqueda | `GET https://ww1.henaojara.net/animes?buscar={consulta}` | [Amatsuki](https://ww1.henaojara.net/animes?buscar=amatsuki) | Confirmada. |
| Género | `GET https://ww1.henaojara.net/animes?genero={slug}` | [Drama](https://ww1.henaojara.net/animes?genero=drama) | Confirmada para ejemplo; usar slug normalizado. |
| Ficha y lista de episodios | `GET https://ww1.henaojara.net/anime/{slug}` | [Amatsuki](https://ww1.henaojara.net/anime/amatsuki) | Ficha y `var eps` confirmadas para ejemplo. |
| Episodio y etiquetas visibles | `GET https://ww1.henaojara.net/ver/{slug}-{n}` | [Ejemplo Sword Art Online](https://ww1.henaojara.net/ver/sword-art-online-alicization-war-of-underworld-1) | Confirmada para ejemplo; plantilla generalizada desde enlaces. |
| Carga adicional de servidores | `POST https://ww1.henaojara.net/hj` | [Página de episodio con JS](https://ww1.henaojara.net/ver/sword-art-online-alicization-war-of-underworld-1) | JS público documenta método/ruta; **comportamiento no verificado**, POST no ejecutado. |

**Servidores nombrados en muestra:** filemoon, byse, lulustream, uqload, mp4upload, mixdrop. Etiquetas variables; no son contrato estable.

## Patrones compartidos y guía de robustecimiento

1. **Parsear estructura semántica y enlaces reales, no rutas fabricadas.** En TioAnime cambiaron las estructuras a `article.anime`/`article.episode`; MonosChinos devuelve HTML AJAX y sus selectores de género son `li[data-value]`; AnimeAV usa menú/casillas. En todos los casos, detectar elementos por contexto y extraer hrefs, con selectores alternativos y pruebas de regresión basadas en muestras.
2. **Separar etiqueta visible, slug y nombre del parámetro.** Géneros no son uniformes: TioAnime requiere slugs y distingue `genero[]` del enlace singular `genero=...`; AnimeAV usa `genre`, pero el formulario y los enlaces no tienen la misma representación; HenaoJara usa `genero` con slug normalizado; MonosChinos expone `data-value`. Persistir slug/href fuente y no regenerarlo del rótulo localizado.
3. **Verificar formularios y método antes de construir búsquedas.** Parámetros observados difieren (`q` en TioAnime, `search` en AnimeAV, `buscar` en MonosChinos y HenaoJara; JK2Anime usa segmento `/buscar/{consulta}/`). AnimeFLV `q` no está confirmado y AnimeJara `q` tampoco. Un parámetro no probado no debe quedar como ruta funcional.
4. **Distinguir listados de “latest”.** Puede significar episodios recientes, catálogo, agregados recientes o emisión. TioAnime portada muestra episodios; AnimeAV portada separa episodios actualizados/animes agregados; MonosChinos portada enlaza últimos capítulos, `/animes` es catálogo; HenaoJara agregados en `/` y emisión en `/animes?estado=en-emision` son conceptos distintos.
5. **Tratar endpoints auxiliares y JSON embebido como contratos locales, no APIs garantizadas.** TioAnime tiene arrays JS embebidos; MonosChinos sí tiene POST AJAX observado que retorna HTML; HenaoJara `/hj` solo aparece en JS y no fue ejecutado; AnimeAV hidratación JSON no está confirmada. Validar el tipo de cuerpo, estructura y status; activar fallback HTML cuando exista evidencia.
6. **No inferir rutas de episodio o servidores.** AnimeFLV no tiene ruta legible confirmada; AnimeJara no pudo verificarse; JK2Anime varía en lista visible; AnimeAV/MonosChinos/TioAnime/HenaoJara no ofrecen en estos resultados un endpoint independiente de servidores confirmado. Mostrar solo etiquetas vistas en la propia página y nunca registrar como funcional un endpoint especulativo.
7. **Resiliencia de red y degradación explícita.** Incorporar timeouts, reintentos acotados, distinguir DNS/403/CAPTCHA/HTML vacío/aviso de servidor de un 404, diagnóstico por proveedor y retorno vacío controlado. TioAnime y HenaoJara tuvieron avisos PHP; JK2Anime desafío/403; AnimeFLV diferencias entre navegador y extractor; AnimeJara falla DNS. No reemplazar host por homónimos.
8. **Validar recursos de imagen individualmente.** No fabricar miniaturas por convención si existe un identificador concreto; considerar `src`, `data-src` y variantes lazy-load y resolver rutas relativas. La ruta de CDN o formato observado para una muestra no prueba que todos los IDs/recuros funcionen.
9. **Pruebas de contrato por adaptador.** Mantener muestras HTML/JS de páginas públicas (sin datos de sesión), probar búsqueda, ficha, paginación y género con casos conocidos, verificar enlaces internos y distinguir `CONFIRMADA`, `INFERIDA`, `NO_CONFIRMADA` y `FALLO_DE_RED`. Los tests deben permitir cambios del DOM sin convertir una extracción vacía en éxito silencioso.

## Fallos de agentes y límites del consolidado

El conjunto estructurado informa explícitamente `failures: []`: **no se reportaron fallos de agentes**. Sí se reportaron limitaciones de acceso y pruebas negativas por proveedor: desafío Cloudflare/403 en navegación de JK2Anime; extracción vacía en búsqueda y episodio candidato de AnimeFLV; fallo DNS de AnimeJara; avisos PHP de espacio en TioAnime y error PHP en un módulo de HenaoJara. No se equiparan esas limitaciones con errores de agentes ni se infiere que una ruta sea inválida cuando la solicitud no llegó a producir una respuesta interpretable.

**Conclusión operativa:** implementar en primer lugar rutas y parsers respaldados por evidencia directa, y almacenar la fuente de cada patrón. Mantener AnimeFLV búsqueda/episodios/servidores y todas las rutas internas de AnimeJara como no confirmadas; mantener `/hj` de HenaoJara como solo documentado; y reflejar las limitaciones de Cloudflare, DNS y respuestas parciales como estados recuperables. No declarar ninguna ruta funcional por mera inferencia del código legado.
