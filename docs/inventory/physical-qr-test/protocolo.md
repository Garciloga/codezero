# Prueba física de QR y escaneo · Inventory 360°

Objetivo: obtener la evidencia que no se puede generar en el servidor, porque requiere una impresora y la cámara de un dispositivo real. Toma unos 10 minutos.

Material: `hoja-prueba-qr.pdf`, ubicada en esta carpeta, una impresora y un celular. Los identificadores de la hoja son **sintéticos**: no corresponden a ninguna empresa, equipo ni persona.

Verificación previa (servidor, 2026-11-26): el PDF rasterizado a 300 ppp, como lo haría una impresión, se decodificó con OpenCV. Resultado: **4/4 QR leídos**, con el contenido exacto esperado. Esto no sustituye la prueba física.

## Parte A · Impresión y lectura con la cámara del sistema (sin iniciar sesión)
1. Imprime el PDF al **100 %**: desactiva «Ajustar a la página».
2. Con una regla, confirma que el QR de 50 mm mide 50 mm.
3. Abre la cámara normal del celular, sin la app de Garciloga, y apunta a cada QR.
4. El texto mostrado debe coincidir exactamente con el «Contenido esperado» impreso debajo de cada código. Debe empezar con `GRC-INV:1:`. La cámara **no** debe ofrecer abrir un sitio web, porque el QR no contiene un enlace.

## Parte B · Escaneo dentro de Garciloga
Requiere una sesión en un entorno con la rama desplegada (vista previa o QA) y acceso a Inventory 360°.
1. Abre Inventory 360° › «Escanear» › «Usar cámara». Acepta el permiso de cámara.
2. Escanea `QR-TEST-01`. Resultado esperado: el mensaje «La etiqueta pertenece a otra organización o no es válida.». La etiqueta es sintética, y así se comprueba que un QR ajeno no muestra información.
3. En «Etiquetas», selecciona un equipo real de QA y pulsa «Imprimir etiquetas». Imprime la hoja y escanéala. Resultado esperado: se abre la «Ficha del activo» de ese equipo.
4. Cierra la sesión y vuelve a escanear esa etiqueta real con la cámara del sistema. Resultado esperado: solo aparece el texto `GRC-INV:1:…`; no se abre ninguna ficha ni se muestra información sin sesión.
5. En iPhone (Safari) «Usar cámara» no está disponible, porque Safari no tiene BarcodeDetector. Comprueba que aparezca el campo «Escribir o leer con lector» y que, al pegar el texto del QR, el resultado sea el mismo que en el paso 2.

## Formulario de resultados
Copia esta tabla en el PR #778 o en Notion con tus resultados.

| Prueba | Dispositivo / navegador | Resultado (PASS / FAIL / NOT RUN) | Nota |
|---|---|---|---|
| A2 · Tamaño impreso 50 mm | | | |
| A4 · QR-TEST-01 (50 mm) | | | |
| A4 · QR-TEST-02 (35 mm) | | | |
| A4 · QR-TEST-03 (25 mm) | | | |
| A4 · QR-TEST-04 (20 mm) | | | |
| A4 · No ofrece abrir enlace | | | |
| B2 · Etiqueta ajena rechazada | | | |
| B3 · Etiqueta real abre la ficha | | | |
| B4 · Sin sesión no muestra datos | | | |
| B5 · iPhone: campo manual | | | |

Si un tamaño falla, indica cuál: así se fija el tamaño mínimo recomendado de etiqueta. Hasta registrar estos resultados, el escaneo con cámara física sigue en **NOT RUN**.
