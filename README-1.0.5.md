# KawaiiManga 1.0.5

Versión Android con una categoría independiente de Anime. Las fuentes existentes de manga y HitomiLA permanecen en sus módulos actuales; Anime usa un puente nativo, registro y rutas de interfaz separados.

## Proveedores de Anime incluidos

TioAnime, AnimeAV, MonosChinos, JK2Anime, AnimeFLV, AnimeJara y HenaoJara. La búsqueda de MonosChinos se ajustó a la ruta observada `/animes?buscar=…`. AnimeFLV conserva el host que venía en el proyecto aportado; se muestra una advertencia porque ese host dio señales de archivo/offline y no se sustituyó por dominios homónimos no autenticados.

Los catálogos y fichas se inspeccionaron públicamente. No se verificó la reproducción para ningún proveedor y los sitios pueden cambiar o dejar de estar disponibles. La página Anime muestra esos límites por fuente.

## Construcción

Requisitos: JDK 17 o superior, Android SDK Platform 37 y Android Build Tools 37.0.0. Desde la raíz del proyecto:

```sh
ANDROID_SDK_ROOT="$HOME/.android-sdk" ./build.sh
```

El script genera `KawaiiManga-1.0.5-adult.apk` y firma con una clave de depuración local, salvo que se configuren las variables de un keystore propio. Esa firma sirve para instalar y probar; no es una firma de publicación.

El paquete declara `versionCode=6`, `versionName=1.0.5`, `minSdkVersion=23` y `targetSdkVersion=34`.

## Árbol relevante

- `app/assets/js/api.js` y `app/assets/js/hitomi.js`: fuentes preexistentes.
- `app/assets/js/anime-api.js` y `app/assets/js/anime-app.js`: cliente y pantallas separadas de Anime.
- `app/java/com/kawaiimanga/app/AnimeBridge.java`: puente nativo asíncrono de Anime.
- `app/java/com/example/animestreaming/`: contrato, siete adaptadores y servicios portados selectivamente.
- `app/libs/`: Jsoup 1.21.2 y Gson 2.13.2.
- `app/assets/licenses/`: avisos y textos de licencias de terceros incluidos en el APK.
- `research/anime-source-audit.md`: rutas verificadas y observaciones de cada proveedor.

La integración se compiló y el APK fue firmado/verificado estáticamente. No había dispositivo Android ni emulador conectado en el entorno, por lo que no se hizo una ejecución real en teléfono ni una prueba de reproducción.
