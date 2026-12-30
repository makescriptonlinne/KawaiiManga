# Auditoría de enlaces de servidor de episodio y entrega a ExoPlayer

**Fecha de revisión: 6 de diciembre de 2026.** Este documento se centra en la diferencia entre una página/embed de servidor y una URL de medio que ExoPlayer pueda reproducir. Las observaciones describen muestras públicas puntuales, no disponibilidad permanente.

## TioAnime

La ruta pública observada de episodio es `/ver/{id}-{episodio}`. La ficha pública de *All Out* enlaza `/ver/all-out-25`; en esa muestra la página mostraba siete controles genéricos «OPCION 1–7», pero no expuso nombres ni destinos actuales, además de devolver un error de almacenamiento del servidor. Dos scrapers públicos documentan que el HTML puede incluir pares de nombre/URL en `var videos`; las muestras Umi, Fembed y Mega que documentan son históricas y corresponden a páginas intermedias, no a streams directos confirmados. El parser debe conservar el comportamiento existente de extracción de `var videos`, pero esos destinos deben pasar por extractor de hoster o WebView de respaldo antes de considerarse reproducibles. No se encontró evidencia de headers obligatorios.

## AnimeAV

La página pública muestreada en `animeav1.io` muestra opciones SUB y DUB cuyos botones `.srv-btn` contienen `data-code` Base64. Al decodificarlo aparece un iframe y su `src` es el destino del hoster. Se observaron etiquetas como Vidspeed, Bysesukior, Voe, Uqload y Dsvplay. Aunque algunas URL de iframe terminan en `.mp4`, la evidencia las identifica como páginas de embed, no como medios directos; no se observaron manifest HLS/DASH ni headers requeridos. Una implementación pública separada apunta a `animeav1.com` y analiza `kit.start`/`embeds`; es una variante distinta. La aplicación mantiene `.com` como ruta principal compatible con su parser previo y debe tratar el parser `.io` solo como fallback si llega a usar esa variante, sin mezclar dominios o inventar rutas.

## MonosChinos (servicio de app con id `jkanime`)

La muestra pública actual de `monoschinos.net` no expuso destinos `href/src` de reproducción en el HTML recuperado. Un scraper público de una generación anterior de MonosChinos lee `.play-video[data-player]`, decodifica el Base64 y obtiene una URL de destino, pero la muestra histórica era un wrapper de reproductor, no un archivo de video probado. Se conserva el parser previo de la app para `data-player`, pero se debe enviar su resultado como URL candidata de servidor y no declararlo como media directa. No se verificaron headers/referer.

## JK2Anime

No se confirmó que el id técnico `jk2anime` corresponda al dominio `jkanime.net`. La consulta pública actual no reveló destinos de servidores. Un scraper antiguo y no mantenido de JKanime documenta la ruta `/{id}/{chapter}`, nombre de servidor e iframe `src`, y busca después un `source src` de video; esta es evidencia histórica de arquitectura, no de los enlaces actuales de JK2Anime. Se conserva el parser previo, pero no se inventa una URL de reproducción ni se asume que la página HTML del iframe sea un stream.

## AnimeFLV

Dos páginas oficiales de episodio consultadas indicaban «Actualmente no hay vídeos»; no se confirmaron servidores vigentes en ellas. Un scraper histórico documenta `var videos` y `SUB[].code`, cuyas salidas son enlaces de embed, no un stream directo demostrado. Se conserva el parser que ya funcionaba para la integración; si no hay destinos visibles o datos embebidos, el resultado debe quedar vacío o caer a la página oficial/WebView, nunca crear un enlace sintético. No se acreditaron headers ni Referer obligatorios.

## AnimeJara

No se pudo inspeccionar una página de episodio actual. Un scraper público describe una rama que identifica `.m3u8` directo y otra que obtiene la URL de `playVideo(URL)` en filas con `.nombre-server`. El segundo valor es un destino de servidor/embed y debe resolverse antes de ExoPlayer; el código publica Referer/Origin/User-Agent, pero no se verificó que sean necesarios hoy. No se debe inferir hoster, episodio ni URL permanente a partir de ese código estático.

## HenaoJara

Las páginas públicas indexadas muestran páginas intermedias `/?trembed=N&trid=X&trtype=N` y etiquetas como HJ, Nyuu, StreamSB, Fembed, Dood o Uqload; no se consiguió verificar la relación entre cada nombre y cada índice, ni el hoster final o el medio. El código público hallado describe un iframe interior, pero su manifiesto se identifica actualmente como AnimeJara; se trata como corroboración débil y no como contrato actual de HenaoJara. Se conserva el parser previo de la app y no se marca `trembed` como HLS/MP4 directo.

## Implicaciones para el pipeline de reproducción

1. Los proveedores devuelven servidores candidatos; muchos son páginas de embed, no URLs finales para `MediaItem`.
2. El motor ExoPlayer debe resolver en un worker, comprobar el resultado, reconocer HLS incluso si la URL publicada es una ruta `/m3u8/`, y continuar con alternativas del episodio si falla un host.
3. Los URLs con apariencia de archivo no deben considerarse directos solo por llevar `.mp4` al final: algunos destinos documentados son páginas `iframe`.
4. WebView/iframe es un respaldo visible para páginas que no exponen un medio nativo. No se evaden CAPTCHA, DRM, autenticación ni desafíos anti-bot.
5. La selección guardada en Ajustes debe abrir automáticamente el motor elegido al entrar al episodio. En modo Exo, el reproductor prueba alternativas en segundo plano; en modo WebView, se abre la página/iframe seleccionada.

## Referencias

[1]: https://tioanime.com/anime/all-out "Ficha pública de All Out en TioAnime"
[2]: https://tioanime.com/ver/all-out-25 "Página de episodio de TioAnime"
[3]: https://github.com/carlosfdezb/tioanime "Scraper público de TioAnime"
[4]: https://raw.githubusercontent.com/carlosfdezb/tioanime/master/src/api.js "Parser de servidores TioAnime"
[5]: https://animeav1.io/anime/vandread/ "Ficha muestreada de Vandread en AnimeAV"
[6]: https://animeav1.io/vandread-episodio-4-sub-espanol/ "Episodio muestreado de AnimeAV"
[7]: https://github.com/Kraptor123/Cs-Karma/tree/master/AnimeAV "Implementación pública de AnimeAV"
[8]: https://raw.githubusercontent.com/Kraptor123/Cs-Karma/master/AnimeAV/src/main/kotlin/com/kraptor/AnimeAV.kt "Parser público AnimeAV"
[9]: https://github.com/FxxMorgan/anime1v-api "Scraper público de MonosChinos"
[10]: https://raw.githubusercontent.com/FxxMorgan/anime1v-api/main/src/services/monoschinos.service.js "Parser público de MonosChinos"
[11]: https://monoschinos.net/ "Portada pública de MonosChinos"
[12]: https://monoschinos.net/ver/dragon-ball-super-beerus/8 "Episodio muestreado de MonosChinos"
[13]: https://github.com/ChrisMichaelPerezSantiago/jkanime "Scraper histórico de JKanime"
[14]: https://github.com/MonkeyAndres/animeflv-scrapper "Scraper histórico de AnimeFLV"
[15]: https://raw.githubusercontent.com/MonkeyAndres/animeflv-scrapper/master/src/api.js "Parser histórico de episodios AnimeFLV"
[16]: https://animejara.com/ "Portada pública AnimeJara"
[17]: https://github.com/xdfkenny/Sora-Modules/blob/main/henaojara/henaojara.js "Código público de parser de HenaoJara/AnimeJara"
[18]: https://henaojara.com/view/episode/isekai-ojisan-mi-tio-es-de-otro-mundo-espanol-latino-hd-1x6/ "Episodio HenaoJara indexado públicamente"
