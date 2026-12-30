# Integración de proveedores +18 adicionales — estado y límites

Se incorporó un adaptador compartido por Android y Windows (`adult-providers.js`), con seis IDs marcados `adult: true`: `nhentai`, `ehentai`, `hentaiera`, `imhentai`, `hentai2read` y `hentainexus`. Los dos archivos deben permanecer idénticos. El registro común implementa el contrato `search`, `browse`, `genres`, `detail` y `pages`; la búsqueda general excluye las fuentes adultas. La interfaz requiere activar explícitamente Contenido +18 y ofrece selección por tags/géneros; nhentai admite una credencial API local opcional.

## Observaciones y límites por proveedor

| Fuente | Rutas/funciones observadas para el adaptador | Límite que debe tenerse en cuenta |
|---|---|---|
| nhentai.net | OpenAPI: búsqueda `/api/v2/search`, tags `/api/v2/tags/search` y `/api/v2/tags/{tag_type}`, ficha `/api/v2/galleries/{id}`. Sorts conocidos: fecha, popularidad y períodos. | El API puede exigir cabecera `Authorization: Key …` o `User …`; el usuario debe aportar su propia credencial. Se guarda localmente sin cifrado. No hay clave incluida. |
| e-hentai.org | Búsqueda pública por `f_search` con paginación/cursor; el adaptador intenta leer páginas de galería secuencialmente con pausa. | ExHentai/sadpanda puede exigir sesión/cookies. No se implementa login, reutilización de cookies ni evasión; lectura e imágenes dependen de lo que el sitio entregue públicamente. |
| hentaiera.com | Se añadió como fuente con búsqueda, navegación, categorías/tags, ficha y lector en base a las rutas investigadas. | La inspección pública encontró challenge de Cloudflare. Si aparece, la fuente reportará el bloqueo; no se sortea el control anti-bot. El flujo funcional no está confirmado detrás del challenge. |
| IMHentai | Se observó el dominio `imhentai.to` (no `imhentai.xxx`), `/search?q=…`, fichas `/g/{id}/` e índice de tags `/tags?page=1`. | El dominio/rutas o el HTML pueden cambiar; no se confirma el lector real sin prueba en dispositivo. |
| Hentai2Read | Se observaron `/search?q=…`, `/browse`, `/category/…` y `/content/…`. | Las rutas del lector y extracción de páginas aún deben probarse con respuestas vigentes; no se evaden restricciones del sitio. |
| Hentai Nexus | Dominio observado `hentainexus.com`, búsqueda `?q=…`, paginación `/page/{n}?q=…` y categorías en `/explore/categories`. | El usuario indicó `hentai-nexus.com`; la integración usa el host observado. Sintaxis de tags y páginas depende de la implementación vigente del sitio. |

## Verificaciones realizadas en el código

- `node --check` pasó para los adaptadores, las dos copias de `app.js`, `windows-client/main.js` y scripts relacionados.
- Las copias Android/Windows de `adult-providers.js` se verificaron idénticas en la etapa de cambios.
- Prueba de carga aislada con un objeto `API` simulado: se registraron los seis IDs esperados y cada uno tenía `adult: true` y las cinco operaciones requeridas.
- Sondeo HTTP ligero de una ruta pública por fuente: nhentai tags API, E-Hentai, IMHentai, Hentai2Read y Hentai Nexus respondieron HTTP 200; HentaiEra devolvió HTTP 200 con contenido de challenge Cloudflare. Esto solo comprueba respuesta de ruta, no que el parser extraiga tarjetas/etiquetas ni que el lector cargue páginas. No se probó búsqueda/ficha de nhentai autenticada porque requiere una credencial del usuario.
- El APK Android 1.0.21 se compiló, se verificó con `apksigner` y su manifiesto indica `versionCode 22`, `versionName 1.0.21`. SHA-256: `cda28ee0ed4da1325e40fc8003864b0c2a0a55c139e738a0fef5532073bdebba`.
- El instalador NSIS x64 Windows 1.0.21 se generó desde Linux ARM64; SHA-256: `9798a4857578b3e4641c7510066911a934a2e449d431a0feaee64f3a25027c66`. `npm run check` pasó. No fue posible instalar ni ejecutar la app en Windows x64 real.
- No se ha hecho una prueba end-to-end de UI/lector para cada fuente ni una instalación en teléfono. El registro correcto, las respuestas HTTP y el parseo sintáctico no demuestran que cada parser funcione con HTML actual ni que haya páginas legibles. Desafíos, autenticación, cambios de DOM, CDN y condiciones de acceso pueden impedir resultados o páginas.
- Se respeta el acceso de los sitios: no se intenta eludir login, cookies, CAPTCHA, Cloudflare, paywalls ni controles anti-bot.

## Artefactos previos protegidos

La APK de referencia es `/home/ubuntu/upload/KawaiiManga-LeerManhwas-1.0.20-debug.apk`, SHA-256 `3a67ea1ee42426454eca049cdf17c5ad8506898ae692217d6fd06e33f64bf701`. Se comprobó que conserva ese hash y no se modificó ni reemplazó. El APK nuevo usa firma Android Debug de este entorno, que puede no coincidir con la instalada y no será actualización directa si difieren certificados. La adaptación Windows se compila aparte, en otro proyecto y carpeta de salida. Las builds nuevas usan versión 1.0.21 y no reemplazan la APK/EXE 1.0.20 previas.
