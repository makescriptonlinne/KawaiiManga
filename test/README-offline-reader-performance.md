# Aceleración del lector offline

La mejora es compartida por los capítulos offline de los proveedores que ya admiten descargas; no cambia proveedores ni la suite AES/GCM. La metadata nueva incluye `formatVersion: 1`; metadata antigua sin ese campo se trata como versión 1 para conservar compatibilidad.

## Cambio

`OfflineVault` conserva en memoria un LRU acotado a 32 capítulos con solo el índice de páginas y sus MIME, usado para validar/servir URLs offline. La respuesta de una página ya no vuelve a descifrar y parsear `metadata.enc` en cada solicitud de imagen. El índice se precarga al listar descargas, se actualiza al reemplazar un capítulo y se invalida al borrarlo. Se valida que el ID de metadata coincida con el directorio.

También se conserva en la instancia del vault el handle `SecretKey` del Android Keystore para evitar volver a cargar el keystore por cada página/cipher. El material de clave no se exporta ni se guarda fuera del Keystore. Cada página sigue usando su propia instancia `Cipher` y su IV, con AES/GCM; las imágenes se siguen leyendo en streaming y la respuesta conserva `Cache-Control: no-store`. No se crea caché de imágenes descifradas.

## Funciones ya existentes que se mantienen

El lector mantiene una ventana virtual, un máximo de tres descargas concurrentes, `decoding="async"` y reintento por página. La ventana de imágenes se adapta al modo de ahorro de datos y al ritmo de desplazamiento; además, la cola prioriza las páginas más cercanas a la lectura actual. Al cambiar capítulo o salir del lector se vacían trabajos pendientes, temporizadores de reintento y `src` de imágenes para cancelar cargas que ya no hacen falta.

Los fallos por página orientan al usuario según conectividad o lectura offline; el navegador no expone de forma fiable el estado HTTP de una etiqueta `<img>`, así que no se afirma distinguir con certeza un 403 de un error de red. La medición de latencia es opt-in y está desactivada por defecto: solo mantiene agregados locales de tiempos de lista de páginas, primera imagen y cantidad de fallos; no guarda títulos, búsquedas, IDs ni URLs. Se puede borrar desde Ajustes. Diagnóstico sanitizado solo incluye estos agregados cuando la medición está activada.

La lista offline muestra el tamaño real de los archivos cifrados en el almacén privado. También detecta páginas ausentes, demasiado pequeñas o fuera de límites y no ofrece abrir capítulos con archivos faltantes. AES/GCM autentica cada página y metadata al descifrarlas; la lista no lee todos los bytes de todas las páginas ni certifica criptográficamente una copia completa antes de abrirla. No se añade un hash redundante ni se descifra una copia persistente de imágenes.

Ajustes permite cambiar brillo y ancho de página; los valores se limitan a rangos seguros, se aplican al lector, se guardan localmente y se incluyen al exportar/importar preferencias compatibles. La pantalla Descargas tiene conteo del espacio ocupado y borrado por capítulo, pero no aplica cuotas ni limpieza automática.

## Verificación y límites

- Regresión del proveedor: `python3 test/leermanhwas_regression.py`.
- Opt-in +18: `node test/adult-provider-gate.test.js`.
- Sintaxis JS: `node --check app/assets/js/app.js` y `node --check app/assets/js/leermanhwas.js`.
- Build: `ANDROID_HOME=/home/ubuntu/.android-sdk ./gradlew --no-daemon assembleDebug`.

El build confirma compilación, pero no sustituye una prueba en dispositivo Android ni un benchmark. Las mejoras son estructurales y la ganancia perceptible depende del teléfono. No se implementó reanudación parcial de una descarga tras cierre de la app: las descargas continúan siendo transaccionales y se eliminan temporales incompletos. Tampoco se configuró automatización periódica externa, cuota de almacenamiento, ni una suite sintética de estrés de miles de páginas; las pruebas actuales son repetibles localmente. Se recomienda estrés con capítulos largos, poca memoria y cortes de red en teléfono real antes de cuantificar resultados.
