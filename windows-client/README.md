# KawaiiManga para Windows

Adaptación de escritorio basada en una copia independiente de los assets de KawaiiManga 1.0.21. No sustituye ni modifica la APK Android. La aplicación se distribuye como instalador NSIS x64; incluye Electron, el worker Anime y un JRE Windows 21 de Temurin para no exigir Java instalado aparte.

## Instalar y compilar

El instalador nuevo para Windows x64 se genera como `dist-1.0.21/KawaiiManga-Setup-1.0.21-x64.exe`; las salidas y el instalador previos permanecen en `dist/`. En Windows, el proyecto puede reconstruirse con Node.js LTS mediante `npm ci`, `npm run check` y `npm run dist:win`. Desde Linux ARM64, `npm run dist:win:nsis-linux` genera el directorio Windows x64 con electron-builder y luego compila el instalador NSIS usando el `makensis` nativo; requiere que estén instalados `nsis` y los recursos incluidos en este paquete.

El JRE empaquetado procede de Eclipse Temurin 21 y conserva sus archivos de licencia/notificación en `resources/jre`. El jar Anime está en `anime-worker/build/libs/anime-worker-all.jar`. Para recompilar el jar desde el código fuente hace falta JDK 21 y se puede usar `./gradlew -p anime-worker fatJar` (o `gradlew.bat -p anime-worker fatJar` en Windows).

El instalador se instala por usuario, crea accesos directos de Inicio y Escritorio y registra la opción de desinstalación. No está firmado digitalmente, por lo que Windows SmartScreen puede mostrar una advertencia. La app conserva sus preferencias en el perfil de usuario después de desinstalar.

## Funciones de escritorio

La capa visual usa navegación lateral en pantallas amplias, portadas y tarjetas mayores, rejillas fluidas, animaciones respetuosas con la preferencia de movimiento reducido, soporte de ratón y foco visible. Atajos incluidos: `Ctrl+K` para buscar, `Ctrl+1` a `Ctrl+6` para secciones, `Escape` para volver/cerrar y flechas o `Page Up/Page Down` para avanzar en el lector. Los seis adaptadores adicionales (+18) se mantienen fuera del catálogo y la búsqueda general, sujetos al interruptor +18; búsqueda, categorías/tags, fichas o páginas dependen de las rutas y accesos que cada sitio permita.

Anime conserva los 15 IDs del puente de Android. AnimeGratis y TokiAnime siguen en modo de apertura manual, igual que en el cliente actual. La aplicación solo reproduce enlaces directos HLS (`.m3u8`) y archivos de vídeo comunes cuando el servidor los entrega; páginas embed, CAPTCHA y reproductores protegidos se abren en una ventana del sitio oficial. No se afirma paridad con ExoPlayer ni extracción de streams protegidos.

## Paridad de lectura offline

Windows no implementa el vault offline cifrado de Android ni el flujo de descifrado por URL virtual respaldado por Android Keystore. La sección de descargas cifradas y la función de guardar capítulos para lectura sin conexión son exclusivas de Android; no se debe asumir que un capítulo guardado en una plataforma aparezca en la otra. En Windows, usa únicamente los mecanismos oficiales del proveedor y no guardes copias del contenido mediante una función de KawaiiManga no disponible.

## Comprobaciones realizadas y límites

El proyecto pasa `npm run check`; el worker compila con Gradle y se probó el protocolo JSON Lines para URLs HLS, MP4 y embeds. Una consulta de búsqueda Anime de prueba (`naruto`) a los 15 proveedores devolvió resultados en cinco: JKanime (15), AnimeJD (21), AnimeFLVOne (24), Latanime (8) y TopAnimes (4). En la misma consulta, AnimeAV devolvió HTTP 404 y AnimeJara no resolvió DNS; los demás no devolvieron resultados. Es una instantánea puntual: dominios, bloqueos, catálogos, headers y disponibilidad pueden cambiar. No garantiza que cada proveedor responda siempre ni que una consulta vacía signifique que el wrapper esté roto.

El `.EXE` se generó y se verificó como instalador NSIS PE para Windows x64. Este trabajo se ejecutó en Linux ARM64, por lo que no fue posible instalarlo ni probar su ventana en un Windows x64 real. Antes de distribución pública conviene probar instalación, desinstalación, lector manga, fuentes ocultas, Anime y reproducción en una máquina Windows x64 limpia. El contenido de los sitios externos y su disponibilidad están fuera del control de la aplicación.
