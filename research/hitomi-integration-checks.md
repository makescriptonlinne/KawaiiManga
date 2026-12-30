# Comprobaciones de HitomiLA para la integración KawaiiManga

Verificado el 6 de diciembre de 2026 desde el entorno de build. Se usaron peticiones de lectura con `Range`; no se descargaron galerías completas.

## Rutas y formatos

- El JavaScript oficial de búsqueda usa solicitudes binarias `Range` con `responseType=arraybuffer`, decodifica nodos B-tree de índice en big-endian y accede al índice/datos de galerías bajo `https://ltn.gold-usergeneratedcontent.net/galleriesindex/`. Fuente primaria: [Hitomi search.js](https://ltn.gold-usergeneratedcontent.net/search.js).
- La versión actual de índice respondió `1796539884` en `https://ltn.gold-usergeneratedcontent.net/galleriesindex/version`. `galleries.1796539884.index` aceptó rangos de 464 bytes; su tamaño observado fue 2,035,474,624 bytes. `galleries.1796539884.data` aceptó rangos parciales; tamaño observado 2,682,814,464 bytes.
- La clave para `one` dio un resultado de índice `(offset=2077758832, length=268688)`; el bloque anuncia 67,171 IDs. Solo se pidieron el contador y 12 IDs por rango; entre ellos estaba el ID 4,382,666. Esto confirma que la búsqueda debe leer porciones, no descargar el fichero completo.
- `index-all.nozomi`, `popular/today-all.nozomi` y `type/doujinshi-all.nozomi` respondieron HTTP 206 a `Range: bytes=0-95`, con 24 IDs big-endian en cada muestra. El formato Nozomi también está descrito por `search.js` oficial.
- `galleries/4382665.js` respondió HTTP 200 como JavaScript `var galleryinfo = {...}`; la muestra devolvió título y 9 archivos. `gg.js` respondió HTTP 200 e incluye prefijo temporal `b` y función `gg.m(bucket)`. Fuentes primarias: [metadatos de galería](https://ltn.gold-usergeneratedcontent.net/galleries/4382665.js) y [gg.js](https://ltn.gold-usergeneratedcontent.net/gg.js).

## Regla CDN observada

La lógica actual de `gg.js` inicializa `o = 1` y las ramas `case` asignan `o = 0`; por tanto, `gg.m(bucket)` es 0 para los buckets enumerados y 1 para los demás. Esto es la inversión de una interpretación anterior: no se debe trasladar sin revisión el mapa de subdominio del proveedor Java de otro proyecto.

En la muestra de galería 4,382,665, el hash inicial fue `216caadd9c9f330b55b9c7ed056d2260a525e7c76806cbfdbc575f0e0760ffb5`, bucket 1531. El prefijo de la muestra actual fue `1796540402/`. La URL calculada en `w2.gold-usergeneratedcontent.net/1796540402/1531/{hash}.webp` respondió HTTP 200 `image/webp` (339,828 bytes); la variante `w1` respondió HTTP 404. El bucket 1531 no figuró entre los `case` de esa copia de `gg.js`, por lo que el default `m=1` elige `w2`. Para miniaturas, `gg.js` usa `atn` cuando m=0 y `btn` cuando m=1.

Las solicitudes directas previas confirmaron que Hitomi puede requerir `Referer: https://hitomi.la/` para imágenes. En KawaiiManga se debe establecer ese Referer en `WebViewClient.shouldInterceptRequest` para el dominio `gold-usergeneratedcontent.net`; no basta con URLs correctas ni con `referrerpolicy=no-referrer`.

## Archivo de proyecto recibido

El segundo ZIP enviado por el usuario se descargó íntegro, SHA-256 `7084e740da481bc2186b2524d1c8269f5f0a9d31dd91efda7845bc82fcf744c4`, tamaño 26,260,286 bytes. Incluye `manga_app/app/java/com/kawaiimanga/app/MainActivity.java`, `app/assets/js/api.js`, `app/assets/js/app.js`, `app/AndroidManifest.xml`, `build.sh`, README y pruebas. No incluye la clave de firma.

## Referencia de búsqueda externa

La auditoría previa del proyecto indicaba que Hitomi no se integró entonces por el contenido adulto y por no tener imagen validada; el código actual y los rangos/CDN se han vuelto a validar en directo para esta implementación. La guía oficial del sitio no constituye una API REST documentada; estos endpoints son los que usa su propio `search.js`.

## Detalles adicionales usados por el adaptador

- El `decode_node` vigente en `search.js` lee claves de tamaño dinámico, luego pares `(offset uint64, length int32)` y un arreglo fijo de `B+1` direcciones hijas. El recorrido real mostró `B=16`: los nodos tienen hasta 16 claves y 17 punteros hijos. En el nodo raíz de 464 bytes había 15 claves/entradas, 17 punteros y 20 bytes de relleno; un nodo interno posterior tenía 16 claves/entradas y ocupaba los 464 bytes con 17 punteros. El parser debe leer exactamente 17 direcciones y no interpretar el relleno variable como punteros adicionales.
- En la muestra actual, `gg.js` define el prefijo como propiedad del objeto, `b: '1796540402/'`, y no como asignación `b = ...`. El parser cubre ambas formas. Fuente primaria: [gg.js](https://ltn.gold-usergeneratedcontent.net/gg.js).
- La primera ruta `.jpg` de la muestra respondió HTTP 404; la misma ruta con `.webp` respondió HTTP 200 y `image/webp`. El adaptador utiliza WebP, como la referencia Java previa. El CDN también devuelve HTTP 404 a la miniatura `.webp` sin `Referer`, pero HTTP 200 `image/webp` al enviar `Referer: https://hitomi.la/`; el interceptor Java añade esa cabecera a las solicitudes de imágenes. La prueba de la ficha/lector para el ID 4,382,665 devolvió nueve páginas y verificó la primera imagen 200.
- El buscador oficial usa SHA-256 para la clave B-tree de la consulta y reemplaza `_` por espacio. La prueba local encontró `one` a profundidad 6 con `(offset=2077758832, length=268688)`; esa entrada contiene 67,171 IDs. Fuente primaria: [search.js](https://ltn.gold-usergeneratedcontent.net/search.js).
