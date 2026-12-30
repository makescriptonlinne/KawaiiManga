# Informe de auditoría de proveedores de manga

**Versión:** 1.0.2  
**Fecha de las comprobaciones reportadas:** 26 de noviembre de 2026  
**Alcance:** síntesis de los resultados estructurados suministrados para MangaDex, ManhwaWeb, MangaPill, ZonaTMO, LectorXD, Hitomi, ComicK y AniList. Este documento no añade comprobaciones externas ni supone disponibilidad, autorización o derechos de redistribución que no estén acreditados en esos resultados.

## Resumen ejecutivo

La auditoría de fuentes candidatas encontró bloqueos, rutas variables y carencia de API oficial/documentada para varias opciones; no justifica añadir automáticamente más proveedores ni evadir sus controles. Por separado, la batería funcional de KawaiiManga 1.0.2 terminó después de la auditoría de redacción: MangaDex pasó 30 fichas y portadas (21 de esos títulos ofrecían capítulos en español y sus páginas de muestra respondieron 200) y MangaPill pasó 30 fichas, capítulos, portadas y páginas de muestra. ManhwaWeb devolvió HTTP 403 antes de iniciar su lote, por lo que no se probaron 30 títulos. Estos resultados de la app son una muestra puntual de operatividad, no autorización, garantía de disponibilidad ni SLA.

AniList es la opción más clara para **metadatos**: ofrece una API GraphQL oficial y documentada, accesible durante la prueba. También pueden considerarse para metadatos, de forma condicionada a que el uso esté permitido y con gestión de errores, los catálogos/API observados de ManhwaWeb, LectorXD y ComicK. MangaPill y ZonaTMO exponen catálogos HTML utilizables en algunas rutas, pero la disponibilidad no convierte sus páginas de lectura en fuentes aptas ni acredita permiso. Hitomi se debe excluir de cualquier integración que pueda exponer contenido adulto sin control de edad auténtico; tampoco quedó validado como lector.

No se verificó una comprobación auténtica de edad en ninguno de los proveedores. Hay señales de material adulto o categorías adultas en MangaDex, ManhwaWeb, ZonaTMO, LectorXD, Hitomi, ComicK y AniList; MangaPill muestra géneros Ecchi y Doujinshi, pero esos rótulos no prueban por sí mismos contenido explícito. Los filtros por etiquetas o clasificaciones no equivalen a una barrera de edad ni garantizan que todo contenido adulto quede excluido.

## Criterios de lectura de los resultados

- **API oficial/documentada** significa que los hallazgos identifican documentación oficial del proveedor para la API o sus rutas. Una API observada sin documentación localizada se describe como no oficial/no documentada; no se presume que su uso esté autorizado.
- **HTML/scraping** describe páginas HTML y rutas públicas observadas, no una API estable. Que una página responda no prueba permiso para automatizarla.
- **CDN e imágenes** se evalúan por las respuestas realmente reportadas. Una URL listada por una API o página no se considera una imagen operativa si no se verificó una respuesta de imagen válida. No se infieren requisitos de `Referer` cuando no fueron probados exitosamente.
- **Bloqueos y disponibilidad** son observaciones puntuales de esta auditoría o antecedentes del mismo día mencionados en los datos. No son afirmaciones sobre la disponibilidad global o permanente del servicio.
- **Aptitud** se refiere a la evidencia técnica entregada, y no es dictamen legal ni autorización del proveedor.

## Conclusiones de integración

| Proveedor | Catálogo/metadatos | Lectura de capítulos y páginas | Adulto / edad | Decisión con la evidencia actual |
|---|---|---|---|---|
| **AniList** | Apto para metadatos mediante GraphQL oficial; acceso público probado. | No es lector; no se halló ruta de capítulos/páginas. | Hay clasificación adulta; `isAdult:false` filtró los resultados marcados en la muestra, pero no es verificación de edad ni garantía integral. | **Integrable para metadatos**, con límite de tasa y manejo de `Retry-After`; no usar como lector. [1–4] |
| **MangaDex** | API oficial documentada; la solicitud de auditoría externa quedó ante un desafío POW, mientras el lote de la app obtuvo 30/30 fichas y portadas 200. | Lote de la app: 21/30 títulos ofrecían capítulos en español y los 21 tuvieron página de muestra 200. | Se observaron etiquetas `Suggestive` y sinopsis de temática sexual/adulta; filtro y age gate no verificados. | **Conservar la integración existente** con reintentos prudentes y cese ante bloqueos; los desafíos en otras solicitudes muestran variabilidad. No añadir contenido adulto como «verificado» ni afirmar autorización. [5–9] |
| **ManhwaWeb** | Catálogo, búsqueda, ficha y API JSON respondieron 200; no se localizó documentación oficial de API. | La API de capítulos devolvió 56 URLs, pero no se verificó una página de imagen válida; hosts de imagen cerraron conexión o agotaron tiempo. | Hay obras +18 y registros `erotico=si`; `erotico=no` quitó registros marcados, pero no es salvaguarda integral. No se observó age gate. | **Metadatos condicionales** si se confirma que su uso está permitido y se toleran fallos; **no lector** hasta autorización/documentación apropiada y entrega de imagen validada. [10–16] |
| **MangaPill** | Búsqueda HTML, ficha y capítulo respondieron 200; no se verificó API oficial. | Una imagen de la auditoría externa devolvió 403; en el lote de la app, 30/30 portadas y páginas de muestra respondieron 200. | Ecchi y Doujinshi aparecen como géneros; no se verificó filtro seguro ni edad. | **Integración lectora existente operativa en el lote probado**, con disponibilidad de imágenes variable entre muestras; no intentar superar 403 ni afirmar estabilidad permanente. [17–23] |
| **ZonaTMO** | Biblioteca, búsqueda y ficha se pudieron extraer; no se comprobó API oficial. | Hay antecedente del mismo día de capítulo e imagen 200 (`image/webp`), pero la portada apareció bloqueada por CAPTCHA en la comprobación actual y no se repitieron pruebas. | Se observaron títulos/categorías adultos; filtros de exclusión no validados y no se documentó age gate. | **No integrar como lector ahora** ni resolver CAPTCHA. Catálogo/ficha visibles no garantizan disponibilidad ni autorización. [24–29] |
| **LectorXD** | Catálogo y API de búsqueda JSON respondieron 200, con resultados y campos adulto; no se reportó API oficial documentada. | Ficha bloqueada por 403 Cloudflare; no se comprobó lector, capítulo o página en la revisión actual. | Hay etiquetas +18/+19 y registros `adult:true`; «Solo general» no se probó como filtro efectivo y no se encontró edad verificada. | **Metadatos condicionales** si el uso está permitido; **excluir lectura** mientras persista el challenge 403, sin intentar sortearlo. [30–36] |
| **Hitomi** | Índice y carcasa de búsqueda HTML están disponibles; búsqueda no se confirmó como API REST documentada ni se verificaron resultados renderizados. | Ficha y lector HTML respondieron 200, pero la imagen calculada de muestra devolvió 404; no hay lector fiable validado. | Es una fuente explícita de hentai/doujinshi (+18); no se observó age gate ni filtro seguro eficaz. | **Excluir** de integración de lectura y de exposición a menores mientras no haya control de edad auténtico y acceso autorizado; no se validó una imagen. [37–49] |
| **ComicK** | Búsqueda y géneros accesibles en algunas rutas; la API de búsqueda devolvió JSON. El detalle tuvo respuestas variables 200 por fetch y 403 Cloudflare por solicitud directa. | Endpoint de imágenes devolvió `[]` en una lectura y luego 403; no se verificó página de lector ni imagen. | Se listan `Hentai` y `Mature`; no se probó filtro seguro ni edad real. | **Metadatos solo de forma condicional**, con autorización y manejo de variabilidad/403; **no lector** y detenerse ante challenge. [50–59] |

**Clasificación práctica:** AniList es apta para metadatos. ManhwaWeb, LectorXD y ComicK solo serían opciones condicionales de metadatos, previa confirmación de uso permitido; los catálogos HTML de MangaPill y ZonaTMO no acreditan permiso. En la prueba de KawaiiManga, MangaDex y MangaPill sí entregaron lector/páginas de muestra en 30 títulos, con fallos o disponibilidad variable descritos arriba; ManhwaWeb no superó el acceso al catálogo de ese lote. Esto no es una aprobación legal, garantía de servicio o comprobación de edad. **Excluir material adulto de la exposición a menores hasta contar con controles propios auténticos de edad y clasificación:** especialmente Hitomi por su orientación explícita; la señal de MangaPill no acredita ni seguridad ni explicitud universal.

## Hallazgos por proveedor

### 1. MangaDex

**Tipo y catálogo.** `https://mangadex.org/` es el sitio observado. La ruta oficial documentada de búsqueda es `GET https://api.mangadex.org/manga`; la documentación describe parámetros de búsqueda y paginación. Sin embargo, la búsqueda de muestra con `title=Blue Lock`, `limit=2` y ratings `safe`/`suggestive` fue redirigida a la ruta de desafío de MangaDex antes de entregar JSON. No se reportó código HTTP ni MIME. Por tanto, la existencia documentada de la API no equivale a una consulta de catálogo validada en esta ejecución. [5–7]

**Rutas de lectura e imágenes.** La documentación identifica el feed por manga en `/manga/{id}/feed` y la entrega de capítulo en `/at-home/server/{chapterId}`, que retorna `baseUrl`, hash y nombres de archivos para construir la ruta de páginas. La entrega depende de MangaDex@Home y un `baseUrl` dinámico; no se confirmó un host CDN concreto. No se verificó ficha, feed, capítulo o página tras aparecer el desafío. La documentación de limitaciones indica que imágenes hotlinkeadas desde dominios de MangaDex reciben una respuesta incorrecta y que clientes deben considerar el requisito CORS descrito por el proveedor; la documentación de recuperación de capítulo indica no enviar cabeceras de autenticación al solicitar imágenes. Estas pautas se citan como documentación, no como requisitos revalidados en vivo. [7–9]

**Protección y decisión.** La navegación de API de esta auditoría terminó en `https://mangadex.org/edge/challenge?...`, una pantalla “Browser verification” de POWBlock con progreso observado del 8%. Se cesaron las solicitudes desde ese acceso. La documentación también advierte sobre aproximadamente cinco peticiones por segundo por IP, el uso de `User-Agent` no falsificado, no enviar `Via` y el riesgo de bloqueo temporal si se insiste tras 429; no se intentó provocar ni eludir controles. Una prueba funcional separada de KawaiiManga 1.0.2 verificó 21 primeras páginas de 21 títulos con capítulos en español; conservar la integración existente con reintentos prudentes y cese ante bloqueos, sin inferir disponibilidad constante. Si el desafío persiste, solicitar orientación/autorización oficial. [6, 8]

**Adulto y edad.** La portada mostraba etiquetas `Suggestive` y sinopsis de temática sexual/adulta. No se verificó que el parámetro `contentRating[]` actuara como filtro seguro. La página de política de contenido quedó detrás de verificación en fetch, y no se documentó una verificación real de edad. No afirmar que el catálogo esté protegido por age gate. [5, 9]

### 2. ManhwaWeb

**Tipo y catálogo.** `https://manhwaweb.com/` respondió 200 HTML. La API pública observada en `api.manhwaweb.com` respondió JSON para catálogo, búsqueda y ficha, pero no se localizó documentación oficial. La búsqueda de ejemplo devolvió coincidencias con campos como `real_id`, título, portada y `erotico`; al añadir `erotico=no` se devolvieron registros marcados `no`, mientras que la búsqueda sin el parámetro incluía `si`. Esto prueba el comportamiento de esa etiqueta en las muestras, no que el etiquetado sea exhaustivo ni que el uso de la API esté autorizado. [10–13]

**Rutas de lectura e imágenes.** La ficha de `samurai-in-another-world_1760325953698` reportó el capítulo 1 y enlazó la ruta web exacta `/leer/samurai-in-another-world_1760325953698-1`. La ruta API de capítulos correspondiente respondió 200 JSON con 56 URLs. Se debe preservar exactamente el basename que entrega la ficha, sin fabricar sufijos. No obstante, la página de ejemplo `https://imagizer.imageshack.com/img924/5641/kqPNMG.jpg` mostró una página promocional de Imageshack; una petición posterior terminó en `RemoteDisconnected`, sin estado ni Content-Type. La portada de `img2mw.xyz` agotó el tiempo. En otra respuesta se anunciaron hosts `img1mw.xyz` e `img2mw.xyz`, pero no se verificó descarga binaria. No se confirmó requisito de Referer ni se probaron cookies o headers especiales; no inferir que el CDN no los exija. [13–16]

**Protección y decisión.** No apareció 403 ni challenge en las rutas API actuales; los hosts de imagen fueron inestables. Un informe anterior registraba 403 intermitentes, no reproducidos en esta comprobación. Resultado: metadatos solo de forma condicionada y con manejo de fallos; no declarar lector funcional ni reintentar defensas de imagen. [10–16]

**Adulto y edad.** La biblioteca identifica oferta +18. El filtro `erotico=no` excluyó registros etiquetados como eróticos en la muestra, pero no es una salvaguarda integral para menores. No se observó ni documentó age gate. [11–12]

### 3. MangaPill

**Tipo y catálogo.** El sitio, la búsqueda HTML y la ficha de muestra respondieron 200 `text/html; charset=utf-8`. La búsqueda usa `/search` con parámetros como `q`, `type`, `status`, `genre` y `page`; no se localizó API oficial documentada. La portada informa que ya no admite manhwa y que los retiró, mientras una muestra manga de *Out* seguía accesible. [17–20]

**Rutas de lectura e imágenes.** La ficha `/manga/5360/out` mostró capítulos, incluido *Out Chapter 276*. La ruta `/chapters/5360-10276000/out-chapter-276` respondió 200 HTML y declaraba 28 páginas. Sin embargo, una imagen de muestra del host `cdn.readdetectiveconan.com` devolvió 403 HTML; en navegador, el lector sustituyó recursos fallidos por `/static/error.jpg`. No quedó verificada ninguna página de manga como imagen. Aunque un informe anterior mencionaba dependencia de Referer, no se confirmó un Referer exitoso y no se probaron alternativas de headers. [20–22]

**Protección y decisión.** Sitio, búsqueda, ficha y capítulo respondieron 200, pero la imagen elegida para esta auditoría devolvió 403. Se detuvo la comprobación del CDN. En otra prueba separada de KawaiiManga 1.0.2, 30 primeras páginas de muestra respondieron 200; conservar la integración existente con manejo prudente de errores, sin intentar superar 403 ni afirmar disponibilidad estable. [17–22]

**Adulto y edad.** El formulario muestra Ecchi y Doujinshi; esos géneros no bastan para afirmar explícitamente el alcance del material adulto. No se observó filtro seguro eficaz ni verificación de edad. [18, 23]

### 4. ZonaTMO

**Tipo y catálogo.** Las rutas `/biblioteca` y `/biblioteca?title=solo` se pudieron extraer y presentaban catálogo, filtros, géneros y resultados coincidentes. No se comprobó endpoint/API oficial y el extractor no aportó códigos HTTP ni MIME. [24–26]

**Rutas de lectura e imágenes.** La ficha de *Solo Leveling* mostró 204 capítulos y enlaces “Leer online”. Un antecedente del mismo día reportó que `/view_uploads/976463` respondió 200 HTML con 17 páginas y que una imagen de `storage.zonatmo.org` respondió 200 `image/webp`. Esos datos son antecedentes, no una nueva medición: tras observar el CAPTCHA en la portada no se volvieron a solicitar capítulo ni imagen. [27–29]

**Protección y decisión.** En la comprobación actual, el navegador informó que `https://zonatmo.org/` estaba bloqueado por CAPTCHA. La extracción de biblioteca, búsqueda y ficha no eliminó esa señal. Se detuvieron las pruebas y no se intentó resolver CAPTCHA. No afirmar caída global, pero tampoco integrar lector con esta evidencia. [24–29]

**Adulto y edad.** Se observaron títulos y categorías con señales adultas. Los controles “Excluir Géneros” no prueban la exclusión efectiva de todo contenido adulto y no se documentó verificación real de edad. [24–27]

### 5. LectorXD

**Tipo y catálogo.** El catálogo y `/catalogo?tags=27` respondieron 200 HTML; la API `/api/search` respondió JSON con `results`, `total` y `hasMore`, y la muestra incluía `adult:false` y `adult:true`. La web ofrecía opciones “Solo general”, “Todo” y “Solo +18”, pero no se probó que “Solo general” excluyera efectivamente todo contenido adulto. No se informó documentación pública de API oficial. [30–33]

**Rutas de lectura e imágenes.** La ficha de muestra `/manhwa/grupo-de-estudio` respondió 403 HTML con página de Cloudflare “Just a moment…”. Por ello se detuvo la inspección y no se solicitaron rutas de lector, capítulo o imagen en esta revisión. Un antecedente del mismo día reportaba también 403 en una ruta de lectura, pero no se reprodujo tras el bloqueo actual. La portada observada en JSON apuntaba a `s2.cdnlxd.xyz`; la imagen no se solicitó en esta revisión por el bloqueo previo y su estado/MIME no se verificaron. No hay requisitos de Referer documentados o probados. [33–36]

**Protección y decisión.** Home, catálogo, filtro y búsqueda respondieron normalmente, pero la ficha bloqueada impide validar lectura. Metadatos podrían considerarse solo si el uso está permitido y se gestionan fallos; no intentar resolver el challenge ni continuar a rutas de lectura. [30–36]

**Adulto y edad.** El catálogo expone +18/+19, contenido sexual y resultados con `adult:true`. No hay evidencia de age gate. El filtro de interfaz no se debe tratar como salvaguarda verificada. [32–33]

### 6. Hitomi

**Tipo y catálogo.** La portada respondió 200 HTML. El índice de galerías respondió 200 HTML y el índice `.nozomi` respondió 200 `application/x-nozomi`. La búsqueda HTML cargó y `search.js` respondió 200 JavaScript; el código construye consultas de búsqueda e índices del lado cliente. No es una API REST documentada, y la carcasa estática de búsqueda no demostró una lista de resultados. [37–42]

**Rutas de lectura e imágenes.** La ficha de galería y el lector de `4353885` respondieron 200 HTML; el recurso de metadatos `galleries/4353885.js` respondió 200 y declaró 68 archivos. El JavaScript describe rutas de imagen basadas en subdominios dinámicos de `gold-usergeneratedcontent.net`. La URL de muestra calculada para `a.gold-usergeneratedcontent.net` respondió 404 HTML, incluso con Referer real del lector. Por tanto, no hay una página de imagen válida verificada; no se confirmó que Referer sea requisito. [40–49]

**Protección y decisión.** No se observaron 403 ni challenges en las rutas consultadas; la falla fue 404 de imagen. Hubo un error de navegación `ERR_QUIC_PROTOCOL_ERROR`, pero las peticiones HTTP directas posteriores respondieron sin challenge; no se intentó eludir defensa alguna. La falta de API documentada y de imagen comprobada impide aprobarlo como lector. [37–49]

**Adulto y edad.** El sitio se presenta como fuente de hentai/doujinshi y por tanto contiene material adulto. No se observó interposición de edad ni filtro seguro eficaz. Debe excluirse de cualquier exposición a menores hasta implementar controles propios auténticos y apropiados; una interfaz de búsqueda o etiquetas no bastan. [37, 40]

### 7. ComicK

**Tipo y catálogo.** El sitio y la API observados son `comick.dev` y `api.comick.dev`; `api.comick.fun` no resolvió DNS en la prueba y no debe tomarse como host vigente. La búsqueda de sitio y géneros estuvieron accesibles, y `/v1.0/search?q=Absolute` respondió 200 JSON con campos `content_rating` y `violence_rating`. No se informó documentación oficial que convierta sus endpoints en una API autorizada para esta integración. [50–53]

**Rutas de lectura e imágenes.** La ficha API identificó *Absolute* y rating `safe`; la lista de capítulos expuso IDs. El endpoint de imágenes devolvió `[]` en una lectura previa; solicitudes posteriores al detalle, capítulos y `get_images` recibieron 403 HTML de Cloudflare. El extractor pudo leer algunas de esas mismas rutas en accesos separados, por lo que la disponibilidad varía por ruta/cliente. No se verificó lector, CDN ni página de imagen, ni headers de imágenes. [54–58]

**Protección y decisión.** La portada también devolvió 403 por HTTP normal, aunque el extractor pudo leerla; `/genres` y la búsqueda API respondieron 200. Ante los 403/challenge se detuvieron las comprobaciones, sin modificar headers ni intentar resolverlos. No lector. Metadatos solo de forma condicionada, con confirmación de uso permitido y tolerancia explícita a variabilidad/403. [50–58]

**Adulto y edad.** La ruta de géneros incluye Hentai y Mature; los resultados tienen `content_rating` como `safe` y `suggestive`. No se probó que esos campos filtren con seguridad el contenido adulto y no se observó verificación de edad auténtica. [51–53]

### 8. AniList

**Tipo y catálogo.** AniList ofrece catálogo HTML y una API GraphQL oficial en `https://graphql.anilist.co`, documentada para consultas y paginación. La consulta de búsqueda de manga probada respondió 200 JSON y la búsqueda web también respondió 200. La muestra API devolvió metadatos, no contenido de lectura. [1–4]

**Rutas de lectura e imágenes.** No se encontró ruta oficial de lectura, capítulos o páginas: AniList es catálogo/seguimiento. La ficha web de *ONE PIECE* respondió 200 y el objeto de media incluía campos de conteo de capítulos/volúmenes (nulos en la muestra), pero no lista de capítulos ni páginas. La portada de muestra en `s4.anilist.co` respondió 200 `image/jpeg`; se reportó 200 tanto con como sin Referer, así que no se observó requisito de ese header para esa portada concreta. [3–4]

**Protección y decisión.** Sitio, búsqueda y ficha respondieron 200. El límite de 30 solicitudes/minuto se observó en `X-RateLimit-Limit` y la documentación/aviso reportó estado temporal degradado y recomendó atender `Retry-After`. Integrar para metadatos respetando los límites y pausas indicadas; no inferir disponibilidad ilimitada. [2–4]

**Adulto y edad.** El API expone `isAdult`; una consulta `isAdult:false` devolvió cinco resultados marcados false y una consulta `isAdult:true` devolvió registros true. Es un filtro por clasificación de AniList, no garantía universal de seguridad y no equivale a verificación de edad. No se encontró prueba de age gate. [2–4]

## Prueba funcional de KawaiiManga 1.0.2

La matriz repetible del proyecto consultó 30 identificadores distintos por proveedor lector incluido. MangaDex obtuvo 30 fichas/portadas HTTP 200; 21 títulos tenían capítulos en español y los 21 devolvieron una lista de páginas cuyo primer recurso respondió 200. Nueve títulos no presentaron capítulos en español; se registran como obras sin coincidencia de idioma, no como fallos de ficha o portada. MangaPill obtuvo 30 fichas, capítulos, portadas y primeras páginas HTTP 200. ManhwaWeb devolvió `HTTP 403 · Forbidden` al abrir el catálogo; su lote terminó con cero títulos y por ello no se presenta como una prueba de 30 obras.

La regresión de interfaz confirmó además que el selector persistente de MangaDex puede mostrar capítulos en inglés y que una página individual de MangaPill, tras fallar tres solicitudes controladas, pudo recuperarse con el botón «Reintentar página». La batería visual recorrió inicio, catálogo, paginación, filtros, detalle, lector y desplazamiento. Reportó un error de red aislado para una portada MangaDex en el proxy de pruebas; la URL respondió `200 image/jpeg` al solicitarla de forma directa y a través del proxy en una comprobación posterior. El registro completo está en `test/provider-30-runtime-results.json`, `test/reader-regression-results.json` y `test/visual-runtime-results.json`.

Los resultados del lote de la app y la auditoría independiente no son idénticos: la segunda encontró un desafío POW de MangaDex y un 403 para otra URL de imagen de MangaPill. Una prueba exitosa de algunos títulos no borra esos bloqueos en otras rutas ni demuestra disponibilidad global. Las solicitudes usaron rutas públicas y cabeceras normales; no se sortearon controles anti-bot.

## Riesgos transversales y controles recomendados

1. **No confundir endpoint disponible con permiso.** La respuesta 200 de HTML o JSON solo acredita la respuesta observada. En especial, ManhwaWeb no tenía documentación oficial de API localizada y varios proveedores no tienen una API oficial identificada para la lectura.
2. **No automatizar contra desafíos.** Si aparece CAPTCHA, POW o Cloudflare 403, detener las solicitudes a la ruta y pedir autorización o guía del proveedor. No variar Referer, cookies o headers para intentar conseguir acceso, ni reiterar tras bloqueos.
3. **Tratar CDN e imágenes como no verificadas salvo respuesta de imagen válida.** En la auditoría independiente, ManhwaWeb, Hitomi, LectorXD y ComicK no ofrecieron una página de lectura validada; su lote de la app tampoco pudo probar ManhwaWeb debido al 403 de catálogo. MangaDex y MangaPill sí tuvieron páginas de muestra 200 en la prueba independiente de la app, aunque la auditoría observó desafíos/403 en otras rutas. ZonaTMO tiene solo un antecedente previo a la detección de CAPTCHA.
4. **Separar clasificación de edad.** `contentRating`, `erotico`, `adult`, `isAdult`, etiquetas +18, géneros y opciones como “Solo general” pueden servir como metadatos, pero no demuestran que todo lo adulto esté etiquetado ni que exista una verificación real de edad. No habilitar material adulto a menores basándose solo en esos campos.
5. **Limitar el alcance de AniList.** Es la fuente con mejor respaldo para metadatos en esta auditoría; no proporciona un lector de páginas y requiere respetar el límite de tasa reportado y `Retry-After`.

## Referencias

[1]: https://anilist.co/ "AniList — portada"
[2]: https://graphql.anilist.co "AniList GraphQL API"
[3]: https://docs.anilist.co/guide/graphql/ "AniList API — guía GraphQL"
[4]: https://anilist.co/manga/30013/ "AniList — ficha de ONE PIECE"
[5]: https://mangadex.org/ "MangaDex — portada"
[6]: https://api.mangadex.org/manga?title=Blue%20Lock&limit=2&contentRating%5B%5D=safe&contentRating%5B%5D=suggestive "MangaDex API — búsqueda de muestra redirigida"
[7]: https://api.mangadex.org/docs/03-manga/search/ "MangaDex API — búsqueda de manga"
[8]: https://api.mangadex.org/docs/04-chapter/feed/ "MangaDex API — feed de capítulos"
[9]: https://api.mangadex.org/docs/04-chapter/retrieving-chapter/ "MangaDex API — recuperación de capítulo e imágenes"
[10]: https://manhwaweb.com/ "ManhwaWeb — portada"
[11]: https://api.manhwaweb.com/manhwa/library?buscar=isekai&generes=23&page=0 "ManhwaWeb API observada — búsqueda de catálogo"
[12]: https://api.manhwaweb.com/manhwa/library?buscar=isekai&generes=23&erotico=no&page=0 "ManhwaWeb API observada — filtro erotico=no"
[13]: https://api.manhwaweb.com/manhwa/see/samurai-in-another-world_1760325953698 "ManhwaWeb API observada — ficha de muestra"
[14]: https://manhwaweb.com/leer/samurai-in-another-world_1760325953698-1 "ManhwaWeb — ruta web de capítulo"
[15]: https://api.manhwaweb.com/chapters/see_new/samurai-in-another-world_1760325953698-1 "ManhwaWeb API observada — páginas del capítulo"
[16]: https://imagizer.imageshack.com/img924/5641/kqPNMG.jpg "Imageshack — URL de imagen de muestra de ManhwaWeb"
[17]: https://mangapill.com/ "MangaPill — portada"
[18]: https://mangapill.com/search?type=manga&page=2 "MangaPill — búsqueda y filtros"
[19]: https://mangapill.com/search?q=Out&type=manga "MangaPill — búsqueda de Out"
[20]: https://mangapill.com/manga/5360/out "MangaPill — ficha de Out"
[21]: https://mangapill.com/chapters/5360-10276000/out-chapter-276 "MangaPill — Out, capítulo 276"
[22]: https://cdn.readdetectiveconan.com/file/mangap/2026/48/5360/10276000/01a20fba-8694-77ff-bb0f-8e52c92defa4/1.jpeg "MangaPill CDN — imagen de muestra (403 observado)"
[23]: https://mangapill.com/privacy "MangaPill — política de privacidad"
[24]: https://zonatmo.org/ "ZonaTMO — portada (CAPTCHA observado)"
[25]: https://zonatmo.org/biblioteca "ZonaTMO — biblioteca"
[26]: https://zonatmo.org/biblioteca?title=solo "ZonaTMO — búsqueda de Solo"
[27]: https://zonatmo.org/library/manhwa/6426/solo-leveling "ZonaTMO — ficha de Solo Leveling"
[28]: https://zonatmo.org/view_uploads/976463 "ZonaTMO — ruta de capítulo de muestra"
[29]: https://storage.zonatmo.org/chapters/976463/369f536ca1a789d9136e9179a7f0d309.webp "ZonaTMO — imagen de capítulo (antecedente del mismo día)"
[30]: https://lectorxd.com/ "LectorXD — portada"
[31]: https://lectorxd.com/catalogo "LectorXD — catálogo"
[32]: https://lectorxd.com/catalogo?tags=27 "LectorXD — catálogo filtrado por etiqueta"
[33]: https://lectorxd.com/api/search?q=Grupo%20de%20Estudio "LectorXD API observada — búsqueda JSON"
[34]: https://lectorxd.com/manhwa/grupo-de-estudio "LectorXD — ficha (403 Cloudflare observado)"
[35]: https://lectorxd.com/manhwa/grupo-de-estudio/leer/347 "LectorXD — ruta de lectura (antecedente 403)"
[36]: https://s2.cdnlxd.xyz/manga/covers/grupo-de-estudio.webp "LectorXD CDN — portada anunciada por la API"
[37]: https://hitomi.la/ "Hitomi — portada"
[38]: https://hitomi.la/index-english.html?page=94 "Hitomi — índice de galerías"
[39]: https://hitomi.la/search.html?english "Hitomi — interfaz de búsqueda"
[40]: https://hitomi.la/imageset/gallery-english-4353885.html "Hitomi — ficha de galería"
[41]: https://hitomi.la/reader/4353885.html "Hitomi — lector de galería"
[42]: https://ltn.gold-usergeneratedcontent.net/index-english.nozomi "Hitomi — índice Nozomi"
[43]: https://ltn.gold-usergeneratedcontent.net/galleries/4353885.js "Hitomi — metadatos JavaScript de galería"
[44]: https://ltn.gold-usergeneratedcontent.net/common.js "Hitomi — common.js"
[45]: https://ltn.gold-usergeneratedcontent.net/gg.js "Hitomi — gg.js"
[46]: https://ltn.gold-usergeneratedcontent.net/reader.js "Hitomi — reader.js"
[47]: https://ltn.gold-usergeneratedcontent.net/search.js "Hitomi — search.js"
[48]: https://tagindex.hitomi.la/global.json "Hitomi — índice global de etiquetas"
[49]: https://a.gold-usergeneratedcontent.net/1795680001/1398/09dcf27375885b815bd0a92571c7569919e3177c0cf9b5cd6ea749796464e765.webp "Hitomi CDN — imagen calculada (404 observado)"
[50]: https://comick.dev/ "ComicK — portada"
[51]: https://comick.dev/genres "ComicK — géneros"
[52]: https://comick.dev/search?q=Absolute "ComicK — búsqueda de Absolute"
[53]: https://api.comick.dev/v1.0/search?q=Absolute "ComicK API — búsqueda JSON"
[54]: https://api.comick.dev/comic/eXIds8Cd "ComicK API — ficha de Absolute"
[55]: https://api.comick.dev/comic/eXIds8Cd/chapters "ComicK API — capítulos"
[56]: https://api.comick.dev/chapter/0rRYtJg6 "ComicK API — capítulo de muestra"
[57]: https://api.comick.dev/chapter/0rRYtJg6/get_images "ComicK API — imágenes de capítulo"
[58]: https://comick.dev/comic/absolute-eXIds8Cd "ComicK — ficha web de Absolute"
[59]: https://api.comick.fun/v1.0/search?q=Absolute "ComicK — host antiguo/no resuelto en la prueba"
