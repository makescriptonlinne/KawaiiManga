# Regresión específica de LeerManhwas

Esta cobertura corresponde exclusivamente al adaptador opcional `leermanhwas` (+18). No modifica ni evalúa los demás proveedores.

## Prueba repetible

Desde la raíz del proyecto:

```bash
node --check app/assets/js/leermanhwas.js
python3 test/leermanhwas_regression.py
```

El test corre en Chromium con `API.net.getText` simulado y fixtures locales. Cubre búsqueda acentuada y paginación, reintento tras error de transporte, no reintento para HTTP 403, respuesta vacía válida frente a HTML inesperado (con una sola revalidación que evita reutilizar la clave local de caché), lectura de ficha/capítulos, orden y deduplicación, fallback únicamente a una URL alternativa publicada en `srcset`, capítulo vacío, y rechazo de rutas y hosts ajenos al sitio/CDN autorizado.

## Verificación pública puntual

El 27-12-2026 se obtuvo HTML público de `https://leermanhwas.com/search/?s=solo`, `https://leermanhwas.com/manhwa/2020/` y `https://leermanhwas.com/manhwa/2020/capitulo-16/`, y se pasó por el parser en Chromium con el transporte sustituido por esas respuestas. El resultado observado fue 24 fichas de búsqueda, 64 capítulos de la ficha y 15 imágenes, de `001.webp` a `015.webp`, en `cdn01.leermanhwas.com/online/`.

La estructura observada confirma búsqueda GET con `s`, paginación HTML, lista `ul.chapter-list` y páginas bajo `/online/`. Esta prueba puntual no garantiza que el sitio no cambie después ni valida la descarga de cada imagen desde todos los dispositivos/redes.

## Guardas y límites

El proveedor sigue marcado `adult: true`; no se cambió el registro ni la búsqueda combinada. La capa común conserva la exigencia de activar explícitamente Proveedores adicionales antes de llamar sus métodos. Las páginas aceptadas siguen restringidas a HTTPS, subdominios `cdn[ dígitos ].leermanhwas.com`, ruta `/online/` y extensiones de imagen admitidas. No se eluden autenticación, CAPTCHA ni otros controles.

No se hizo una prueba manual en teléfono Android. El build generado es debug y usa la firma debug del proyecto.
