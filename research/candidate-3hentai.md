# 3Hentai: evaluación de proveedor de catálogo y lector

**Veredicto: condicionado con pasos concretos.** El catálogo público permite descubrir búsqueda, listas por idioma, paginación y enlaces a fichas sin iniciar sesión, aunque el sitio presenta un intersticial de mayoría de edad. La URL indicada resuelve al dominio base `3hentai.net`. No encontré una API pública/documentada ni autorización para reutilizar metadatos u obras. La entrega anónima de imágenes y el flujo actual de lector/capítulos quedan **sin verificar**: no se abrió ninguna ficha de obra ni se solicitaron o visualizaron imágenes.[1] [2] [3]

## Evidencia técnica

- **Dominio y catálogo.** Al abrir `https://es.3hentai.net/language/spanish/111`, el navegador terminó en `https://3hentai.net/language/spanish/111`. El HTML textual mostraba resultados, controles de orden y paginación. La página de búsqueda pública usa `/search?q=…`, ofrece ordenamientos y pagina con `page=2`; los resultados enlazan fichas con patrón `/d/{id}`. El aviso del sitio exige que quien accede certifique mayoría de edad; no acepté el aviso ni entré en fichas.[1] [2]
- **Qué documenta el propio sitio.** `/about` explica sintaxis de búsqueda textual, filtros por idioma, etiquetas y número de páginas (`pages:`), además de contacto general y abuso. No presenta especificación de API, contrato de integración ni licencia de contenido.[3]
- **API frente a scraping.** En las fuentes consultadas no apareció una API oficial/documentada. Como referencia técnica histórica, el conector JavaScript de HakuNeko configuraba `https://3hentai.net`, extraía el título y páginas analizando HTML/DOM y no implementaba un listado automático: pedía pegar una URL desde el navegador. Ese conector antiguo evidencia que un parser web fue posible entonces, no que siga funcionando hoy ni que esté autorizado.[6] [7]
- **Capítulos y páginas.** No comprobé la estructura actual de detalle, capítulos o imágenes. El mismo código histórico representaba el elemento como un único capítulo y extraía elementos `source.lazy` del DOM, modificando el dominio de la URL de imagen; es un indicio de fragilidad y no un endpoint oficial.[6] El `robots.txt` actual declara `Disallow: /d/*/0` hasta `/d/*/9` para `User-agent: *`; esas rutas parecen relacionadas con páginas del lector, pero no inferí ni probé su resolución. No debe sortearse esta restricción.[4]
- **Acceso anónimo/entrega de imágenes.** La lista y búsqueda devolvieron HTML sin una sesión de usuario, detrás del aviso de mayoría de edad. No se aceptó el aviso, no se navegó a fichas y no se hicieron peticiones de imágenes. Por tanto, acceso anónimo al lector y entrega estable de imágenes: **no verificados**.[1] [2]
- **Estabilidad.** Búsqueda y listado respondieron en esta comprobación (6 de diciembre de 2026), pero una visita puntual no prueba disponibilidad sostenida. Como señal de mantenimiento y no como medida de uptime, un issue abierto en una extensión de terceros para la versión 1.4.3 informa que su filtro `pages` no traduce correctamente la sintaxis equivalente del sitio. Es una incidencia del adaptador, no prueba de fallo del servidor.[8]
- **Términos y permiso.** La ruta `/terms` probada devolvió 404; `/about` solo muestra contactos `hi@3hentai.net` y `misuse@3hentai.net`. No encontré un permiso de integración o redistribución. La presencia de páginas públicas, resultados o enlaces no otorga derechos sobre obras de terceros.[3] [5]

## Condiciones antes de integrar

1. Solicitar a `hi@3hentai.net` autorización escrita y documentación vigente para búsquedas automatizadas, lectura de metadatos, páginas de capítulos y hotlinking o entrega de imágenes; pedir límites de frecuencia, dominios/CDN permitidos y política de cambios. Aclarar por separado los derechos/licencias de las obras: autorización del sitio no necesariamente cubre los derechos de autores o titulares.
2. No implementar lector de imágenes, proxy, caché, descarga ni redistribución hasta obtener esa autorización y resolver explícitamente el `robots.txt`. No eludir autenticación, desafío, CAPTCHA, Cloudflare, paywall ni límites.
3. Solo si existe autorización, validar con una ficha y páginas que el sitio o titular señale como permitidas, sin automatización de fuerza bruta. Documentar edad/verificación, tratamiento de contenido 18+, consentimiento, retirada y mantenimiento del parser.

**Decisión práctica:** el descubrimiento de catálogo es técnicamente plausible a partir de HTML público, pero 3Hentai **no está aprobado hoy como proveedor de catálogo + lector**. El componente de imágenes queda en espera; si el proveedor no concede permiso y no define una vía autorizada de acceso, descartar la integración del lector.

## Referencias

[1]: https://es.3hentai.net/language/spanish/111 "Listado en español indicado y URL final canónica"
[2]: https://3hentai.net/search?q=net "Búsqueda pública y paginación"
[3]: https://3hentai.net/about "Ayuda de búsqueda y contactos de 3Hentai"
[4]: https://es.3hentai.net/robots.txt "Robots y sitemap publicados"
[5]: https://3hentai.net/terms "Ruta de términos probada, responde 404"
[6]: https://github.com/starring94/hakuneko/blob/master/src/web/mjs/connectors/ThreeHentai.mjs "Conector JavaScript histórico de HakuNeko"
[7]: https://github.com/manga-download/hakuneko/issues/4709 "Solicitud/cierre del conector HakuNeko para 3Hentai"
[8]: https://github.com/keiyoushi/extensions-source/issues/17660 "Issue de filtro de páginas en una extensión de terceros"
