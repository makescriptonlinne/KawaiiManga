# Auditoría de proveedores de KawaiiAnime

**Origen:** [KawaiiAnime-v25-owner-suite-smart-player-2.zip en MediaFire](https://www.mediafire.com/file/8q432mzjde06ix6/KawaiiAnime-v25-owner-suite-smart-player-2.zip/file). Descargado a partir del enlace facilitado por el usuario el 6 de diciembre de 2026; el ZIP mide aproximadamente 85 KB. Se validaron integridad ZIP y rutas internas. El proyecto se inspeccionó estáticamente en `/home/ubuntu/work/KawaiiAnime-inspected`; no se ejecutaron sus scripts ni se descargaron episodios.

El README enumera TioAnime, AnimeAV, JKanime/MonosChinos, JK2Anime, AnimeFLV, AnimeJara y HenaoJara. Sus adaptadores delegan a servicios Java con Jsoup/Gson y un contrato `AnimeProvider`; KawaiiManga, en cambio, registra fuentes en JavaScript. Por tanto, la integración requiere un puente dedicado y una interfaz Anime separada, no sustituir la UI del ZIP ni cambiar las fuentes actuales de manga/HitomiLA.

La revisión de páginas públicas se realizó el 6 de diciembre de 2026. Se comprobó navegación, catálogo/búsqueda y ficha cuando fue posible; **no** se abrieron rutas de reproducción ni se intentaron descargas. Que una página responda no demuestra que el parser, el reproductor o sus selectores sigan funcionando. La titularidad oficial de los dominios no se verificó independientemente.

## Hallazgos por fuente

### TioAnime

El dominio `tioanime.com` respondió con portada, directorio, búsqueda y ficha. Las rutas `/directorio?q=one%20piece` y `/anime/one-piece-tv` muestran contenido; la estructura de rutas del ZIP coincide con lo observado. Sin embargo, la portada y la búsqueda mostraron advertencias del servidor PHP de falta de espacio en disco. No se verificaron los selectores exactos ni las variables JavaScript de episodios/servidores; tampoco se abrió `/ver/…`. La fuente puede incluirse, pero su estabilidad queda condicionada por el error visible y el flujo de reproducción permanece sin confirmar. [1] [2] [3] [4]

### AnimeAV

`animeav1.com` respondió con portada, `/catalogo`, búsqueda mediante `/catalogo?search=naruto` y una ficha `/media/to-be-hero-x`. El host y esas familias de rutas coinciden con el ZIP. El método llamado `latestEpisodesAdded()` realmente consulta la página 1 del catálogo, no una ruta dedicada a episodios recientes. La lectura de episodios y la extracción de embeds SUB/DUB no se verificaron en vivo; compatibilidad parcial, no confirmación de reproducción. [5] [6] [7] [8]

### MonosChinos (id del ZIP: `jkanime`)

`vww.monoschinos2.net` respondió con portada, catálogo y ficha. La ruta `/buscar?q=ranma` usada por el ZIP devuelve 404; el formulario actual usa `/animes?buscar=ranma` y muestra resultados. Esa es una corrección concreta necesaria para la búsqueda. La extracción de episodios depende de CSRF, cookies y una petición AJAX; no se verificó ese flujo ni servidores. [9] [10] [11] [12] [13]

### JK2Anime (id del ZIP: `jk2anime`, servicio del sitio JKAnime.net)

Este adaptador no es el de MonosChinos: usa `jkanime.net`. La búsqueda `/buscar/one-piece` y la ficha `/one-piece/` respondieron; se observaron tarjetas `div.anime__item` y metadatos que coinciden con varios selectores del ZIP. La ruta de catálogo `/directorio?estado=emision` mostró filtros y paginación, pero no se confirmaron tarjetas extraíbles. El POST de episodios `/ajax/episodes/{id}/1` y la extracción de servidores no se probaron. [14] [15] [16] [17]

### AnimeFLV

La observación de `www4.animeflv.net` es inconclusa: páginas de catálogo/búsqueda/ficha devolvieron contenido en algunas lecturas, pero el navegador mostró explícitamente que el origen estaba offline y que Cloudflare Always Online servía una captura de Internet Archive. El dominio del ZIP puede ser una captura o un espejo antiguo; no se puede afirmar que el origen esté vivo ni confirmar episodios/servidores. Se recomienda integrarlo como fuente degradada o no verificada, con aviso visible y sin prometer disponibilidad. [18] [19] [20] [21] [22]

### AnimeJara

`animejara.com` respondió con portada, catálogo y ficha `/anime/ousama-ranking`, identificándose como directorio y mostrando datos de anime. No se confirmó el parser CSS exacto ni el funcionamiento de parámetros `q=` y `tag=`: el extractor no pudo obtener texto de esas consultas. El código aplana temporadas a números de episodio y fuerza la ruta de servidor a `1x{episodio}`, lo cual puede colapsar episodios repetidos en temporadas distintas. Servidores y enlaces externos no se comprobaron. [23] [24] [25] [26] [27]

### HenaoJara

`ww1.henaojara.net` respondió con portada, `/animes`, búsqueda `?buscar=…`, género `?genero=…` y ficha. La compatibilidad de navegación y parámetros queda razonablemente respaldada, pero no se validaron los selectores HTML exactos, el arreglo `var eps` ni la extracción de servidores por `data-dwn` y POST a `/hj`. No se accedió a páginas de reproducción. [28] [29] [30] [31] [32] [33]

## Decisiones técnicas derivadas

- Mantener cada anime separado del registro, navegación, lector y ajustes de manga/HitomiLA; cualquier cambio nativo debe limitarse al puente de red/servicios de Anime.
- Adaptar el parámetro de búsqueda de MonosChinos a `/animes?buscar=`.
- Mostrar AnimeFLV como fuente de disponibilidad incierta, sin presentarla como comprobada.
- Mantener los resultados de portada/catálogo/ficha separados de la prueba de reproducción: esta auditoría no confirmó URLs de stream, DRM ni descarga para ningún proveedor.
- Al reportar compatibilidad, distinguir errores de selector, cambios de sitio y fallos de disponibilidad del servidor; no garantizar funcionamiento permanente de páginas de terceros.

## Referencias

[1]: https://tioanime.com/ "Portada de TioAnime"
[2]: https://tioanime.com/directorio "Directorio de TioAnime"
[3]: https://tioanime.com/directorio?q=one%20piece "Búsqueda pública de TioAnime"
[4]: https://tioanime.com/anime/one-piece-tv "Ficha de One Piece TV en TioAnime"
[5]: https://animeav1.com/ "Portada de AnimeAV"
[6]: https://animeav1.com/catalogo "Catálogo de AnimeAV"
[7]: https://animeav1.com/catalogo?search=naruto "Búsqueda de Naruto en AnimeAV"
[8]: https://animeav1.com/media/to-be-hero-x "Ficha de To Be Hero X en AnimeAV"
[9]: https://vww.monoschinos2.net/ "Portada de MonosChinos"
[10]: https://vww.monoschinos2.net/animes "Catálogo de MonosChinos"
[11]: https://vww.monoschinos2.net/animes?buscar=ranma "Búsqueda actual de MonosChinos"
[12]: https://vww.monoschinos2.net/buscar?q=ranma "Ruta antigua de búsqueda de MonosChinos probada"
[13]: https://vww.monoschinos2.net/anime/kyoufu-collector "Ficha de anime en MonosChinos"
[14]: https://jkanime.net/ "Portada de JKAnime.net"
[15]: https://jkanime.net/directorio?estado=emision "Directorio de JKAnime.net"
[16]: https://jkanime.net/buscar/one-piece "Búsqueda de One Piece en JKAnime.net"
[17]: https://jkanime.net/one-piece/ "Ficha de One Piece en JKAnime.net"
[18]: https://www4.animeflv.net/ "Portada del dominio AnimeFLV del ZIP"
[19]: https://www4.animeflv.net/browse "Directorio del dominio AnimeFLV del ZIP"
[20]: https://www4.animeflv.net/browse?q=Naruto "Búsqueda de Naruto en AnimeFLV"
[21]: https://www4.animeflv.net/anime/dandelion "Ficha de anime en AnimeFLV"
[22]: https://animeflv.net/ "Dominio AnimeFLV alternativo consultado"
[23]: https://animejara.com/ "Portada de AnimeJara"
[24]: https://animejara.com/catalogo "Catálogo de AnimeJara"
[25]: https://animejara.com/catalogo?q=Ousama "Búsqueda de AnimeJara consultada"
[26]: https://animejara.com/catalogo/?tag=Accion "Catálogo por género en AnimeJara"
[27]: https://animejara.com/anime/ousama-ranking "Ficha de Ousama Ranking en AnimeJara"
[28]: https://ww1.henaojara.net/ "Portada de HenaoJara"
[29]: https://ww1.henaojara.net/animes "Catálogo de HenaoJara"
[30]: https://ww1.henaojara.net/animes?estado=en-emision "Catálogo de emisión de HenaoJara"
[31]: https://ww1.henaojara.net/animes?buscar=Enen%20no%20Shouboutai "Búsqueda de HenaoJara"
[32]: https://ww1.henaojara.net/animes?genero=accion "Catálogo por género de HenaoJara"
[33]: https://ww1.henaojara.net/anime/enen-no-shouboutai "Ficha de anime en HenaoJara"


### Nota adicional sobre AnimeFLV

La evidencia publicada es contradictoria: una revisión fechada el 1 de diciembre de 2026 informa que `animeflv.net` y sus subdominios `www3`/`www4` no responden y que las webs con el mismo nombre que sí abren pertenecen a operadores distintos; un artículo de julio de 2026 afirma que hubo cambio de dominio, pero no identifica el destino ni aporta un enlace que permita autenticarlo. Por eso no migraré automáticamente el adaptador a un dominio homónimo. La app conservará el host original del ZIP y mostrará que esta fuente no está verificada/puede estar archivada, en vez de presentar un clon como oficial. [34] [35]

[34]: https://natchecker.com/es/blog/animeflv "Prueba de dominios de AnimeFLV del 1 de diciembre de 2026"
[35]: https://www.tanukimedia.net/noticias/animeflv-no-cerro-que-paso-realmente-con-el-popular-sitio-de-anime-en-espanol/ "Artículo sobre AnimeFLV y un cambio de dominio"
