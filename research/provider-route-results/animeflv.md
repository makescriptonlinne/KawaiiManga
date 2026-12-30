# AnimeFLV (`animeflv`): rutas públicas comprobadas

**Host configurado:** `www4.animeflv.net`  
**Comprobación:** 6 de diciembre de 2026.  
**Archivos locales inspeccionados, sin cambios:** `app/assets/js/anime-api.js` y `app/java/com/example/animestreaming/AnimeFlvProvider.java`.

## Conclusión para el adaptador

El host configurado responde hoy a la extracción pública de la portada, el catálogo, un filtro por género y páginas de ficha. No hace falta cambiarlo por otro dominio: los resultados que sugieren `animeflv.at`, `animeflv.or.at` o sitios con nombre parecido no demuestran que sean el mismo proveedor, por lo que no se usaron. La portada devuelve episodios recientes y animes agregados; `/browse` muestra el directorio y parámetros de filtro; las fichas observadas están bajo `/anime/{slug}`. [1] [2] [3] [4] [5]

La búsqueda y los episodios/servidores no quedaron verificados. Las solicitudes de búsqueda `GET /browse?q=...` y una URL candidata de episodio terminaron en “No markdown content extracted” con cero caracteres; esto no demuestra un 404 ni permite afirmar que la ruta esté rota en todos los clientes. La navegación de navegador a la portada también falló con `net::ERR_HTTP_RESPONSE_CODE_FAILURE`, aunque el extractor `fetch` sí obtuvo su contenido. No se encontró una API oficial documentada, ni JS/JSON público extraíble que confirme endpoints de búsqueda, episodios o servidores. [6] [7] [8]

| Propósito | Ruta observada o candidata | Método | Estado y confianza |
|---|---|---|---|
| Catálogo de episodios recientes (`latest`) | `https://www4.animeflv.net/` | GET | **Confirmada**, alta: la página pública muestra “Últimos episodios”. [1] |
| Catálogo/directorio | `https://www4.animeflv.net/browse` | GET | **Confirmada**, alta: devuelve “Lista completa de Animes”, filtros y paginación. [2] |
| Géneros y catálogo filtrado | `https://www4.animeflv.net/browse?genre=accion` (plantilla observada: `?genre={slug}`) | GET | **Confirmada para `accion`**, alta para esa forma de filtro; la generalización a cualquier slug debe validarse y codificarse desde los enlaces visibles. [3] |
| Búsqueda | `https://www4.animeflv.net/browse?q={consulta}` | GET | **Solo inferida/no confirmada**: se probaron `q=naruto` y `q=one%20piece`, sin contenido extraíble. No fijar esta ruta como contrato confirmado. [6] |
| Ficha de anime | `https://www4.animeflv.net/anime/{slug}` | GET | **Confirmada**, alta: respondieron las fichas de `dandelion` y `hokuto-no-ken-fist-of-the-north-star`, con título, sinopsis, tipo y enlaces de género. [4] [5] |
| Episodio | No hay plantilla pública confirmada. Candidato ensayado: `https://www4.animeflv.net/ver/hokuto-no-ken-fist-of-the-north-star-14` | GET | **No confirmado**, confianza baja: el candidato no produjo contenido extraíble. No tratarlo como endpoint verificado ni deducir un formato alternativo. [7] |
| Lista de servidores | No se estableció una ruta pública independiente. Se ensayó la misma página candidata de episodio anterior. | GET | **No confirmada**, confianza baja: no se obtuvo HTML/texto público de una página de episodio ni nombres de hosters. [7] |

## Qué corrigen estos datos en el proveedor local

`anime-api.js` despacha las acciones `latest`, `search`, `info`, `servers`, `genres` y `genre`; `AnimeFlvProvider.java` delega esas operaciones a `AdditionalProviderService`. Ninguno de los dos archivos inspeccionados contiene una ruta HTTP ni el parser: por sí solos no muestran qué endpoint intenta usar actualmente esa implementación.

Para una corrección basada solo en lo probado, `latest` puede leer la portada; el directorio y la lista de géneros deben basarse en `/browse` y los enlaces de género visibles; `info` puede basarse en enlaces de fichas `/anime/{slug}`. No hay evidencia suficiente para reemplazar ahora la ruta de `search`, `servers` o episodios por una URL inventada. En particular, `genre` en el código local debe distinguir entre obtener el vocabulario desde el directorio y pedir un catálogo filtrado con el parámetro público observado; ambos no son rutas independientes demostradas.

## Recomendaciones de parsing y límites

- Para cada anime, extraer el `href` real del enlace del sitio y resolverlo contra `https://www4.animeflv.net/`; no construir slugs desde títulos traducidos ni normalizarlos asumiendo reglas no observadas.
- Leer el formulario de búsqueda del DOM del host antes de implementar `search`: usar exactamente `action`, `method` y `name` del campo que entregue la página y volver a comprobar una búsqueda real. Las dos pruebas con `q` no son evidencia positiva de la ruta.
- Para el directorio, tratar filtros y paginación como enlaces del HTML. Se observó `genre=accion`; el listado contiene géneros, años, formatos, estado y orden, pero no se verificó cada parámetro individual ni todos los valores posibles. [2] [3]
- Preferir selectores estructurales y enlaces relativos del HTML sobre posiciones de elementos o expresiones rígidas de slug. Aceptar cambios de espacios, entidades, contenido opcional y orden de filas; limitarse a campos visibles y comprobar cada ficha antes de cachearla.
- Mantener episodios y servidores como no disponibles hasta verificar una página de episodio pública y sus etiquetas no multimedia. Si el sitio cambia o bloquea la extracción, devolver una lista vacía con un error diagnóstico en lugar de derivar una ruta o servidor de reproductor.
- No se solicitaron ni siguieron enlaces de reproducción, no se inspeccionaron tokens privados y no se intentó eludir autenticación, DRM o controles de acceso. `server_hosts` queda vacío: ninguna respuesta legible mostró nombres de hosters/servidores.

## Referencias

[1]: https://www4.animeflv.net/ "AnimeFLV - portada y últimos episodios"
[2]: https://www4.animeflv.net/browse "AnimeFLV - directorio público"
[3]: https://www4.animeflv.net/browse?genre=accion "AnimeFLV - directorio filtrado por género"
[4]: https://www4.animeflv.net/anime/dandelion "AnimeFLV - ficha pública de Dandelion"
[5]: https://www4.animeflv.net/anime/hokuto-no-ken-fist-of-the-north-star "AnimeFLV - ficha pública de Hokuto no Ken"
[6]: https://www4.animeflv.net/browse?q=naruto "AnimeFLV - intento de búsqueda GET sin contenido extraíble"
[7]: https://www4.animeflv.net/ver/hokuto-no-ken-fist-of-the-north-star-14 "AnimeFLV - candidato de episodio sin contenido extraíble"
[8]: https://www4.animeflv.net/robots.txt "AnimeFLV - robots.txt público"
