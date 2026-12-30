# TioAnime — rutas públicas verificadas

**Comprobación:** 6 de diciembre de 2026. **Proveedor:** `tioanime` — `https://tioanime.com`. El dominio configurado responde y sirve páginas oficiales; no se sustituyó por ningún dominio homónimo. Se verificaron páginas públicas y JavaScript del propio sitio. No se reprodujeron medios ni se abrieron URL de servidores.

## Rutas

- **[catalog] `GET https://tioanime.com/` — confirmada; confianza alta.** La portada muestra «Últimos Episodios» y enlaza episodios con rutas `/ver/{slug}-{número}`. Es la fuente actual para la sección de episodios recientes que consume `latest`. [1]
- **[catalog] `GET https://tioanime.com/directorio` — confirmada; confianza alta.** Devuelve el catálogo paginado. En el HTML la lista usa `ul.animes` y tarjetas `article.anime`; no coincide con el selector largo `#tioanime > div > div.row.justify-content-between.filters-cont > main > ul > li` del servicio local. [2]
- **[search] `POST https://tioanime.com/api/search` con cuerpo de formulario `value=<texto>` — confirmada; confianza alta.** El JavaScript público actual (`tio.js`) invoca esta ruta cuando hay al menos dos caracteres. Una petición pública con `value=number 6` respondió HTTP 200 y JSON de resultados (`id`, `title`, `type`, `slug`). La ruta devuelve sugerencias; no la confundo con los resultados completos del directorio. [4] [9]
- **[search] `GET https://tioanime.com/directorio?q={texto}` — confirmada; confianza alta.** La página recibe `q`, presenta «Resultados de: …» y lista fichas `/anime/{slug}`. Se verificó con `q=number 6`. [3]
- **[detail] `GET https://tioanime.com/anime/{slug}` — confirmada; confianza alta.** El directorio enlaza esas fichas. La ficha observada de `number-6` contiene título, sinopsis, afiches, etiquetas de género y el listado de episodios. `h1.title`, `p.sinopsis` y `div.thumb img` sí aparecen en el HTML examinado; los géneros están enlazados como `a[href^="/directorio?genero="]`, no como `p.genres span.badge`. [5]
- **[episode] Listado de episodios embebido en `GET https://tioanime.com/anime/{slug}` — confirmado; confianza alta.** En la ficha `number-6`, el JavaScript público contiene `anime_info` con el slug y arreglos globales `episodes` y `episodes_details`; los números de episodio alimentan los enlaces. No observé una ruta independiente de API para listar episodios. [5] [4]
- **[episode] `GET https://tioanime.com/ver/{slug}-{número}` — confirmada; confianza alta.** Se verificó `/ver/number-6-1`; muestra título y enlaces de navegación entre episodios. El JavaScript del sitio construye enlaces con `/ver/` + slug + `-` + número de episodio. [6] [4]
- **[servers] El mismo `GET https://tioanime.com/ver/{slug}-{número}` — confirmado; confianza alta para la lista embebida.** La respuesta pública de `/ver/number-6-1` define `var videos` como una lista con nombre y campos adicionales por opción. No encontré una ruta separada de servidores: el listado reside en el HTML/JavaScript del episodio. No se siguieron ni se muestran URL de reproducción. [6] [4]
- **[genres] `GET https://tioanime.com/directorio?genero%5B%5D={slug}` — confirmada; confianza alta.** El formulario vigente usa `name="genero[]"` y valores slug como `accion`; la página consultada conserva “Acción” seleccionada y muestra resultados. Además, la ficha crea enlaces canónicos `GET /directorio?genero={slug}` — también confirmado al abrir `?genero=accion`. [2] [5] [7] [8]

Las rutas con `{slug}`, `{número}` y `{texto}` representan patrones observados en HTML/JS, no un endpoint API adicional. El método de la búsqueda rápida sí es POST; las páginas de catálogo, ficha, episodios y género observadas son GET.

## Servidores visibles

La variable pública `videos` del episodio comprobado muestra estos nombres: **Mega, StreamSB, Amus, Okru, Mepu, YourUpload y Netu**. En los campos públicos se distinguen los dominios `embedsb.com`, `v.tioanime.com`, `ok.ru`, `yourupload.com` y `hqq.tv`. Se anotan solo como nombres/dominios para identificar opciones; no son enlaces ni se comprobó disponibilidad de reproducción. [6]

## Correcciones concretas que requieren los adjuntos

`TioAnimeProvider.java` solo delega llamadas a `TioAnimeService`; no añade rutas. El cambio debe hacerse en el servicio y mantenerse coherente con las acciones que ya expone `anime-api.js`.

1. **Catálogo y búsqueda:** conservar `/` para episodios recientes y `/directorio?q=...` para resultados completos. El sitio también ofrece sugerencias JSON por `POST /api/search` con el campo `value`. Reemplazar el selector antiguo de resultados por anclas/tarjetas actuales (`ul.episodes > li article.episode a` para portada; `ul.animes > li article.anime a[href^="/anime/"]` para directorio). `article.episode` enlaza `/ver/…`; la tarjeta de directorio enlaza `/anime/…`. El archivo JS oficial documenta el mínimo de dos caracteres para sugerencias. [1] [2] [3] [4] [9]
2. **Ficha y géneros:** `h1.title`, `p.sinopsis` e imagen dentro de `div.thumb` son selectores que aún aparecen en la ficha. Cambiar la extracción de géneros a los enlaces visibles `a[href^="/directorio?genero="]`; el selector `p.genres span.badge` no devuelve géneros en la ficha comprobada. [5]
3. **Episodios y miniaturas:** leer `anime_info`, `episodes` y `episodes_details` desde el HTML actual y construir episodios con el slug y los números, validando que las variables existan antes de parsear. Los arreglos actuales contienen números simples. La portada visible en ficha usa `/uploads/portadas/{id}.jpg` y la imagen de episodio observada usa `/uploads/thumbs/{id}.jpg`; no fabricar `/uploads/thumbs/{slug}-{episodio}.jpg` como hace el servicio local. [5] [4]
4. **Filtro por género:** no enviar el nombre localizado «Acción» como valor. Leer el `value` slug del `<option>` (`accion`, etc.) y respetar el parámetro plural del formulario `genero[]`; los enlaces de género de ficha usan además la variante singular `genero=slug`, ambas observadas actualmente. Sustituir la lista fija de respaldo por opciones leídas de la página para no presentar géneros inventados u obsoletos. [2] [5] [7] [8]
5. **Servidores:** extraer los nombres de la variable `videos` en el HTML del episodio; no inventar un endpoint `/servers`. La respuesta contiene más campos que el nombre, pero no son parte de una URL estable de servidor. Tratar la estructura como frágil, validar JSON/variables y fallar de forma explícita cuando cambie. Este informe no copia ni resuelve esos enlaces. [6] [4]

## Estado y límites

El dominio oficial respondió durante la comprobación. Sin embargo, el directorio, las consultas de búsqueda/género y la página de episodio mostraron repetidamente avisos PHP `session_start()` / `No space left on device`; varias respuestas aún contenían HTML y datos, pero ese fallo del servidor puede hacer que el catálogo sea inestable. La portada y la ficha revisadas cargaron. Esta es una observación temporal del 6 de diciembre de 2026, no garantía de disponibilidad continua. [2] [3] [6] [7] [8]

La investigación confirma rutas públicas y formatos observados; no valida la permanencia de selectores, IDs, embeds o servidores. No se intentó iniciar sesión, descargar, abrir reproductores ni acceder a contenido con autenticación o pago. No se prueba ni recomienda ninguna vía para eludir DRM o controles de acceso.

## Referencias

[1]: https://tioanime.com/ "TioAnime, portada y últimos episodios"
[2]: https://tioanime.com/directorio "TioAnime, directorio y formulario de filtros"
[3]: https://tioanime.com/directorio?q=number%206 "TioAnime, resultados de búsqueda en el directorio"
[4]: https://tioanime.com/assets/js/tio.js?v=1.2.3 "TioAnime, JavaScript público de búsqueda y episodios"
[5]: https://tioanime.com/anime/number-6 "TioAnime, ficha pública de No. 6"
[6]: https://tioanime.com/ver/number-6-1 "TioAnime, página pública del episodio No. 6 1"
[7]: https://tioanime.com/directorio?genero%5B%5D=accion "TioAnime, filtro de género desde el formulario público"
[8]: https://tioanime.com/directorio?genero=accion "TioAnime, enlace canónico de género desde una ficha"
[9]: https://tioanime.com/api/search "TioAnime, endpoint público JSON verificado por POST"
