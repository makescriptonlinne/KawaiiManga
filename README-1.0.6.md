# KawaiiManga 1.0.6

La categoría Anime ahora puede abrir los enlaces de sus servidores en un reproductor Android nativo basado en AndroidX Media3/ExoPlayer. El modo web sigue disponible como respaldo. Las fuentes actuales de manga y HitomiLA no se modificaron.

## Reproductor Anime

- `ExtractorHub` intenta resolver enlaces directos y hosters comunes; si no encuentra una URL directa, el reproductor conserva una captura WebView para los embeds compatibles.
- HLS, DASH y medios progresivos se entregan a ExoPlayer. La validación de stream usa una consulta acotada antes de abrir el enlace.
- La pantalla de reproducción usa modo inmersivo y mantiene la pantalla activa. Incluye salto de Opening/Ending con tiempos heurísticos, control de velocidad entre 0.75× y 2× y selección de calidad cuando el stream ofrece varias pistas de video.
- Los botones de episodio anterior/siguiente aparecen cuando la ficha devuelve un episodio entero vecino y el proveedor entrega al menos un servidor para este. Las rutas de especiales o temporadas no numéricas pueden no tener navegación automática.
- El reproductor web puede elegirse desde la pantalla Anime. El modo nativo es la primera opción, pero los sitios externos pueden caducar, rechazar solicitudes, exigir cookies o cambiar sus embeds y políticas.

Los extractores se portaron desde el [ZIP de MediaFire facilitado por el usuario](https://www.mediafire.com/file/u5xfgnl837p3meb/KawaiiAnime-visual-human-responsive-final-source%2B%281%29.zip/file) y se adaptaron al puente de Anime de KawaiiManga. No se garantiza disponibilidad permanente ni reproducción de todos los hosters.

## Compilación

Requisitos: JDK 17 o superior y Android SDK Platform 37 con Build Tools 37.0.0. El wrapper usa Gradle 9.6.0. Media3 1.8.0 se resuelve desde Google Maven, por lo que el primer build requiere Internet.

```sh
export ANDROID_HOME="/ruta/a/Android/Sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
./build.sh
```

El script ejecuta `assembleDebug`, copia y verifica `KawaiiManga-1.0.6-anime-player.apk`. La firma es de depuración; no es una firma de publicación. El paquete mantiene `applicationId=com.kawaiimanga.app`, `versionCode=7`, `versionName=1.0.6`, `minSdk=23` y `targetSdk=34`. La build se verificó estáticamente; no se probó reproducción en un teléfono ni emulador.

## Archivos principales

- `app/assets/js/anime-app.js`: lista de servidores, lanzamiento nativo y fallback web.
- `app/java/com/kawaiimanga/app/AnimeBridge.java`: puente exclusivo de Anime.
- `app/java/com/example/animestreaming/ExtractorHub.java` y `StreamValidator.java`: extracción y prevalidación de URL.
- `app/java/com/example/animestreaming/ExoPlayerActivity.java`: reproducción, modo inmersivo y controles.
- `app/build.gradle`: Media3 y rutas heredadas de fuentes, recursos y assets.
- `research/anime-source-audit.md` y `research/anime-player-source-audit.md`: auditorías y procedencia del material portado.
