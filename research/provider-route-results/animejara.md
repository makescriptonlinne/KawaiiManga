# AnimeJara (`animejara`) — verificación de rutas públicas

Comprobación: 6 de diciembre de 2026. Host configurado: `animejara.com`.

## Estado del sitio

La portada del dominio oficial se extrajo con contenido editorial que identifica a AnimeJara y muestra enlaces a **Emisión** (`https://animejara.com/emision`) y **Catálogo** (`https://animejara.com/catalogo`). La misma portada declara que el directorio es abierto y que el sitio no aloja ni transmite medios.[1] Sin embargo, al comprobar el host directamente en el navegador y mediante resolución DNS desde este entorno, `animejara.com` devolvió `net::ERR_NAME_NOT_RESOLVED` y `gaierror(-5, 'No address associated with hostname')`. Las solicitudes directas a `/`, `/catalogo`, `/emision`, `/catalogo?q=naruto`, una ficha indexada, `/robots.txt` y `/sitemap.xml` fallaron antes de obtener respuesta HTTP por ese mismo error DNS. Por ello, el contenido extraído de la portada no prueba que el sitio siga accesible en vivo hoy; puede ser una respuesta de extracción/caché. No se encontró base para sustituir el host por un homónimo o dominio alternativo.

## Rutas y evidencia

Las funciones actuales del adaptador descritas aquí son las del archivo local inspeccionado, no evidencia de que el sitio aún las implemente. “Inferida/no verificable” significa que la ruta aparece en el código heredado o se deduce de él, pero no se observó respuesta pública actual. Método `GET` es el que construye el adaptador Jsoup para las páginas; tampoco fue posible confirmar en vivo el método aceptado por el sitio.

- **catalog** — `GET https://animejara.com/emision`: la portada oficial enlaza este path como Emisión/“Directorio de Hoy”, pero no se obtuvo respuesta actual del endpoint. Estado: *path confirmado como enlace en la portada extraída; operación actual no verificada*. Confianza: **media** para existencia del enlace en esa fuente; **baja** para disponibilidad y estructura actuales.[1]
- **catalog** — `GET https://animejara.com/catalogo`: enlazado directamente en la portada. El cliente Android usa en cambio `https://animejara.com/catalogo?estado=Emision` como catálogo más reciente. La raíz del path está confirmada como enlace, pero ni la variante `estado=Emision` ni sus selectores de tarjetas pudieron comprobarse. Estado de la variante exacta: *inferida/no verificable*. Confianza: **media** para el enlace base; **baja** para el parámetro y parser heredados.[1]
- **search** — `GET https://animejara.com/catalogo?q={consulta}`: la implementación local forma la búsqueda con `q`, pero no se observó formulario, URL resultante ni respuesta pública actual. Estado: *inferida/no verificable*. Confianza: **baja**. La prueba de `?q=naruto` no llegó a HTTP por el fallo DNS.
- **detail** — `GET https://animejara.com/anime/{slug}`; fallback local `GET https://animejara.com/movie/{slug}`: el código espera fichas de anime y películas y parsea títulos, poster, sinopsis, categorías y una variable JS `TEMPORADAS_DATA`. Una búsqueda web devolvió URLs indexadas bajo `/anime/`, pero la página concreta no pudo extraerse y el resultado de búsqueda no se usa como prueba de su HTML o vigencia.[2] Estado de ambas plantillas: *no verificadas hoy*. Confianza: **baja**.
- **episode** — `GET https://animejara.com/episode/{slug}-1x{n}`: es la plantilla codificada por el adaptador. No se confirmó que exista actualmente ni que la ficha publique `TEMPORADAS_DATA` con episodios en ese formato. Estado: *inferida/no verificable*. Confianza: **baja**.
- **servers** — después de la página candidata de episodio, el parser busca `const enlaces = [...]`; para películas busca `const movieLinks = [...]`, visita los destinos allí listados y extrae nombres/valores de `#logo-list > li`. No se verificó ninguna de esas variables ni páginas de destino. Estado: *inferida/no verificable*. No se obtuvo ningún nombre o dominio de servidor de una respuesta pública actual; lista de hosters: **ninguno confirmado**. Confianza: **baja**. No se resolvieron enlaces ni se reprodujeron medios.
- **genres** — el cliente busca enlaces con `tag=` dentro de `GET https://animejara.com/catalogo`, y filtra el catálogo con `GET https://animejara.com/catalogo?tag={género}`. La portada extraída menciona géneros como texto, pero no proporciona evidencia de que el filtro use el parámetro `tag`. Estado: *parámetro/endpoint de género inferidos, no verificables*. Confianza: **baja**.

[1] La fuente primaria con contenido extraído es la portada oficial, `https://animejara.com/`. Su contenido enlaza los dos paths indicados y describe el servicio como un directorio. La evidencia se limita a esa extracción; no equivale a disponibilidad DNS/HTTP actual.

[2] El índice de búsqueda mostró una ficha bajo el dominio oficial: `https://animejara.com/anime/shunkashuutou-daikousha-haru-no-mai`. Al abrir esa URL mediante la herramienta de extracción no se obtuvo contenido; no se toma el snippet del índice como evidencia de la página actual.

## Qué corregir en el adaptador

La fuente pública accesible respalda usar `/emision` como candidato de catálogo reciente y `/catalogo` como entrada al catálogo general. No respalda los parámetros `estado=Emision`, `q`, `tag`, el selector `#anime-results > div.anime-card-wrapper`, las plantillas `/anime/`, `/movie/`, `/episode/` ni los nombres de variables JavaScript de temporadas/enlaces. Por tanto, no es seguro sustituir rutas del código por nuevas rutas inventadas ni certificar como correctos los selectores heredados. La corrección responsable requiere repetir la inspección cuando `animejara.com` vuelva a resolver: seguir los enlaces de navegación del propio sitio, capturar una búsqueda enviada desde su formulario público, abrir una ficha y un episodio públicos, y leer solamente el HTML/JS visible para confirmar rutas y nombres de campos.

Para reducir fragilidad cuando haya acceso, conviene extraer enlaces reales con selectores semánticos y resolver rutas relativas con la URL base; leer JSON embebido con un parser tolerante a espacios y cambios de orden, no expresiones regulares que asuman `const ... = [...]` en una sola forma; recorrer todas las temporadas y deduplicar episodios por identificador; y tolerar poster en `src`, `data-src` o `data-lazy-src`. Para servidores, limitarse a etiquetas y dominios que el HTML público exponga, no seguir ni abrir reproductores y no intentar descifrar tokens, evadir controles o acceder a contenido restringido. Los cambios de URL y el contrato de parámetros deben verificarse con nuevas respuestas públicas antes de modificar el adaptador.

## Referencias

[1]: https://animejara.com/ "Portada oficial de AnimeJara"
[2]: https://animejara.com/anime/shunkashuutou-daikousha-haru-no-mai "Ficha indexada de AnimeJara, sin extracción actual"
