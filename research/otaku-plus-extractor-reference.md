# Revisión de la guía OTAKU Plus para los extractores de Anime

La guía aportada por el usuario describe una arquitectura de fuentes por proveedor y un extractor central por hoster. También enumera extractores para StreamWish, Filemoon, VOE, Dood, MixDrop, MP4Upload y otros destinos, además de validación de HLS y fallback a WebView cuando aparece un desafío anti-bot.[1] La guía se presenta como ingeniería inversa de un APK; sus afirmaciones sobre rutas y dominios se tratan como hipótesis de implementación, no como confirmación de que sigan activos.

## Correspondencia con el proyecto

El `ExtractorHub` de KawaiiManga ya tenía resolución específica para StreamWish, Filemoon, VOE, Dood, MixDrop, Streamtape, MP4Upload, YourUpload y Uqload. También incluye patrones genéricos para hallar URLs en HTML/JavaScript, caché breve de enlaces firmados y una salida de captura WebView si la resolución nativa no obtiene un medio. Los parsers de proveedor continúan devolviendo opciones de servidor; no se confunden automáticamente las páginas de embed con medios reproducibles.

De la recomendación de comprobar HLS se reforzó `StreamValidator`: ahora exige `#EXTM3U` y, además, una URI asociada a una variante o a un segmento. La comprobación se limita a la respuesta de manifiesto y no descarga el vídeo completo. También se quitó la excepción que permitía saltar la comprobación solo porque el URL de entrada terminaba en una extensión multimedia. Todos los candidatos pasan por el preflight y ExoPlayer conserva su fallback secuencial si la reproducción nativa no llega a READY.

## Datos que no se incorporaron

El usuario confirmó que es titular o tiene autorización sobre `otaku-plus-api.angela555zapata.workers.dev`. El APK autorizado fija `PLAYBACK_API_URL` a ese Worker y construye `POST /episodes/{animeId}/{number}/playback`, con Bearer token, `Accept: application/json` y body `{}`; es el contrato de playback/backend seguro, no una ruta de resolución de hosters (PlaybackRepository.java:1116–1126). No se compartió el código Worker ni su configuración Wrangler local, por lo que esta auditoría no modifica el servicio. En el APK, `/api/player/source?mode=iframe` aparece en un fallback de TokiAnime; `/api/filemoon` y `/api/streamwish` solo aparecen como patrones de descarte de medios en una combinación específica, sin evidencia de una petición a esas rutas (TokiEpisodeSource.java:938–941, 1555–1566). Las rutas se tratan según esa evidencia, no como endpoints Worker confirmados. Tampoco se añadieron rutas cifradas POST ni endpoints `/jkplayer/` a los parsers actuales sin recuperar la lógica completa de sus clases.

Los hosters como BEmbed, StreamSB, OK.ru, SendVid y otros pueden caer en el extractor genérico cuando publican una URL multimedia en su HTML, pero eso no equivale a tener un extractor dedicado ni garantiza reproducción. Los desafíos de acceso o anti-bot no se eluden; si la respuesta no contiene un stream válido, la aplicación mantiene el WebView/fallback disponible.

## Referencia

[1]: https://www.mediafire.com/file/avjgv9dzsajnz75/OTAKU_Plus_Extractors.md/file "OTAKU Plus — Extractores de Episodios, archivo aportado por el usuario"
