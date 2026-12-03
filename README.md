# Planos

App para ver rápido, aun con mala señal, el plano vigente de cada tema de las obras y sus 3D.

- App: https://handeress.github.io/Planos/ (código público, sin datos).
- Datos: repo privado `handeress/Bitacora-datos`, carpeta `planos/` (formato en su README) y visores en `visores/`. Los escribe Claude al cerrar un chat con planos; lo que se sube desde la app va aparte en `planos/app/` (solo lo escribe la app) y la app lo une al mostrar.
- Llave: la de la Bitácora (la toma sola en el mismo navegador) o pegada en Ajustes.

## Cómo carga rápido

- Cada hoja viene en dos imágenes: una liviana (≈30–60 KB) que se ve de inmediato y una nítida que baja solo al ampliar.
- Todo lo que se abre queda guardado en el aparato y la próxima vez abre sin red.
- "Guardar <obra> para usar sin señal" baja de una vez todas las hojas y los 3D de la obra (ideal con wifi antes de ir a obra).

## Reglas

- Un plano por tema: el último, aprobado o no (marcado Aprobado, Borrador o Vigente).
- Las revisiones anteriores pasan al Archivo, con el motivo.

## Versiones

- 1.0 (22/11/2026): Suesca (17 temas, 3 modelos 3D y archivo). Silvania pendiente de planos en Drive.

- 1.2 (23-nov-2026): botón Instalar en el celular; atrás va de subpágina a la página inicial del elemento, luego al inicio y luego cierra la app.

- 1.3 (23-nov-2026): recuerda el elemento y la pestaña al recargar (12 h); el 3D guarda su vista (cámara, filtros, corte, separación, abierto) y se recarga solo si el celular lo borra al cambiar de app.

- 1.4 (25-nov-2026): zoom de la hoja en pasos más finos (×1,16 por toque: tres pasos intermedios donde antes había uno) y mantiene el centro de lo que se ve.
- 1.5 (30-nov-2026): compartir PDF (WhatsApp u otra app) desde cada plano y "Compartir varios PDF" para marcar varios y mandarlos juntos. Usa el PDF original si el tema trae `pdf`; si no, arma el PDF con las hojas nítidas (h<n>.jpg). Modo `?demo`.
- 1.6 (03/12/2026): botón ⬆ Subir plano (inicio) y ⬆ Subir nueva rev (en cada tema): PDF o fotos; tema nuevo o existente (el anterior pasa al Archivo con el motivo). Escribe solo en `planos/app/` con la llave de la Bitácora, en un commit; si otro aparato sube al tiempo, reintenta sin pisar. pdf.js (jsDelivr) solo al subir.
- 1.7 (03/12/2026): Imágenes y documentos en cada plano (quedan con su rev) y en el inicio para lo general del proyecto. Lista en `planos/app/adjuntos.json` (`el: 'tema:<proyecto>/<tema>' | 'proyecto:<id>'`), archivos en `planos/app/adjuntos/<id>/`. Código común en `adjuntos.js` (igual en Cuadros, Fabricación y Muebles).
