# Comprobación pública reciente de Hentai2Read

Fecha de consulta: 27 de diciembre de 2026.

URL consultada: https://hentai2read.com/search?q=test

La extracción pública devolvió una página de resultados con el encabezado “Results for test” y “59 results”, además de tarjetas descriptivas. No devolvió enlaces numerados de paginación ni URL de continuación en el texto extraído. La comprobación no confirma el formato de paginación real del sitio.

Contraste con el cliente móvil: `searchUrl` de Hentai2Read acepta `q` pero ignora el argumento `page`; `browseUrl` devuelve `/browse` sin cambiar de página cuando no se aplica un género. Para categorías, el adaptador construye rutas observadas del patrón `/category/.../page-N`. Por tanto, el cliente no puede avanzar en las búsquedas ni en browse general con su estado actual, aunque la consulta pública haya listado resultados.
