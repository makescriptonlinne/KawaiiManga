# KawaiiManga — cambios

## 1.0.45 — Catálogo renovado y novedades claras

- La pantalla de actualización convierte las notas en una lista limpia: ya no muestra Markdown crudo ni el enlace técnico «Full Changelog».
- El catálogo estrena una cabecera editorial, filtros con estados accesibles, estado de carga/resultados y tarjetas con jerarquía visual más clara.
- Puedes elegir entre portadas compactas de tres columnas o portadas grandes de dos columnas; la elección se guarda y se puede cambiar también en Ajustes.
- El diálogo de actualización permite recorrer todo el contenido con un solo desplazamiento, enfoca su título y limita el tabulado al propio diálogo.
- Las animaciones de tarjetas son sutiles y respetan el ajuste de movimiento reducido. Se mantienen las fuentes, filtros, paginación y navegación existentes.

## 1.0.44 — Renovación visual

- Nueva identidad editorial cálida y tres ambientes persistentes: Lectura clara, Noche tinta y Ciruela.
- Ajustes visuales ampliados con seis colores de acento, control para ocultar las mascotas de Inicio y opción independiente para pausar su movimiento.
- Inicio incorpora arte ligero y animaciones ambientales de Megumin y la acompañante de cabello azul ya presente en la app.
- Se conservan las preferencias de movimiento reducido, navegación, lector, proveedores y descarga; las ilustraciones usan WebP optimizado.

## 1.0.43

- Rediseño visual más sobrio y editorial, con transiciones del lector más ligeras y ajustes de accesibilidad.
- Las actualizaciones obligatorias ahora ocupan toda la pantalla, muestran las notas y bloquean la app; descargar requiere un toque y Android sigue pidiendo confirmar la instalación.
- MangaDex pagina listas largas de capítulos, conserva resultados parciales con aviso y valida las respuestas del servidor de páginas.
- Refuerzo de proveedores: lectura Hentai2Read limitada al capítulo elegido, navegación E-Hentai validada, cachés acotadas y reintentos/rangos más robustos en Hitomi.

## 1.0.42

- El lector offline abre ahora los metadatos de un capítulo directamente, sin escanear toda la biblioteca de descargas antes de mostrar sus páginas.
- La búsqueda combinada mantiene un cursor independiente por proveedor y reintenta la página que falló, evitando saltarse resultados al paginar.
- El aviso de actualización explica que el APK se descarga y verifica antes de abrir el instalador; Android seguirá pidiendo confirmación.
- Actions valida la decodificación del secreto y la huella del certificado antes de compilar o reemplazar una APK publicada.

## 1.0.41

- Se activa la primera actualización distribuida por GitHub Releases; el aviso incluye el changelog, verifica SHA-256 y entrega la instalación al sistema Android.
- El proceso de publicación automatizada usa Android SDK 36 y conserva la firma de la aplicación mediante un secreto de GitHub Actions.

## 1.0.40

- Se añadió MangaUpdates como fuente de búsqueda y metadatos, con géneros, títulos alternativos y atribución a la ficha original. MangaUpdates no proporciona capítulos para el lector.
- Se integró Rule34 en Anime con búsqueda por etiquetas, catálogo, fichas y paginación, separado del anime general y protegido por el ajuste de contenido adulto.
- Se agregó el comprobador de releases de GitHub: anuncia versiones nuevas con sus notas, verifica SHA-256 del APK y abre el instalador oficial de Android. La instalación siempre requiere confirmación del usuario.
- Se corrigió el estado de error de «Cargar más» para conservar resultados y permitir reintentar.
- Se añadieron pruebas de integraciones y estilos para credenciales temporales de Rule34.
