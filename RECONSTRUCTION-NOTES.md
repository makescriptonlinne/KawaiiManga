# Reconstrucción del proyecto KawaiiManga desde el APK

## Base y verificación

El APK original se conserva sin modificaciones en `/home/ubuntu/upload/base.apk`. Su SHA-256 verificado al finalizar es `e6bec763a8ee06ca5d7b8b67b20d3d987a7e1eb0a74fca9eeda9f774348de731`.

El ZIP de código disponible corresponde a una revisión anterior: declara `versionCode=15` y `versionName=1.0.14`, mientras que el APK declara `versionCode=16`, `versionName=1.0.15` y `compileSdk=36`. Los 11 archivos de `app/assets` cotejados coinciden byte por byte entre APK y ZIP. Se usó el ZIP como base de estructura y assets, y se integraron en una carpeta separada las clases de la aplicación decompiladas con JADX 1.5.7. También se añadieron las dependencias OkHttp y Guava usadas por esas clases y `network_security_config.xml`.

## Límite funcional deliberado

El APK contiene `CloudflareBypass`, que automatiza la obtención y reutilización de cookies `cf_clearance` mediante un WebView oculto. Esa clase no se portó. `Net` y `HostRules` usan solicitudes HTTP ordinarias y cookies entregadas por respuestas HTTP normales; las páginas con desafíos no se resuelven automáticamente. También se omitió `SYSTEM_ALERT_WINDOW`, asociado a esa ruta oculta. El APK original no se modificó.

Por este límite, el proyecto reconstruido no es una réplica funcional exacta en sitios que exigen ese flujo automatizado; la navegación o verificación legítima deberá completarse en el navegador del proveedor.

## Compilación y artefacto

La compilación `./gradlew :app:assembleDebug --no-daemon` terminó con `BUILD SUCCESSFUL` usando JDK 21, Android SDK API 36 y Build Tools 36.0.0. La compilación produjo advertencias no fatales por APIs obsoletas y operaciones no verificadas; Gradle también informó uso de funciones que serán incompatibles con Gradle 10.

El APK debug generado declara paquete `com.kawaiimanga.app`, `versionCode=16`, `versionName=1.0.15`, `minSdk=23`, `targetSdk=34` y `compileSdk=36`, coincidiendo en esos metadatos con el APK original. SHA-256 del APK debug: `45375896bd2ddc5efe6a18534988ce22b657f50275839c1846c82fc93af2b828`.

El APK generado está firmado con la clave debug del entorno y su certificado no coincide con el del APK original. Por ello, Android no lo aceptará como actualización instalada sobre la versión original; para probarlo en el mismo dispositivo habría que desinstalar primero la app existente, lo que puede borrar sus datos.

La verificación fue de compilación, metadatos y firma; no se probó la aplicación en un dispositivo real ni se certifica el funcionamiento de proveedores específicos.
