# JK2Anime (`jk2anime`) — verificación de rutas públicas

Consulta: 6 de diciembre de 2026. Host solicitado: `https://jkanime.net/`. No se sustituyó por dominios homónimos.

## Resultado de la inspección local

`anime-api.js` registra el proveedor `jk2anime` con base `https://jkanime.net` y expone las acciones `latest`, `search`, `info`, `servers`, `genres` y `genre`; el puente pasa estas acciones a Android. `JK2AnimeProvider.java` delega a `AdditionalProviderService.jk2Latest`, `jk2Search`, `jk2Info`, `jk2Servers`, `jk2Genres` y `jk2ByGenre`. Esos dos archivos no contienen las rutas web ni los parsers efectivos de dichas funciones. No los edité. Por tanto, la corrección concreta sustentada aquí es alinear el delegado con las páginas HTML que siguen siendo públicas; no puedo atribuir el fallo a una constante específica dentro de `AdditionalProviderService`, que no estaba entre los adjuntos.

## Rutas observadas

| Tipo | URL pública | Método | Estado de verificación | Confianza |
|---|---|---|---|---|
| `catalog` | `https://jkanime.net/` | GET | Confirmada: la página raíz muestra series, episodios recientes y enlaces de ficha/episodio. Es la mejor base pública observada para el catálogo de portada/recientes; no demuestra que exista un endpoint JSON de catálogo. [1] | Alta para la raíz; media para interpretarla como “últimos añadidos” en todas las secciones. |
| `search` | `https://jkanime.net/buscar/{consulta}/` | GET | Confirmada para el ejemplo `/buscar/tokyo/`, que devuelve “Resultados del busqueda: tokyo” y títulos coincidentes. No encontré respaldo para una API JSON ni para enviar `{q: ...}` a una ruta API. [2] | Alta para el ejemplo; media-alta para el patrón con otros términos. |
| `detail` | `https://jkanime.net/{slug}/` | GET | Confirmada para las fichas enlazadas por el propio catálogo, por ejemplo `/tokyo-revengers-santen-sensou-hen/` y `/dragon-ball-super-beerus/`. Las fichas presentan título y enlace a capítulos; el HTML extraído no expuso todos los metadatos que la interfaz Android pudiera querer. [1] [3] | Alta para las fichas ejemplo; media para generalizar a todo `slug`. |
| `episode` | `https://jkanime.net/{slug}/{numero}/` | GET | Confirmada para `/tokyo-revengers-santen-sensou-hen/8/`; la ficha enlaza capítulos con URLs consecutivas del mismo patrón. [3] [4] | Alta para el ejemplo y su navegación; media-alta para generalizar. |
| `servers` | No se observó ruta separada: extraer de `https://jkanime.net/{slug}/{numero}/` | GET de la página del episodio | La respuesta pública del episodio incluye un control/etiqueta de reproductor y una lista de opciones de servidor. No se observó ni se debe inventar una URL de servidor/API. [4] | Alta en que la página del episodio es la fuente visible; media para el conjunto, porque las extracciones HTTP y de navegador no coincidieron en la lista mostrada. |
| `genres` | `https://jkanime.net/genero/{slug}/` | GET | Confirmada solo para `/genero/romance/`, que muestra la categoría y paginación `?p=2`, etc. La forma genérica por slug se infiere de ese ejemplo. El índice general de géneros no quedó confirmado. [5] | Alta para Romance y su paginación; media-baja para el patrón arbitrario y baja para una lista exhaustiva de géneros. |

### Servidores visibles

En la extracción de navegador de la página de episodio aparecen las etiquetas **Desu, Magi, Mega, Streamwish, Vidhide, VOE, Filemoon, Mixdrop, Mp4upload, Streamtape y Doodstream**. La extracción HTTP de esa misma URL presentó “Desu Magi” como reproductor. Se registran únicamente esos nombres, no enlaces a reproducción ni hosts de medios. La discrepancia impide afirmar que todas las opciones aparezcan siempre o en el mismo orden. [4]

## Errores y límites de la comprobación

- El extractor web logró leer las páginas anteriores, pero la navegación interactiva del navegador mostró un desafío de seguridad de Cloudflare (“Just a moment…”). Una solicitud HTTP básica desde el entorno también recibió **403** en la raíz. No intenté resolver el desafío ni eludirlo.
- `https://jkanime.net/generos/` no produjo contenido extraíble. No doy por válida esa ruta ni infiero un índice. [6]
- `/directorio` respondió, pero el contenido extraído solo ofreció solicitar un anime; no es evidencia de un catálogo completo ni una ruta alternativa de géneros. [7]
- La búsqueda literal `/buscar/$` respondió con “Resultados del busqueda: $” y un resultado no pertinente. Esa ruta de marcador no sirve como plantilla del adaptador; el ejemplo con consulta real `/buscar/tokyo/` sí funcionó. [8]
- No se validó un contrato JS/JSON público del propio sitio para estas funciones. No se recomienda implementar ni conservar endpoints de API supuestos. La verificación demuestra rutas de páginas HTML GET, no un servicio estable o autorizado de reproducción.
- Solo se inspeccionaron y leyeron los dos adjuntos indicados; no se ejecutaron ni modificaron. No se abrió ni reprodujo ningún medio, no se intentó resolver autenticación/tokens y no se accedió a contenido de pago.

## Recomendación de adaptación

Tratar estas rutas como páginas HTML públicas, no como API JSON. Construir URLs solo a partir de enlaces realmente encontrados en la página: `href` de fichas desde portada/búsqueda; enlaces de capítulos desde ficha; y `href` de paginación desde la página de género. Para búsqueda, interpolar la consulta con codificación de URL y normalizar barras finales, pero validar el resultado en vez de asumir un selector único.

Usar parsers DOM tolerantes: localizar enlaces mediante su destino y contexto textual, y metadatos mediante etiquetas o encabezados visibles, no por posiciones absolutas, clases minificadas o índices de lista. Para servidores, leer solo las etiquetas del selector en la página del episodio y conservar nombre visible; validar cada nombre contra el DOM vigente. No seguir URLs de medios. Hacer que ausencia de secciones, desafío HTTP, HTML vacío o cambio de estructura produzcan un error recuperable y no una lista vacía presentada como dato correcto.

La categoría Romance se confirma como página de género; no hay evidencia suficiente para implementar una extracción exhaustiva de `genres()` mediante un supuesto endpoint. Si la interfaz exige todos los géneros, obtenerlos solo de vínculos públicos efectivamente encontrados en las páginas o dejar la función marcada como no disponible hasta verificar el índice.

## Referencias

[1]: https://jkanime.net/ "JKAnime — página raíz y catálogo visible"
[2]: https://jkanime.net/buscar/tokyo/ "JKAnime — resultados de búsqueda para Tokyo"
[3]: https://jkanime.net/tokyo-revengers-santen-sensou-hen/ "JKAnime — ficha y lista de capítulos de Tokyo Revengers: Santen Sensou-hen"
[4]: https://jkanime.net/tokyo-revengers-santen-sensou-hen/8/ "JKAnime — episodio 8 y opciones de servidor visibles"
[5]: https://jkanime.net/genero/romance/ "JKAnime — género Romance y paginación"
[6]: https://jkanime.net/generos/ "JKAnime — prueba del posible índice plural de géneros"
[7]: https://jkanime.net/directorio "JKAnime — página titulada Directorio"
[8]: https://jkanime.net/buscar/$ "JKAnime — búsqueda con marcador literal, no patrón confirmado"
