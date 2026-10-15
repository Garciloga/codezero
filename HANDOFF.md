# Piloto privado · siguiente bloque

Rama: gpt-work/pilot-submission-flow-20261015. Entrega: [PR #98](https://github.com/Garciloga/codezero/pull/98), Draft.

Implementado para el recorrido alumno → entrega → revisión manager:
- Errores dentro del formulario, texto/rúbrica intactos y bloqueo de doble envío.
- Regreso a la actividad, ruta y equipo después de guardar; confirmación diferenciada de aprobación.
- Revisión guardada pero comparación pendiente se distingue del fallo. Resultado incierto pide comprobar en otra pestaña y bloquea reenvío.
- El alumno abre sus últimas entregas del contexto actual, lee su respuesta y el feedback de esa entrega, y prepara otra versión con el texto/autoevaluación anteriores sin sobrescribir el original.
- Una aprobación parcial no se presenta como revisión completada; la autoevaluación no se etiqueta como feedback humano. El historial conserva respuestas aunque la actividad deje de estar disponible.

- Cola del manager: pendientes accionables primero, orden por antigüedad, filtros de cambios/revisión registrada/todas y nombre del colaborador cuando está disponible. Guardar conserva equipo y filtro.

- El alumno ve sus actividades asignadas, fechas en horario de Ciudad de México, vencimientos y acceso directo a la actividad/ruta/equipo correctos. Entrega y revisión son estados distintos; actividades no disponibles piden comprobar acceso con el manager. Una reasignación exige evidencia posterior a su inicio.

Decisión tomada: usar las asignaciones existentes y la evidencia completa del alumno para sus estados, sin confundir el historial visible limitado con la ausencia de entregas.

Decisión tomada: conservar el trabajo solo en el formulario abierto, sin guardarlo en almacenamiento del navegador. Mantener controles existentes, diseño y formulario POST nativo. No cambiar base de datos ni producción. Desactivar autodeploy de esta rama.

Verificación local: 450 pruebas, lint TypeScript y build aprobados. 14 pruebas de transporte/handlers y 16 de historial/feedback y 10 nuevas de cola, navegación y retorno del manager; 16 de asignaciones, aislamiento por usuario/equipo, estados, fechas y presentación. Regresiones de navegador añadidas al ejecutor existente, sin ejecutar: Chromium ausente. No hay validación visual/móvil ni sesión Auth real de esta entrega. CI remota fallida; pendiente resolverla antes de incorporar el cambio.

Piloto: 0/8; ningún recorrido humano cerrado por este bloque. Pendiente despliegue privado validado, sesión real alumno/manager y dispositivo. De Isaac: participar en la sesión con roles distintos y comprobar el flujo en su teléfono; no hacen falta contraseñas por chat.

Siguientes tres pasos: validar el PR en navegador disponible, habilitar entorno privado cuando proceda y ejecutar la sesión alumno/manager. Registrar solo recorridos efectivamente completados.

Notion: ficha del piloto actualizada. El contador permanece 0/8.
