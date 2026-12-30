# AnimeAV (`animeav`, `animeav1.com`): rutas públicas verificadas

**Verificación:** 6 de diciembre de 2026. **Estado del dominio:** activo durante la comprobación. `https://animeav1.com/`, el catálogo y páginas representativas de ficha, episodio, búsqueda y género devolvieron contenido público del propio AnimeAV1. No se sustituyó el dominio por un homónimo.[1]–[6]

## Rutas observadas

Los métodos son solicitudes HTTP **GET**. Para las rutas con parámetros, la evidencia enlazada es una instancia real y la plantilla expresa solo el patrón que se vio en enlaces o formulario del propio sitio.

- **Catálogo — confirmada, confianza alta.** `https://animeav1.com/catalogo?page=1`. La respuesta pública presenta un listado de animes, el total de resultados y enlaces de fichas `/media/{slug}`. La página sin `page` también responde.[2]
- **Búsqueda — confirmada, confianza alta.** `https://animeav1.com/catalogo?search={texto}`. El formulario del DOM tiene `method="get"`, `action="/catalogo"` y un campo `name="search"`; `?search=naruto` muestra a Naruto y resultados relacionados. La variante `?q=naruto` devolvió el catálogo predeterminado, no los resultados de Naruto: no usar `q` como parámetro de búsqueda.[3] [7]
- **Ficha — confirmada, confianza alta.** `https://animeav1.com/media/{slug}`. La ficha pública de One Piece muestra título, título alternativo, metadatos, sinopsis, géneros enlazados, imágenes CDN y enlaces de episodios.[4]
- **Episodios — confirmada, confianza alta.** Se listan como enlaces `/media/{slug}/{n}` dentro de la ficha. La ficha consultada de One Piece enlaza episodios numerados y la página de episodio se abre bajo ese mismo patrón.[4] [5]
- **Servidores — página de episodio confirmada; endpoint separado no observado. Confianza alta para el patrón de página y media para que el listado sea exhaustivo.** En `https://animeav1.com/media/kikansha-no-mahou-wa-tokubetsu-desu-2nd-season/9` la respuesta pública expone `SUB` y los nombres `HLS`, `Voe`, `Byse` y `MP4Upload`. No se verificó una API separada ni se siguieron enlaces externos de servidor.[5]
- **Géneros — filtrado confirmado, confianza alta.** `https://animeav1.com/catalogo?genre={slug}&page={n}`; el sitio enlaza `genre=accion`, `genre=aventura` y otros slugs desde fichas, y la instancia `genre=historico&page=3` devuelve resultados y paginación de ese filtro.[4] [6] El selector visual del catálogo es un menú de casillas, no un `<select>` nativo; sus casillas actuales usan `name="genre[]"` y valores numéricos. El envío del formulario desde la interfaz no se ejecutó, así que no afirmo que ese formulario produzca exactamente la misma serialización que los enlaces con slug.
- **Portada y actualizaciones — confirmada, confianza alta.** `https://animeav1.com/` contiene una sección “Recientemente Actualizado” con enlaces a episodios y una sección de animes recientemente agregados. No se observó una ruta pública separada para una API de “últimos episodios”.[1]

## Servidores y dominios

Nombres visibles en el documento público de episodio: `HLS`, `Voe`, `Byse`, `MP4Upload`. No expongo enlaces de reproducción. La extracción consultada no permitió confirmar dominios de esos hosters, así que no asigno dominios por asociación o conjetura.[5]

Las imágenes sí muestran `cdn.animeav1.com`: se observaron rutas de portada del patrón `/covers/{id}.jpg` y de fondo `/backdrops/{id}.jpg` en la ficha pública de One Piece. Esto respalda los patrones de CDN que ya figuran en el servicio, aunque no comprueba que cada ID o recurso futuro exista.[4]

## Corrección concreta sugerida a partir de los archivos locales

- `AnimeAVService.latestEpisodesAdded()` (`AnimeAVService.java`, líneas 181–199) solicita `/catalogo?page=1` y transforma los resultados del catálogo en una lista que representa como episodios recientes. La portada es la fuente pública observada que realmente presenta episodios actualizados; adaptar la extracción a los enlaces de esa sección si esa función debe significar “últimos episodios”. No inferir una API JSON aparte.[1]
- `getAllGenres()` (líneas 622–661) busca `select option, option`. En el catálogo actual no hay elementos `<select>`; el menú de géneros se renderiza como casillas bajo un menú desplegable. Ese extractor puede devolver vacío. Como fuente para nombres y slugs, se observaron nombres visibles y enlaces `?genre=...` en las fichas; si se decide leer el menú, tolerar controles personalizados y no asumir una lista estática.[4] [6]
- `search()` (líneas 202–224) construye `?search=` y coincide con el formulario GET vigente. Mantener ese nombre de campo; no cambiarlo a `q`.[3] [7]
- `getAnimeInfo()` (líneas 226–279), `getAnimeEpisodeServers()` (408–481) y la extracción de episodios basadas en `/media/{slug}` y `/media/{slug}/{n}` usan patrones que coinciden con las rutas públicas observadas. Sin embargo, las estructuras privadas `kit.start`/`data.media` y `data.embeds.SUB/DUB` que intenta parsear el código no quedan demostradas solo por el texto visible de la página. El marcador SvelteKit sí está presente, pero no se verificó el esquema de hidratación como contrato API.[4] [5]

## Parser recomendado y límites

Priorizar HTML renderizado del mismo sitio y selectores semánticos tolerantes: formulario GET con `input[name=search]`; enlaces cuyo `href` empiece en `/media/`; títulos, textos alternativos de imágenes y enlaces de género `?genre=...`. Para episodios, extraer únicamente enlaces internos de ficha con segmento numérico final y deduplicar. Para servidores, limitar la lectura a nombres expuestos en el documento de episodio y mantener separada la resolución de cualquier reproductor; este informe no valida medios ni enlaces externos.

Evitar depender de un índice fijo de tarjetas, de `<select>`/`<option>`, de una estructura específica de hidratación o de una lista cerrada de hosters. No se comprobó reproducción, descarga, acceso con cuenta, medios, DRM, tokens ni endpoints internos. Tampoco se inspeccionaron enlaces de reproducción. La evidencia demuestra rutas HTML públicas y su contenido visible, no estabilidad futura ni una API documentada.

## Referencias

[1]: https://animeav1.com/ "Portada pública AnimeAV1"
[2]: https://animeav1.com/catalogo?page=1 "Catálogo público de anime"
[3]: https://animeav1.com/catalogo?search=naruto "Resultados públicos de búsqueda para Naruto"
[4]: https://animeav1.com/media/one-piece "Ficha pública de One Piece"
[5]: https://animeav1.com/media/kikansha-no-mahou-wa-tokubetsu-desu-2nd-season/9 "Página pública del episodio 9"
[6]: https://animeav1.com/catalogo?genre=historico&page=3 "Catálogo filtrado por género histórico"
[7]: https://animeav1.com/catalogo?q=naruto "Prueba negativa del parámetro q"
