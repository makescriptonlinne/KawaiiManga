# Evaluación del candidato: LeerManhwas

**Veredicto: no viable para integrar ahora como proveedor de catálogo y lector de imágenes.** Sí es técnicamente viable extraer metadatos de páginas públicas mediante scraping convencional, pero no encontré una API pública documentada, no hay autorización visible para reutilizar catálogo u obras y no verifiqué la entrega anónima de páginas de lectura/imágenes. Sin autorización y un canal técnico respaldado por el operador, no debe implementarse como fuente integrada. Un uso limitado a catálogo propio con enlaces externos podría reconsiderarse tras permiso escrito.

## Evidencia técnica

El dominio canónico observado es `https://leermanhwas.com/`: HTTP redirige a HTTPS y `www.leermanhwas.com` redirige al host sin `www`. La portada y la ficha de una serie respondieron con HTTP 200; las respuestas identifican Cloudflare. La ficha pública `/manhwa/{slug}/` contiene título, alias, autores, artistas, géneros, tipo, estado, sinopsis y enlaces a capítulos. La portada ofrece capítulos recientes y paginación, lo que permite modelar un adaptador de catálogo/browse a partir de HTML si el sitio lo permite. [1] [2] [3]

Hay un formulario rotulado “Buscar…”, y probé `/?s=solo+leveling`; la página extraída mostró la lista de últimos capítulos, sin confirmar que los resultados estuvieran filtrados por el término. Por tanto, el patrón de URL es observable, pero la búsqueda no queda validada como funcional para un adaptador. La ficha observada enlaza capítulos en `/manhwa/{slug}/capitulo-{n}/`. Un HEAD anónimo a una ruta de capítulo de una serie no explícita respondió HTTP 200; no abrí la página, no pedí recursos de imagen y no verifiqué ni el contenido del lector ni que las imágenes se entreguen sin autenticación. [1] [3] [4]

No hallé documentación de API. `robots.txt` declara `Disallow: /api/`; además, una comprobación de cabeceras a `/api/` y `/wp-json/` devolvió 404. Esto no demuestra que no existan endpoints internos, pero sí que no pude verificar una interfaz pública soportada y que no se debe tratar `/api/` como ruta autorizada de integración. El HTML público podría permitir scraping frágil, sujeto a cambios de plantillas, nombres de rutas y medidas de protección. [2]

## Permiso, estabilidad y condiciones

Los términos publicados hacen vinculante su aceptación, permiten al sitio modificar cualquier aspecto y señalan que los términos pueden cambiar; no encontré una licencia de API, permiso de scraping ni permiso para redistribuir o retransmitir obras. El aviso 18 USC 2257 dice que los operadores no son los productores primarios del contenido visual. Una página accesible o una API, aunque apareciera, no concedería por sí sola derechos sobre las obras. [5] [6]

Para reconsiderarlo: obtener autorización escrita del operador y de los titulares pertinentes que cubra catalogación, visualización en WebView y entrega/incrustación de imágenes; solicitar API o especificación y límites de uso; confirmar por escrito si se permite indexación automatizada; y probar en un entorno autorizado las páginas del lector e imágenes, sin eludir login, CAPTCHA, Cloudflare, paywall ni límites. Hasta completar esos pasos, la integración de lectura/imágenes no es viable. Las imágenes y el acceso anónimo al lector quedan **no verificados**, de acuerdo con el límite de no inspeccionar contenido sexual explícito.

## Referencias

[1]: https://leermanhwas.com/ "LeerManhwas, portada y navegación"
[2]: https://leermanhwas.com/robots.txt "LeerManhwas, robots.txt"
[3]: https://leermanhwas.com/?s=solo+leveling "LeerManhwas, prueba de búsqueda"
[4]: https://leermanhwas.com/manhwa/solo-leveling-ragnarok/ "LeerManhwas, ficha pública de serie"
[5]: https://leermanhwas.com/terminos-y-condiciones/ "LeerManhwas, términos y condiciones"
[6]: https://leermanhwas.com/18-usc-2257/ "LeerManhwas, aviso 18 USC 2257"
[7]: https://www.leermanhwas.com/ "Variante www, redirige al dominio canónico"
[8]: http://leermanhwas.com/ "Variante HTTP, redirige a HTTPS"
