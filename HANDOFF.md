# Piloto privado · siguiente bloque

Rama: gpt-work/pilot-submission-flow-20261015. Entrega por PR pendiente.

Implementado para el recorrido alumno → entrega → revisión manager:
- Errores dentro del formulario, texto/rúbrica intactos y bloqueo de doble envío.
- Regreso a la actividad, ruta y equipo después de guardar; confirmación diferenciada de aprobación.
- Revisión guardada pero comparación pendiente se distingue del fallo. Resultado incierto pide comprobar en otra pestaña y bloquea reenvío.

Decisión tomada: conservar el trabajo solo en el formulario abierto, sin guardarlo en almacenamiento del navegador. Mantener controles existentes, diseño y formulario POST nativo. No cambiar base de datos ni producción. Desactivar autodeploy de esta rama.

Verificación local: 408 pruebas, lint TypeScript y build aprobados. 14 pruebas nuevas de transporte y handlers. Regresiones de navegador añadidas al ejecutor existente, sin ejecutar: Chromium ausente. No hay validación visual/móvil ni sesión Auth real de esta entrega.

Piloto: 0/8; ningún recorrido humano cerrado por este bloque. Pendiente despliegue privado validado, sesión real alumno/manager y dispositivo. De Isaac: participar en la sesión con roles distintos y comprobar el flujo en su teléfono; no hacen falta contraseñas por chat.

Siguientes tres pasos: validar el PR en navegador disponible, habilitar entorno privado cuando proceda y ejecutar la sesión alumno/manager. Registrar solo recorridos efectivamente completados.
