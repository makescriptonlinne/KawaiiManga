# Investigación de proveedores de contenido +18 para KawaiiManga

**Fecha de evaluación:** 6 de diciembre de 2026  
**Alcance:** cinco candidatos, comparados para una posible fuente de búsqueda, metadatos y lectura/imágenes. Este informe sintetiza la investigación facilitada; no constituye una opinión legal ni una prueba independiente adicional.

## Síntesis ejecutiva

**No hay un candidato que, con la evidencia disponible, demuestre simultáneamente búsqueda pública, metadatos, acceso público comprobado a los bytes de las páginas/imágenes y condiciones aptas para integrar una fuente de lector sin eludir controles.** La disponibilidad de una página HTML o una ruta de imagen no prueba que el archivo se entregue sin autenticación, que la integración esté autorizada o que las obras puedan redistribuirse.

Por tanto, **no se recomienda activar de inmediato ningún proveedor como fuente integrada de lectura/imágenes**. nHentai es el candidato técnicamente mejor documentado para una posible integración **condicionada y limitada a metadatos**: búsqueda y detalle anónimos se observaron en su API oficial, pero las imágenes no se descargaron y el servicio rechaza el scraping sistemático. Hentai2Read solo merece una evaluación **condicionada como navegación web ordinaria**, no como API/lector integrado: se observaron búsqueda, fichas y una ruta de lector, pero no se verificó la entrega pública de imágenes, y sus términos no pudieron revisarse por CAPTCHA. E-Hentai, FAKKU y MangaDex se **descartan** para esta integración bajo la evidencia/condiciones actuales, por razones distintas que se detallan abajo.

La existencia de HitomiLA con aceptación +18 opt-in no cambia estas conclusiones. Toda fuente nueva debe permanecer **oculta, desactivada y sin realizar solicitudes** hasta que el usuario acepte +18 en Ajustes; el consentimiento es una barrera de producto necesaria, pero no concede derechos ni elimina condiciones del proveedor, membresías, CAPTCHA u otras restricciones.

## Criterios y lectura de la evidencia

- **Acceso observado** significa que la búsqueda, ficha o endpoint respondió durante la revisión descrita. No significa disponibilidad continua, acceso garantizado desde todas las redes ni derecho a consumir o redistribuir el contenido.
- **Imágenes/páginas comprobadas** requiere evidencia de que los bytes del contenido visual se obtienen públicamente. Ver enlaces, paths, contador de páginas, HTML del lector o documentación CDN no basta si la descarga no se probó.
- **Sin sortear bloqueos** excluye extraer cookies para superar barreras, automatizar login, evadir CAPTCHA/POWBlock, paywall o Cloudflare, y consumir endpoints privados/no documentados. Si un bloqueo impide completar una verificación, el resultado es incierto o descartado, no una invitación a evadirlo.
- **Autorización y distribución** se evalúan por separado de la factibilidad técnica. Una API pública no equivale a una licencia para almacenar, reproducir o volver a servir obras de terceros.

## Decisiones por proveedor

### 1. nHentai — **Condicionada: candidato prioritario solo para metadatos; no aprobar lector/imágenes aún**

**Resumen.** Es el resultado técnico más sólido: la búsqueda y el detalle de galería en la API oficial respondieron sin credenciales en la prueba, y la documentación OpenAPI especifica búsqueda, detalle, paginación y paths/dimensiones de páginas.[1–4] El sitio presenta confirmación de mayoría de edad. Sin embargo, no se descargaron bytes de imágenes; la API entrega paths y remite al CDN, por lo que el acceso anónimo real a cada página no quedó demostrado.[1,4]

**Recomendación.** Mantenerlo como opción condicionada para una prueba de integración **de búsqueda/metadatos solamente**, sujeta a revisar condiciones/permiso y políticas de distribución. No aprobar un lector, caché de imágenes ni retransmisión hasta comprobar acceso permitido y obtener claridad suficiente sobre derechos y condiciones. La documentación advierte que no admite scraping sistemático ni espejo completo y contempla límites/backoff; cualquier cliente debería respetar literalmente la API/CDN y las cuotas publicadas, sin inferir permisos más amplios.[1,5] El `robots.txt` excluye `/search` para rastreadores, lo que refuerza que no se debe sustituir la API por crawling de esas rutas.[6]

**Resumen de decisión:** búsqueda y metadata anónimas verificadas; imágenes públicas no verificadas; autorización de reutilización no acreditada. **No es integración inmediata.** Para Google Play hay además un riesgo material: la política limita apps con pornografía/contenido sexual y contempla solo una excepción estrecha para cierto contenido de catálogo menor y restringido a menores, que no parece ajustarse a una fuente centrada en material adulto.[7]

### 2. E-Hentai Galleries — **Descartada**

**Resumen.** La portada, búsqueda y una ficha pública mostraron catálogo y metadatos sin login en las páginas examinadas. También se observó HTML de una página de lector y la interfaz Lo-Fi. No se descargaron bytes de las páginas; el host API respondió a GET con “Empty JSON Request”, y la descripción de la API procede de una wiki comunitaria, no de documentación oficial de integración.[8–11]

**Recomendación.** No integrar como fuente de catálogo/lector. El `robots.txt` oficial prohíbe rastrear `/s/`, y no se verificó una API oficial estable ni acceso fiable a imágenes.[12] Los términos describen una licencia de uso del servicio, no un permiso general para republicar obras; además, no se encontró autorización de integración de terceros.[8] No usar crawling de páginas excluidas, ni convertir la existencia de enlaces públicos en permiso de consumo automatizado.

**Resumen de decisión:** catálogo y metadata HTML visibles; lectura/imágenes anónimas no verificadas, API no confirmada oficialmente y ruta de lectura excluida a crawlers. **Descartada para integración de lector.** Abrir enlaces en un navegador externo no equivale a integrar la fuente.

### 3. Hentai2Read — **Condicionada: solo navegación web ordinaria tras aclaraciones; no integrar como fuente nativa**

**Resumen.** La FAQ declara que buscar y leer normalmente es gratis sin cuenta, con excepciones de obras/capítulos solo para miembros, y explica la confirmación de edad y el flujo de lectura.[13] Se observaron búsqueda, ficha y una ruta pública de lector con navegación/contador de páginas, pero no se verificó el acceso anónimo a los bytes de cada imagen ni una API pública oficial.[14,15] La política documenta controles antiabuso y servidores de imágenes; los términos presentaron CAPTCHA en la consulta y no se intentó resolverlo ni evadirlo.[16,18]

**Recomendación.** Como máximo, considerar una prueba de **WebView que navegue el sitio como lo haría un usuario**, preservando edad, cookies, anuncios y restricciones, una vez revisados los términos por una vía permitida y obtenida autorización adecuada. No extraer URLs/listas de páginas, no asumir endpoints privados, no rehostear imágenes y no automatizar registro/login. Sin aclarar términos, estabilidad y autorización, no debe priorizarse como integración.

**Resumen de decisión:** búsqueda y metadatos visibles; páginas/ruta de lector observadas, pero acceso público al contenido visual no verificado. **Condicionada a navegación web únicamente y aclaraciones; descartada como API/lector nativo por ahora.** La política DMCA no es una licencia de reutilización.[17]

### 4. FAKKU — **Descartada**

**Resumen.** Listados y fichas públicas muestran catálogo y metadatos básicos; una ruta de búsqueda existe, aunque no se confirmó una interfaz estructurada estable. El lector de la obra examinada condujo a una pantalla de suscripción de FAKKU Unlimited, y la ayuda oficial confirma que el contenido de suscripción requiere una suscripción activa.[20–23] No se verificaron imágenes de capítulos accesibles sin suscripción.

**Recomendación.** No automatizar ni integrar como catálogo/lector: los términos prohíben explícitamente spidering, crawling y scraping y restringen copia/redistribución no autorizada.[19] No intentar obtener páginas protegidas mediante credenciales, cookies o bypass del paywall. Solo reconsiderar con autorización escrita y una interfaz/API formalmente permitida, incluida la definición de qué metadatos o contenido puede mostrarse.

**Resumen de decisión:** metadatos básicos públicos; páginas de lectura premium cerradas en el caso observado; scraping prohibido. **Descartada.** Una WebView no cambia los términos ni convierte el contenido de suscripción en acceso público.

### 5. MangaDex — **Descartada hasta permiso escrito y acceso ordinario comprobable**

**Resumen.** MangaDex publica documentación oficial de API para búsqueda y catálogo, con filtros `contentRating`; los títulos `pornographic` se ocultan por defecto. La documentación describe capítulos y MangaDex@Home, pero las consultas en vivo a `/ping` y `/manga` recibieron POWBlock en la verificación reseñada, por lo que no se confirmó una respuesta anónima efectiva. El bloqueo no fue eludido.[24,25,28]

**Recomendación.** No integrar bajo la interpretación de que documentación pública basta como autorización. La documentación requiere proxy para solicitudes/imágenes en ciertos contextos, especifica límites y otras obligaciones, mientras los términos citados restringen automatización, scraping/offline readers y uso de interfaces/IP en apps; la interacción entre términos y AUP/API requiere aclaración expresa del proveedor.[26,27] No sortear POWBlock. Solo reconsiderar tras obtener permiso escrito que cubra explícitamente app de terceros, metadata, capítulos/imágenes, proxy, atribución y modelo de monetización.

**Resumen de decisión:** API documentada, pero consulta actual bloqueada por verificación; permisos/condiciones incompatibles o ambiguos para una app sin consentimiento escrito. **Descartada por ahora.**

## Conclusión y orientación de producto

1. **Integraciones inmediatas:** ninguna. Ningún candidato reúne evidencia suficiente de búsqueda, metadata y entrega pública comprobada de páginas/imágenes junto con condiciones claras para integrar el lector.
2. **Condicionadas:** nHentai, solo para evaluar búsqueda/metadatos oficiales de baja frecuencia y después de aclarar condiciones; Hentai2Read, solo para valorar navegación web normal, no scraping ni lector nativo, y después de revisar términos por una ruta permitida. La falta de verificación no debe resolverse evadiendo barreras.
3. **Descartadas:** E-Hentai, FAKKU y MangaDex en el estado actual de evidencia y autorización. Los motivos son, respectivamente, exclusión de rutas de lectura/API no oficial y falta de licencia; prohibición explícita de scraping/paywall; y POWBlock más restricciones/ambigüedades de términos.
4. **Control +18:** mantener HitomiLA opt-in tal como está. Para cada fuente nueva, estado inicial oculto/desactivado; antes de aceptación +18 en Ajustes no mostrar su catálogo ni emitir solicitudes. Tras aceptación, habilitar solo fuentes que también superen la revisión técnica y de autorización. Ofrecer controles independientes de fuente y retiro del consentimiento.
5. **Límites de integración:** no extraer cookies, automatizar logins, evadir CAPTCHA, Cloudflare/POWBlock o paywalls, ni utilizar endpoints privados. No cachear/republicar imágenes sin permiso expreso. Respetar cuotas, `429`, backoff y directivas publicadas; si una barrera impide comprobar acceso, documentarlo como no verificado.

## References

[1]: https://nhentai.net/api/v2/docs "nHentai, documentación oficial de API"
[2]: https://nhentai.net/api/v2/openapi.json "nHentai, esquema OpenAPI"
[3]: https://nhentai.net/api/v2/search?query=blue+archive&page=1 "nHentai, búsqueda API observada"
[4]: https://nhentai.net/api/v2/galleries/689436 "nHentai, detalle API observado"
[5]: https://nhentai.net/api/v2/changelog "nHentai, changelog API"
[6]: https://nhentai.net/robots.txt "nHentai, robots.txt"
[7]: https://support.google.com/googleplay/android-developer/answer/9878810 "Google Play, política de contenido inapropiado"
[8]: https://e-hentai.org/tos.php "E-Hentai, Terms of Service"
[9]: https://e-hentai.org/?f_search=blue+archive "E-Hentai, búsqueda observada"
[10]: https://e-hentai.org/g/2892405/107c30546e/ "E-Hentai, galería observada"
[11]: https://e-hentai.org/s/7623e0c13a/2892405-1 "E-Hentai, lector observado"
[12]: https://e-hentai.org/robots.txt "E-Hentai, robots.txt"
[13]: https://hentai2read.com/faq "Hentai2Read, FAQ"
[14]: https://hentai2read.com/search "Hentai2Read, búsqueda"
[15]: https://hentai2read.com/n/1/3 "Hentai2Read, ruta de lector observada"
[16]: https://hentai2read.com/privacy "Hentai2Read, política de privacidad"
[17]: https://hentai2read.com/dmca "Hentai2Read, política DMCA"
[18]: https://hentai2read.com/terms "Hentai2Read, términos — CAPTCHA impidió revisar el contenido"
[19]: https://www.fakku.net/terms "FAKKU, Terms of Service"
[20]: https://www.fakku.net/hentai "FAKKU, catálogo"
[21]: https://www.fakku.net/hentai/replay-english_1675978775 "FAKKU, ficha de Replay"
[22]: https://www.fakku.net/hentai/replay-english_1675978775/read "FAKKU, lector de Replay"
[23]: https://www.fakku.net/support/general/what-benefits-do-i-get-with-a-subscription "FAKKU, beneficios de suscripción"
[24]: https://api.mangadex.org/docs/03-manga/search/ "MangaDex, guía oficial de búsqueda"
[25]: https://api.mangadex.org/docs/swagger.html "MangaDex, Swagger/API oficial"
[26]: https://api.mangadex.org/docs/2-limitations/ "MangaDex, limitaciones y requisitos de API"
[27]: https://mangadex.org/compliance/terms "MangaDex, términos — versión 2026.10.18"
[28]: https://api.mangadex.org/ping "MangaDex, endpoint /ping y búsqueda /manga consultados, POWBlock observado"
