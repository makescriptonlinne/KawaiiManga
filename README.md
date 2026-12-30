# KawaiiManga 1.0.27

App Android para explorar y leer manga, manhwa y manhua. Esta versión conserva las fuentes existentes, optimiza la memoria del lector y mantiene HitomiLA detrás de un acceso +18 opt-in.

La categoría Anime es independiente y conserva los siete proveedores ya incluidos. Los parsers de catálogo y enlaces de servidor se restauraron a la versión previa conocida como funcional; las mejoras nuevas se enfocan en la resolución en segundo plano, fallbacks entre servidores y la selección de HLS. Al entrar en un episodio se abre automáticamente el motor elegido en Ajustes. Las rutas de proveedores y hosters pueden cambiar; véase `research/anime-provider-route-research.md`.

## Fuentes incluidas

- **MangaDex:** catálogo, búsqueda, géneros, fichas, capítulos y lector. El selector de capítulos permite español, inglés, portugués de Brasil, francés, japonés, coreano, chino simplificado, chino tradicional o todos los idiomas.
- **ManhwaWeb:** catálogo, búsqueda, géneros, fichas, capítulos y lector. La disponibilidad puede variar; no se evaden controles del servicio.
- **MangaPill:** catálogo, búsqueda, géneros, fichas, capítulos y lector, con el referente público del sitio para su CDN.
- **AniList:** metadatos y descubrimiento; no ofrece páginas de lectura en esta integración.
- **HitomiLA (+18 opcional):** catálogo, búsqueda, fichas, páginas y lector. Usa índices Nozomi y búsqueda B-tree en peticiones HTTP `Range`; no descarga los archivos de índice completos. El subdominio, prefijo de versión y rutas de miniatura se resuelven leyendo el `gg.js` vigente, y las imágenes reciben `Referer: https://hitomi.la/` desde Android.

HitomiLA y los seis proveedores adultos quedan ocultos y desactivados por defecto. Se habilitan desde **Ajustes → Contenido +18**, después de aceptar expresamente. Además del control visual y de ruta, la capa común de datos ahora bloquea las llamadas a `home`, `browse`, `search`, `genres`, `detail` y `pages` antes de entrar en cada adaptador. La búsqueda general sigue excluyéndolos. La elección se guarda localmente; no comprueba edad ni identidad.

## Mejoras del lector

El lector da prioridad a la primera página y carga imágenes de forma diferida dentro de una ventana pequeña alrededor de la posición actual. Al alejarse, libera imágenes ya leídas; si se vuelve a ellas, las carga de nuevo. Los placeholders conservan la proporción de página y el alto del capítulo, evitando saltos de desplazamiento en capítulos largos. El cálculo responde a cambios de ancho y se limpian los listeners al salir del lector.

En modo paginado, el panel de fin de capítulo ahora solo aparece al llegar a la última página. Los errores al obtener la lista de capítulos se distinguen de una ficha realmente vacía y tienen un botón de reintento. El indicador de página anuncia cambios a tecnologías de asistencia y los controles principales del lector tienen etiquetas accesibles.

La comprobación sintética previa en Chromium con 800 páginas mantuvo entre 2 y 4 imágenes cargadas alrededor de la posición actual, con liberación y recarga de páginas. Esa prueba usa imágenes sintéticas y no equivale a una prueba en teléfono. La prueba nueva `node test/adult-provider-gate.test.js` confirma que no se llama a los adaptadores +18 antes del opt-in.

## Proveedores +18 adicionales

Los adaptadores existentes para **nhentai**, **E-Hentai**, **HentaiEra**, **IMHentai**, **Hentai2Read** y **Hentai Nexus** permanecen ocultos y opt-in. Sus resultados no se mezclan con la búsqueda general. En nhentai, algunas operaciones requieren que el usuario configure su propio token API en Ajustes; en Android se guarda con AES-GCM y una clave Android Keystore, y si el cifrado no está disponible no se conserva una copia en texto claro.

La implementación respeta las respuestas de acceso de cada servicio: no automatiza login ni evade CAPTCHA, Cloudflare, cookies, paywalls u otros controles. Por ello ExHentai puede requerir una sesión no disponible al adaptador, HentaiEra puede quedar bloqueado por su desafío anti-bot, y búsqueda, etiquetas o lectura pueden variar con las rutas, idioma y disponibilidad del sitio. No se afirma funcionamiento completo sin una prueba real de red para cada función.

También se revisaron **LeerManhwas**, **Manhwa18** y **3Hentai**. No se integran por ahora: no se verificó de forma autorizada el acceso a imágenes de lectura y no hay permiso de reutilización suficientemente claro. Manhwa18 y 3Hentai tienen además rutas excluidas en sus `robots.txt`; las tres evaluaciones están en [`candidate-leermanhwas.md`](research/candidate-leermanhwas.md), [`candidate-manhwa18.md`](research/candidate-manhwa18.md) y [`candidate-3hentai.md`](research/candidate-3hentai.md).

La revisión de **Kitsu**, **MyAnimeList**, **MANGA Plus**, **WEBTOON** y **Tapas** no añadió scraping ni lectores nuevos. Kitsu queda como candidato de metadatos sujeto a sus condiciones; MyAnimeList requiere aclarar autorización para este uso. Los otros tres no se integran mediante extracción automatizada contra sus reglas. Fuentes y decisiones: [`EVALUACION-PROVEEDORES-2026-12.md`](EVALUACION-PROVEEDORES-2026-12.md).

## Descargas por proveedor

La pestaña **Descargas** contiene copias offline privadas cifradas con AES-GCM y una clave Android Keystore, en el directorio privado excluido de copias de seguridad; no se guardan en `Downloads`. El lector obtiene cada página por una URL virtual local y descifra en streaming con búfer de 64 KB. Se mantienen límites de 2.000 páginas, 30 MB por página y 300 MB por capítulo. Un semáforo compartido limita a tres el total de páginas descargadas en paralelo, incluso entre capítulos. Un lock por ID evita que guardar, leer o borrar la misma copia compita consigo mismo. Al abrir el almacén se descartan temporales y se restaura un respaldo si una confirmación se interrumpió. La cancelación se revisa durante la espera y antes del commit. Ya no existe el puente redundante que convertía páginas offline completas a Base64 para JavaScript.

El guardado offline desde la app se limita a fuentes donde la integración ya expone imágenes legibles sin iniciar sesión: MangaDex, ManhwaWeb, MangaPill, HitomiLA (+18 opt-in), LeerManhwas y nhentai (+18 opt-in). La disponibilidad real depende de red, región y cambios de cada proveedor. Para E-Hentai, HentaiEra, Hentai2Read, IMHentai y Hentai Nexus, la app no automatiza un archivo ZIP ni suplanta una descarga web: abre el sitio oficial para usar allí su flujo, cuenta o créditos cuando corresponda. En particular, que exista una opción de descarga en la web no significa que el flujo de capítulos esté verificado para esta integración. Véase [`INVESTIGACION-DESCARGAS-PROVEEDORES.md`](INVESTIGACION-DESCARGAS-PROVEEDORES.md).

## Compilar

Ejecuta `./gradlew --no-daemon assembleDebug` desde la carpeta del proyecto. La build actual es `com.kawaiimanga.app`, versión `1.0.27`, código `28`, nivel mínimo Android 23. Usa una clave debug local salvo que se configure una clave propia; por tanto puede no instalarse como actualización de un APK firmado con otra clave. Los APK de referencia anteriores se conservan aparte y no se sobrescriben.

Por defecto se firma con el keystore debug de Android en `$HOME/.android/debug.keystore`; ese certificado no coincide con el certificado de publicación anterior, por lo que Android no aceptará el APK como actualización directa de una instalación firmada con la clave privada original. Para firmarlo con otra clave, define `KAWAIIMANGA_KEYSTORE`, `KAWAIIMANGA_KEY_ALIAS` y `KAWAIIMANGA_KEYSTORE_PASSWORD` (opcionalmente `KAWAIIMANGA_KEY_PASSWORD`). No se incluye ninguna clave privada en el proyecto.

## Validación

El tráfico cleartext global ahora está bloqueado; la configuración de red solo permite HTTP en `localhost` y `127.0.0.1`, usados por el proxy local de Anime. Las copias guardadas mantienen el mismo alias y formato cifrado para conservar compatibilidad. El cifrado en reposo no puede impedir que un atacante con root instrumente el proceso o capture memoria/pantalla mientras se muestra una página.

Validaciones de esta build: prueba de gate +18 sin red, `node --check` de módulos principales, `npm run check` del cliente Windows y `assembleDebug`. El APK debug usa una firma de depuración. No había dispositivo Android ni emulador conectado; el rendimiento real, TalkBack y una descarga HTTP concurrente desde teléfono no se han comprobado. Windows no incluye el vault offline Android; véase `windows-client/README.md`.
