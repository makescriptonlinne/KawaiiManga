# HenaoJara: rutas públicas verificadas

**Comprobación:** 6 de diciembre de 2026. **Proveedor:** `henaojara` — HenaoJara. **Host configurado:** `ww1.henaojara.net`.

El host configurado responde actualmente. Las páginas públicas verificadas permiten documentar catálogo, búsqueda, filtros por género, ficha, episodios y etiquetas de servidores. El HTML conserva la estructura general que espera el adaptador, pero hay dos correcciones funcionales claras: la llamada `latest` del código trae animes **en emisión**, no la sección de **nuevos agregados**, y el filtro por género debe enviar el slug que usa el sitio, no el nombre visible. La página principal también muestra una advertencia PHP en el bloque de episodios nuevos, aunque el resto del contenido responde. [1] [2] [3] [4] [5]

## Rutas comprobadas

| Tipo | URL pública verificada | Método | Estado de la ruta | Confianza |
|---|---|---|---|---|
| `catalog` — inicio/nuevos agregados | `https://ww1.henaojara.net/` | GET | **Confirmada.** La página presenta “Nuevos Animes Agregados” y enlaces de fichas. Observación: el bloque “Episodios nuevos” muestra una advertencia PHP. [1] | Alta |
| `catalog` — listado y filtros | `https://ww1.henaojara.net/animes` | GET | **Confirmada.** Devuelve listado, filtros por género/tipo/estado/orden y paginación `pag`. [2] | Alta |
| `catalog` — animes en emisión | `https://ww1.henaojara.net/animes?estado=en-emision` | GET | **Confirmada.** El listado responde con el filtro de emisión y conserva el parámetro en paginación. Es una ruta válida, pero su semántica no equivale a “nuevos agregados”. [3] | Alta |
| `search` | `https://ww1.henaojara.net/animes?buscar=amatsuki` (plantilla: `/animes?buscar={consulta}`) | GET | **Confirmada.** El formulario público usa GET, acción `./animes` y campo `buscar`; la consulta de muestra devuelve la ficha Amatsuki. [4] | Alta |
| `genres` — listado por género | `https://ww1.henaojara.net/animes?genero=drama` (plantilla: `/animes?genero={slug}`) | GET | **Confirmada.** La ficha/portada enlaza a `genero=drama` y la página devuelve resultados del filtro. Los valores son slugs como `fantasia`, `ciencia-ficcion` y `psicologico`, no necesariamente los rótulos con tildes. [5] [7] | Alta |
| `detail` | `https://ww1.henaojara.net/anime/amatsuki` (plantilla: `/anime/{slug}`) | GET | **Confirmada.** La página contiene título, sinopsis, géneros, tipo y total de episodios. Su HTML público incluye `var eps` con los números de episodio; en navegador se observó la lista del 1 al 13. [6] | Alta |
| `episode` — episodio individual | `https://ww1.henaojara.net/ver/sword-art-online-alicization-war-of-underworld-1` (plantilla observada: `/ver/{slug}-{n}`) | GET | **Confirmada para el ejemplo.** La página enlaza a la ficha padre y a `...-2` como siguiente episodio. El patrón general se infiere de esos enlaces; no se probaron todas las series. [7] | Alta para el ejemplo; media para generalizar |
| `servers` — etiquetas públicas de servidores | La misma página de episodio: `/ver/{slug}-{n}` | GET | **Confirmada.** La respuesta pública muestra nombres de opciones en la página; no se siguieron ni reprodujeron destinos. [7] | Alta para los nombres visibles |
| `servers` — carga adicional declarada por JS | `https://ww1.henaojara.net/hj` | POST | **Documentada en el JS público, sin ejecutar.** La página define `$.post('./hj', o)` para completar `.opt`; el `<base href="https://ww1.henaojara.net/">` hace que `./hj` resuelva a `/hj`. No se envió el POST ni se comprobó su respuesta, porque lleva un valor `data-encrypt` de la página. [7] | Media; ruta y método visibles, funcionamiento sin prueba |

La lista pública mostró estos **nombres**, sin registrar enlaces de reproducción: `filemoon` (dos opciones), `byse`, `lulustream`, `uqload`, `mp4upload` y `mixdrop`. Son etiquetas textuales de esa página de episodio y pueden variar entre episodios. [7]

## Diferencias concretas frente al adaptador local

`henaoLatest()` consulta `/animes?estado=en-emision`, que sí existe, pero produce un catálogo de emisión y no el módulo de recientes que el inicio titula “Nuevos Animes Agregados”. Si “latest” significa altas recientes, conviene consumir el listado visible en `/` y extraer sus enlaces de ficha; si significa emisión, conservar el filtro y nombrar la acción en consecuencia. [1] [3]

`henaoByGenre()` incorpora el texto recibido tal cual en `genero=`. El sitio enlaza slugs normalizados —por ejemplo, `Fantasía` → `fantasia` y `Ciencia Ficción` → `ciencia-ficcion`—, por lo que pasar etiquetas visibles directamente puede producir una URL distinta de la que usa la navegación oficial. Lo más resistente es tomar el valor `genero` del `href` oficial; como alternativa, normalizar a minúsculas, quitar diacríticos y convertir separadores a guiones. [5] [7]

Los selectores locales `#m > section > div > article` para tarjetas y `#l > div.info ...` para campos de ficha coinciden con la estructura examinada en las páginas actuales. El parser de `var eps = [...]` también tiene correspondencia directa con el script público de la ficha. No son contratos estables: deben tener selectores alternativos basados en `article a[href*="/anime/"]`, encabezados, enlaces y atributos semánticos. En las imágenes, admitir tanto `data-src` como `src`, y resolver rutas relativas con la URL/base de la página. [2] [4] [6]

La ficha genera la lista visible de episodios desde los datos `eps`; conviene extraer esos datos con un lector que respete corchetes y cadenas, ordenar los números numéricamente y usar los enlaces renderizados cuando estén disponibles. Para servidores, se pueden presentar solo las etiquetas de texto visibles. El endpoint `/hj` está documentado por el JS, pero esta comprobación no ejecutó su POST ni procesó atributos cifrados, tokens o destinos; no se confirma el formato ni la estabilidad de su respuesta. [6] [7]

## Incidencias y límites

- La página de inicio muestra `Warning: Invalid argument supplied for foreach()` en el bloque de episodios nuevos; la página sigue entregando el resto del catálogo. [1]
- No se observó que el host `ww1.henaojara.net` haya dejado de responder ni se usó un homónimo como reemplazo. [1] [2] [3] [4] [5] [6] [7]
- No se reprodujo ningún medio, no se llamó `/hj`, no se decodificaron atributos `encrypt` ni se recopilaron URLs de reproducción. Los nombres de servidor son únicamente los rótulos expuestos por la página pública. [7]
- Los resultados describen el HTML/JS público observado ese día. Slugs, selectores, nombres de hoster y datos de episodios pueden cambiar; deben tratarse como estructura extraída, no como API estable.

## Referencias

[1]: https://ww1.henaojara.net/ "Inicio oficial de HenaoJara"
[2]: https://ww1.henaojara.net/animes "Catálogo y filtros públicos de HenaoJara"
[3]: https://ww1.henaojara.net/animes?estado=en-emision "Catálogo filtrado por emisión"
[4]: https://ww1.henaojara.net/animes?buscar=amatsuki "Búsqueda pública de Amatsuki"
[5]: https://ww1.henaojara.net/animes?genero=drama "Resultados públicos del género Drama"
[6]: https://ww1.henaojara.net/anime/amatsuki "Ficha pública de Amatsuki"
[7]: https://ww1.henaojara.net/ver/sword-art-online-alicization-war-of-underworld-1 "Episodio público y opciones de servidor visibles"
