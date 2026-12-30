# Candidatos de proveedores: manga, manhwa y video +18

**Fecha de consulta: 29 de diciembre de 2026.** Para ampliar el manga/manhwa, la mejor adición verificable es MangaUpdates como capa de metadatos, no como lector. Para una biblioteca privada, Komga y Kavita ofrecen APIs documentadas que sirven cuando el usuario administra su propio servidor. En video adulto, AdultEmbed sí tiene categorías Anime y Hentai y una API de catálogo con reproductor; Pornhub ofrece un archivo de videos embebibles. Ninguna de esas dos fuentes debe tratarse como descarga de medios ni como permiso general para aplicaciones nativas sin confirmación del proveedor.

No se modificó el proyecto en esta fase. La app ya incluye MangaDex, ManhwaWeb, MangaPill y AniList; entre sus proveedores opcionales +18 aparecen HitomiLA, LeerManhwas, nhentai, E-Hentai, HentaiEra, IMHentai, Hentai2Read y Hentai Nexus. El README local está desactualizado, así que esta lista refleja los archivos revisados durante el análisis y no certifica el contenido de la APK más reciente.

## Comparación de candidatos

| Candidato | Tipo de integración posible | Metadatos y navegación | Capítulos o reproducción | Permiso, límites y veredicto |
|---|---|---|---|---|
| **MangaUpdates** | API oficial de datos editoriales; visible o complementaria | Búsqueda de series y fichas por ID; la API tiene géneros y datos como título, formato, autores y enlaces | No entrega páginas de lectura ni capítulos para leer | API pública con límite de búsqueda cercano a 2 solicitudes/s por cliente; identificar la app con User-Agent, guardar caché, respetar 429/503, atribuir y enlazar MangaUpdates. Uso comercial desaconsejado, no prohibido; prohíbe espejos masivos. **Recomendado para enriquecer títulos y alias**, tras confirmar campos de ficha requeridos. [1] |
| **Komga** | Conexión a biblioteca privada autohospedada | API REST para bibliotecas, series y libros; documentación OpenAPI disponible | Lee libros que el propio usuario haya añadido al servidor | Requiere servidor del usuario y autenticación por API Key o Basic Auth en la mayoría de endpoints. No es un catálogo público compartido ni un proveedor que aporte obras. **Recomendado solo como integración de biblioteca personal**. [2] |
| **Kavita** | Conexión a biblioteca privada autohospedada | API autenticada por clave `x-api-key`; administra una biblioteca del servidor propio | Lee contenido alojado por el usuario | Igual que Komga: no agrega un catálogo público por sí mismo. La documentación API pública es menos legible en extracción que la de Komga, por lo que conviene revisar la versión del servidor objetivo antes de programar. **Candidato secundario para biblioteca personal**. [3] |
| **NamiComi** | Plataforma de lectura y publicación, posible catálogo externo | El sitio presenta títulos, series, actualizaciones y búsqueda; existe el subdominio `api.namicomi.com` | Ofrece capítulos dentro de su servicio | La página de API no expone en documentación pública clara el contrato, límites ni autorización para una app externa. No usar rutas internas ni scraping como si fueran API soportada. **No integrar todavía**; solicitar a NamiComi acceso y condiciones para cliente de terceros. [4] |
| **Kitsu** | Metadatos de catálogo | API de títulos y portadas; filtros y paginación, hasta 20 elementos por página según documentación | No entrega capítulos de lectura | Sus términos restringen reutilizar contenido fuera de Kitsu y prohíben scraping sin permiso. **No conectar sin autorización escrita**, aunque el API técnico exista. [5] |
| **AniList** | Metadatos y listas de usuario | API GraphQL de catálogo, búsqueda y metadatos | No es lector de capítulos | Sus condiciones limitan el uso dentro de servicios competidores de seguimiento/listas y prohíben recolección masiva. La app ya lo usa. **Mantener el uso actual sujeto a sus términos; no duplicar su catálogo sin revisar el uso concreto**. [6] |
| **MANGA Plus** | Enlaces a servicio editorial oficial | Catálogo y datos presentados dentro de su propio servicio | Capítulos oficiales dentro de MANGA Plus | Sus términos prohíben transmisión pública, uso comercial, traducción y duplicación fuera del uso privado. No hay API pública oficial de integración documentada en las fuentes consultadas. **Usar solo como enlace externo**, salvo permiso expreso de Shueisha. [7] |
| **AdultEmbed** | Catálogo + reproductor embebido; categoría oculta “Video +18” | API REST con búsqueda, feeds, categorías, etiquetas, intérpretes, estudios, miniaturas, títulos, descripciones y changelog | Player integrado; los videos son alojados y servidos por sus fuentes originales | Los términos autorizan mostrar videos con su player y metadatos en páginas propias. El player y sus anuncios deben permanecer intactos. La API general y feeds no tienen cuota publicada; el endpoint de embed firmado limita 60 solicitudes/min/IP. Los términos nombran explícitamente “páginas propias”, no aplicaciones nativas. **Prueba técnica favorable para prototipo web/HTML embebido; pedir confirmación antes de app nativa**. [8] [9] |
| **Pornhub** | Catálogo de videos + reproductor embebido; categoría separada “Video +18” | Archivo para webmaster con videos embebibles, títulos, miniaturas, tags, duración y código embed | Reproducción por embed oficial | Mantener el reproductor y anuncios; no copiar ni descargar obras ni eludir DRM. **Candidato para catálogo y reproducción embed**, sujeto a pruebas por plataforma y revisión de sus condiciones para el uso específico. No extraer streams para ExoPlayer ni guardar videos. [10] [11] |
| **Erome** | Navegación al servicio oficial | No se encontró API pública documentada de catálogo ni contrato de integración | Galerías accesibles en la web; no hay integración de reproducción documentada | **No integrar como catálogo nativo por ahora**. Mantener enlace externo o solicitar API y permiso escritos. [12] |

## Manga y manhwa ocultos: recomendación práctica

MangaUpdates es la opción nueva más defendible para una **capa de descubrimiento y metadatos**, no para lectura. La API oficial identifica búsquedas de series y fichas por ID, publica géneros y campos bibliográficos, y exige control de frecuencia. El diseño aconsejable sería mostrarlo como fuente de metadatos atribuida, con enlace al registro original, y unir sus datos a MangaDex u otros proveedores solo cuando coincida de forma confiable el título. No descargar capítulos ni intentar construir una copia del catálogo.

Komga y Kavita cubren una necesidad distinta. Son conectores para que el usuario lea archivos en su propio servidor. No sustituyen una fuente pública de capítulos ni deben confundirse con proveedores de catálogo remoto. De los dos, Komga presenta una referencia OpenAPI clara y opciones de autenticación documentadas, por lo que sería el primer candidato para una conexión autohospedada.

NamiComi puede interesar para catálogo de cómics y creadores, pero el subdominio API y el sitio público no bastan para justificar el uso de endpoints internos. Pedir documentación de API, permiso de cliente externo, reglas de portadas y capítulos, autenticación, cuotas y atribución antes de implementarlo.

Kitsu y Manga PLUS no son incorporaciones recomendables sin permiso. Kitsu limita reutilización externa de su contenido. MANGA Plus restringe duplicación y uso público/comercial de sus obras. AniList ya está en la app y requiere respetar sus restricciones de uso y volumen.

Para otros sitios de lector +18 ya evaluados, el problema principal es distinto de la capacidad de parsear HTML: faltan APIs documentadas o permiso verificable y, en algunos casos, las imágenes de capítulos no se comprobaron. LeerManhwas, Manhwa18 y 3Hentai no se recomiendan como lectores nuevos hasta contar con autorización del operador y una vía soportada para catálogo y páginas. HentaiEra devuelve protección anti-bot en las consultas revisadas; no eludir ese control. IMHentai y Hentai Nexus tienen dominios/rutas públicas de búsqueda observadas, pero cualquier cambio de parser debe validarse contra sus términos y en una prueba técnica de lector antes de incorporarse.

## Video y anime adulto

AdultEmbed confirma que hay categorías `Anime` (10 videos) y `Hentai` (47 videos), además de `animation` (21 videos), según los conteos devueltos por su API el 29 de diciembre de 2026. La búsqueda de categorías también devuelve “adult anime” y “HD ANIME PORN”, cada una con un conteo reducido. Esto rectifica la evaluación inicial que no había confirmado esas categorías al mirar solo el primer tramo de la taxonomía popular. Los conteos reflejan las etiquetas devueltas por la API y no garantizan que todos los resultados sean animación japonesa ni que sigan disponibles. [8]

AdultEmbed ofrece un camino más verificable que Erome para un catálogo: buscar, filtrar por categorías/tags, enseñar metadata y miniaturas, y abrir su player oficial. El contrato de uso permite expresamente páginas propias, pero no resuelve de forma explícita si una aplicación móvil nativa o su WebView cuentan como “páginas”. Se recomienda pedir confirmación escrita antes de incorporarlo a la APK/EXE. No cambiar el player, tapar anuncios, extraer URL de stream ni persistir el video.

Pornhub es una alternativa para una categoría de video adulto general, con catálogo de embeds y metadata. No es una fuente probada de anime adulto. Erome continúa como vínculo externo hasta que publique una API y permiso de integración. La propuesta “Anime +18” debe mantenerse aparte de “Video +18”: solo clasificar como anime contenido cuyo metadato o clasificación de origen lo soporte, sin inferirlo de miniaturas o búsqueda libre.

En todas estas opciones se deben aplicar controles de edad y país, advertencia antes de abrir contenido explícito, separación total de resultados generales y opción de desactivar la sección. La disponibilidad de embeds y el cumplimiento legal dependen de la jurisdicción y del proveedor original. El reproductor de origen permite que el proveedor controle el flujo y sus anuncios; cifrar datos de video externos no transforma una reproducción remota en descarga autorizada.

## Orden de prioridad recomendado

1. **MangaUpdates como metadatos complementarios**, con caché, atribución, límite de consultas y enlace al origen. No usarlo como lector.
2. **Komga como integración opcional de biblioteca personal**; considerar Kavita como alternativa tras validar su API con una instancia de prueba.
3. **AdultEmbed como evaluación técnica de Video +18**, primero con confirmación contractual sobre apps nativas. Si la autorización cubre WebView/app, usar su catálogo y player oficiales, respetando anuncios y el changelog de retiradas.
4. **Pornhub como candidato separado de video +18** mediante embed oficial y revisión de condiciones. No promocionarlo como anime adulto.
5. **No sumar aún NamiComi, Kitsu, MANGA Plus ni Erome** como proveedores integrados. Obtener documentación/permiso donde corresponda o limitarse a enlaces externos.
6. **No añadir nuevos lectores +18 basados solo en scraping** hasta verificar permiso, estabilidad de paginación y entrega de páginas con un método autorizado.

## Referencias

[1]: https://api.mangaupdates.com/ "MangaUpdates API y política de uso aceptable"
[2]: https://komga.org/docs/openapi/komga-api "Komga REST API y autenticación"
[3]: https://www.kavitareader.com/docs/api/ "Kavita API Docs"
[4]: https://api.namicomi.com/ "NamiComi API"
[5]: https://hummingbird-me.github.io/api-docs/ "Kitsu API docs"
[6]: https://anilist.gitbook.io/anilist-apiv2-docs/docs/guide/terms-of-use.md "AniList API Terms of Use"
[7]: https://mangaplus.shueisha.co.jp/terms_web/eng/ "MANGA Plus by SHUEISHA Terms of Use"
[8]: https://adultembed.com/api/taxonomy/categories/ "AdultEmbed taxonomy API: categorías"
[9]: https://adultembed.com/terms/ "AdultEmbed Terms of Use"
[10]: https://www.pornhub.com/webmasters "Pornhub Webmaster tools y video archive"
[11]: https://www.pornhub.com/information "Pornhub Terms and Conditions"
[12]: https://www.erome.com/information "Erome Information"
