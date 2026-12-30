# MonosChinos (`jkanime`): rutas públicas verificadas

**Comprobación:** 6 de diciembre de 2026. **Host configurado:** `https://vww.monoschinos2.net`.

El host exacto responde con marca MonosChinos, enlaces a su catálogo y páginas públicas de anime. No se sustituyó por `monoschinos.net`, `monoschinos.st` ni otro homónimo. El `robots.txt` del mismo host anuncia su sitemap. [1] [9] [10]

## Rutas y estado

| Propósito | Ruta verificada | Método | Estado de evidencia y confianza |
|---|---|---|---|
| `catalog` | `https://vww.monoschinos2.net/animes` | GET | **Confirmada, alta.** Catálogo público con fichas enlazadas, filtros y enlaces de paginación. El catálogo usa `pag` para páginas posteriores. [2] |
| `search` | `https://vww.monoschinos2.net/animes?buscar={consulta}` | GET | **Confirmada, alta.** La consulta `buscar=naruto` respondió con resultados; el formulario visible usa GET y envía a `/animes`. [3] |
| `detail` | `https://vww.monoschinos2.net/anime/{slug}` | GET | **Confirmada, alta para la plantilla.** Una ficha pública presenta título, imagen, descripción, metadatos, géneros y capítulos. [4] |
| `episodes` — listado de capítulos | `https://vww.monoschinos2.net/anime/ajax_pagination` | POST desde la ficha | **Confirmada para la muestra; confianza alta en la mecánica y media al generalizar.** El JavaScript público usa `./ajax_pagination`, que desde `/anime/{slug}` se resuelve en `/anime/ajax_pagination`, con `acc=episodes`, `i`, `u` y `p`. La petición pública de la ficha `koori-no-jouheki` respondió HTTP 200 con HTML y 24 enlaces de capítulo. La forma correcta no es `/ajax_pagination/{id}` ni `/anime/{slug}/ajax_pagination`. [4] [5] |
| `episode` | `https://vww.monoschinos2.net/ver/{slug}-episodio-{n}` | GET | **Confirmada, alta para la forma observada.** La ficha enlaza a episodios con ese patrón y la página individual responde con título, navegación a la ficha/siguiente capítulo y una sección de descargas. [4] [8] |
| `servers` — nombres visibles de hosters | La misma URL pública `GET /ver/{slug}-episodio-{n}` | GET | **Confirmada como página pública; alta para los nombres expuestos en la muestra.** En la respuesta se leen las etiquetas de proveedores junto a enlaces externos. No se siguieron esos enlaces ni se probó reproducción. No confirmé una ruta/API separada que devuelva servidores. [8] |
| `genres` — enumeración del filtro | `https://vww.monoschinos2.net/animes` | GET | **Confirmada, alta.** El catálogo publica las opciones como elementos `li[data-value]` dentro de filtros, con el nombre `genero`; no son necesariamente enlaces `<a href="/genero/...">`. [2] |
| `genre` — listado por género | `https://vww.monoschinos2.net/genero/{slug}` | GET | **Confirmada, alta para el patrón probado.** `/genero/comedia` abre un listado poblado. [6] |
| `genre` — filtro/paginación alternativo | `https://vww.monoschinos2.net/animes?genero={slug}&pag={n}` | GET | **Confirmada para `genero=comedia&pag=1`, confianza media para generalizar.** Esa URL devolvió fichas de comedia; la página de género enlaza el mismo esquema para sus páginas. [6] [7] |

Los patrones con `{slug}`, `{n}` y `{consulta}` describen plantillas deducidas de ejemplos públicos, no garantizan que todos los títulos o números existan. Para `detail`, `episode`, `genre` y la petición de capítulos, la evidencia es una o más muestras concretas; conviene comprobar cada respuesta antes de aceptar los datos.

## Qué hay que corregir en el adaptador local

Inspeccioné `anime-api.js`, `JKanimeService.java` y `JKanimeProvider.java`; no edité ninguno. El dominio base `https://vww.monoschinos2.net` coincide con el sitio público examinado. La búsqueda GET `/animes?buscar=...`, la ficha `/anime/{slug}` y la forma de URL de episodio coinciden en lo esencial con las rutas observadas.

La discrepancia principal está en episodios: `info()` del servicio busca en la ficha una URL `/ajax_pagination/{id}`, exige un token CSRF y espera JSON (`eps`, `paginate_url`, `caps`). El JavaScript público actual documenta una petición POST relativa `./ajax_pagination`; desde la URL `/anime/{slug}` el navegador la resuelve a `/anime/ajax_pagination`. El cuerpo de formulario lleva `acc=episodes`, `i`, `u` y `p`, y la respuesta es HTML de capítulos. La ficha contiene `#dt` con los datos `data-i`, `data-u` y `data-e`; para el ejemplo inspeccionado fueron `7225`, `koori-no-jouheki` y `24`. Así que el parser Android que no ejecuta JavaScript necesita emular esa petición pública observada y parsear sus enlaces HTML, no depender del endpoint/formato JSON antiguo. [4] [5]

La enumeración actual de géneros en `genres()` busca anclas `a[href*='/genero/']` dentro de `/animes`. El DOM de catálogo muestra en cambio un filtro cuyos valores son `li[data-value]` bajo `[data-name="genero"]`; por ese selector, el método local probablemente devolverá cero géneros. Para filtrar, el sitio también publica rutas `/genero/{slug}` y el query `/animes?genero=...&pag=...`. [2] [6] [7]

Los selectores de sinopsis del servicio (`p.text-sm.text-gray-400`, `.synopsis`, `.textComplete`) no coinciden con la muestra actual, donde la sinopsis aparece en un `<p>` sin clase. El título sí aparece en un `<h1>` y el póster en una imagen `img.lazy` con `data-src` y `src`. Hacer la extracción por contexto semántico y atributos, con alternativas, evitaría perder descripción o portada por cambios menores de clases. [4]

Por último, `latest()` lee `/animes`, que es el catálogo general; la portada `/` presenta los últimos capítulos como enlaces `/ver/...`. Si la interfaz pretende mostrar episodios recién añadidos, la lista actual no corresponde a ese significado. Si pretende mostrar animes del catálogo, mantener `/animes` es apropiado, pero debe etiquetarse como catálogo en vez de “últimos episodios”. [1] [2]

## Hoster visibles

En la página pública de episodio inspeccionada se mostraron estos nombres y dominios. Se anotan solo rótulos y dominios, sin URL de reproducción: **Bysesukior** (`bysesukior.com`), **Doodstream** (`doodstream.com`), **Dhcplay** (`dhcplay.com`), **Voe** (`voe.sx`), **Veev** (`veev.to`), **Mixdrop** (`mixdrop.ag`) y **Mp4upload** (`mp4upload.com`). Son los enlaces/etiquetas visibles para esa muestra de capítulo, no una lista exhaustiva ni estable para todo el catálogo. La página de otro episodio inspeccionado expuso etiquetas distintas, de modo que el conjunto parece variable por episodio. [8]

## Recomendaciones para un parser resistente

- Mantener el host exacto observado y no cambiarlo a dominios homónimos. Construir las URLs desde enlaces devueltos por el propio sitio cuando existan, normalizando relativas con la URL base real.
- Extraer tarjetas por enlaces internos `/anime/` y después localizar título, imagen y tipo dentro de cada tarjeta. Normalizar títulos sin asumir una única clase CSS y usar `data-src`/`src` para imágenes diferidas.
- Para búsqueda, codificar la consulta como parámetro GET `buscar`; verificar que el resultado contenga fichas y no solo una página de error o vacía.
- Para episodios, leer `data-i`, `data-u` y `data-e` del contenedor de capítulos; enviar la petición POST que documenta el JS público y parsear enlaces `/ver/` del HTML. Comprobar código HTTP, contenido y cantidad antes de sustituir una respuesta válida por una lista vacía.
- Enumerar géneros desde `li[data-value]`/`data-name="genero"`, preservando por separado etiqueta y slug; comprobar que el slug continúe produciendo resultados. Los enlaces de género pueden ofrecer una segunda fuente de descubrimiento.
- En la ficha, recorrer links internos de episodio, ordenar por número interpretado y deduplicar; no exigir que todos los nombres sigan una única variante de “episodio/capítulo”.
- Para la lista de servidores, limitarse a etiquetas/dominos que estén visibles en la página pública del episodio. La interfaz de sitio contiene lógica JavaScript adicional de opciones de reproductor, pero no hace falta para documentar los hosters visibles y no se verificó ni se siguió su flujo.

## Límites

La verificación fue de lectura de páginas públicas y del JavaScript de primera parte del sitio. No abrí destinos de terceros, no reproduje medios, no intenté eludir autenticación/DRM ni resolver valores ocultos/tokens. La extracción pública tipo `fetch` no siempre reflejó contenido cargado en navegador (por ejemplo, el listado de capítulos y el género); en esos casos confirmé el DOM en el navegador y, para capítulos, probé solo la petición pública de lista documentada por el propio JS. No se probó compatibilidad con todos los slugs, paginaciones, variantes de anime ni fallos intermitentes.

## Referencias

[1]: https://vww.monoschinos2.net/ "Portada de MonosChinos"
[2]: https://vww.monoschinos2.net/animes "Catálogo público de MonosChinos"
[3]: https://vww.monoschinos2.net/animes?buscar=naruto "Búsqueda pública por buscar"
[4]: https://vww.monoschinos2.net/anime/koori-no-jouheki "Ficha pública de Koori no Jouheki"
[5]: https://vww.monoschinos2.net/cdn/index.js?v=1796548483 "JavaScript público de MonosChinos"
[6]: https://vww.monoschinos2.net/genero/comedia "Listado público del género Comedia"
[7]: https://vww.monoschinos2.net/animes?genero=comedia&pag=1 "Filtro de catálogo por género"
[8]: https://vww.monoschinos2.net/ver/koori-no-jouheki-episodio-1 "Página pública del episodio 1 de Koori no Jouheki"
[9]: https://vww.monoschinos2.net/robots.txt "robots.txt del host indicado"
[10]: https://vww.monoschinos2.net/sitemap.xml "Sitemap público anunciado por MonosChinos"
