# Comprobación en dispositivos reales

Estado: el usuario informó resultados satisfactorios de navegación, gráfica, filtros, lectores de pantalla y texto ampliado en iPhone y Android; modelos y versiones no indicados. El usuario también confirmó instalación, arranque con identidad, modo avión y recuperación en ambos sobre la vista previa HTTPS del commit 3e20115e.

## Acceso local

Con ambos teléfonos en la misma Wi-Fi que este equipo, abrir la URL temporal facilitada al iniciar la fixture. Elegir learner, manager, skills o bi. Los datos son ficticios y el gateway rechaza todas las escrituras. No usar credenciales reales.

## iPhone / Safari y Android / Chrome

1. En learner, recorrer los cuatro destinos inferiores; comprobar etiquetas, destino activo y que la barra no tape controles. Desplazarse y comprobar que el encabezado se compacte sin ocultar búsqueda y menú.
2. Abrir «Ver mi panel detallado». Tocar un punto de la gráfica, ampliar, recorrerla y cerrar. Comprobar que el valor se lea y el foco vuelva al botón.
3. En manager y skills, comprobar las tarjetas, sus etiquetas y el dato principal; no debe haber información recortada.
4. En bi, abrir Filtros, cambiar el segmento y aplicar. Reabrir y cerrar; comprobar foco, hoja inferior y que el teclado no tape el botón. Explorar la gráfica, ampliarla y consultar la serie en tarjetas.
5. Activar el tamaño de texto más grande del sistema y repetir navegación, tarjetas y filtros. Probar también zoom del navegador a 200 %.
6. En Safari activar VoiceOver; en Android activar TalkBack. Recorrer encabezados, navegación, botones, etiquetas, valores y diálogos. Confirmar orden, nombres y que se pueda entrar y salir de los diálogos.
7. Revisar modos claro y oscuro, orientación vertical y horizontal y lectura en exterior. Registrar dispositivo, versión del sistema, navegador, resultado y cualquier bloqueo.

## Comprobaciones que necesitan HTTPS

La vista local HTTP no acredita instalación PWA, splash, service worker en dispositivos, Web Share ni háptica física. Esas comprobaciones requieren una vista previa HTTPS autorizada. Probar instalación, abrir desde el icono, modo avión, recuperación de red, notch y barra de gestos. No se considera aprobado hasta ejecutarlas.

## Registro

| Dispositivo / sistema / navegador | Caso | Resultado / evidencia |
|---|---|---|
| iPhone / por indicar / Safari | Navegación, gráfica, filtros, VoiceOver y texto ampliado | Aprobado según confirmación del usuario; exterior/orientaciones no acreditados |
| Android / por indicar / Chrome | Navegación, gráfica, filtros, TalkBack y texto ampliado | Aprobado según confirmación del usuario; exterior/orientaciones no acreditados |
| Ambos / HTTPS | Instalación, arranque con identidad, modo avión y recuperación | Aprobado según confirmación del usuario en la vista previa 3e20115e |

Vista previa verificada: https://codezero-byu1jy06g-codezerov1.vercel.app/offline (Vercel READY; HTTP 200 comprobado por el conector). Modelos y versiones no proporcionados. No se ejecutaron mediciones de 60 fps ni pruebas de contraste físico en exteriores. Producción no desplegada.
