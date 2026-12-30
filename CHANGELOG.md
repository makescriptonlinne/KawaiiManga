# KawaiiManga — cambios

## 1.0.41

- Se activa la primera actualización distribuida por GitHub Releases; el aviso incluye el changelog, verifica SHA-256 y entrega la instalación al sistema Android.
- El proceso de publicación automatizada usa Android SDK 36 y conserva la firma de la aplicación mediante un secreto de GitHub Actions.

## 1.0.40

- Se añadió MangaUpdates como fuente de búsqueda y metadatos, con géneros, títulos alternativos y atribución a la ficha original. MangaUpdates no proporciona capítulos para el lector.
- Se integró Rule34 en Anime con búsqueda por etiquetas, catálogo, fichas y paginación, separado del anime general y protegido por el ajuste de contenido adulto.
- Se agregó el comprobador de releases de GitHub: anuncia versiones nuevas con sus notas, verifica SHA-256 del APK y abre el instalador oficial de Android. La instalación siempre requiere confirmación del usuario.
- Se corrigió el estado de error de «Cargar más» para conservar resultados y permitir reintentar.
- Se añadieron pruebas de integraciones y estilos para credenciales temporales de Rule34.
