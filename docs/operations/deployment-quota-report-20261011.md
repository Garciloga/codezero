# Informe obligatorio por despliegue Garciloga · borrador 2026-10-11

Cada vez que se solicite ejecutar un despliegue consultar **Vercel directamente antes y después**, sin inventar el contador. Este procedimiento no lanza despliegues.

- Equipo: CodeZero (`codezerov1`), plan Hobby; proyecto web `codezero`.
- Límite documentado de Vercel Hobby: hasta 100 deployments creados en una ventana móvil de 24 horas y límite independiente de compilaciones/hora. No hay reset único a medianoche.
- Conteo: despliegues creados por el equipo en las últimas 24 horas, incluso los fallidos cuando aparecen en listado; consultar todos los proyectos, paginar si los más antiguos visibles aún están dentro de la ventana. Distinguir **recuento observable** de **cuota oficial remanente** (no expuesta por API usada). El remanente `max(0,100-contados)` es una estimación, no garantía. Intentos rechazados o límites independientes pueden alterar el resultado.
- Próximo cupo: momento en que el despliegue visible más antiguo dentro de la ventana cumple 24 horas, convertido a **America/Mexico_City**. Si no hay despliegues que envejezcan o falta historial, indicar que no se conoce hora exacta. No afirmar que todos los cupos vuelven juntos.
- Última muestra auditada: 11 de octubre de 2026 a las 02:16:16 CDMX; 20 despliegues visibles en 24 horas, 80 cupos **estimados**, próximo que sale de ventana 02:52:13 CDMX. Estas cifras caducan en minutos y deben consultarse de nuevo.
- Para cada release informar: registros en últimas 24h / estimación restantes / próximo momento de liberación / fecha y hora CDMX / equipo / proyecto / rama y SHA / preview o producción / estado de Vercel READY-ERROR / smoke público / estado app Android: compatible sin APK o APK versionado y compilado.
- No mezclar commits GitHub/CI con despliegues Vercel. No desplegar ni generar previews para consultar la cuota. Un push a GitHub con preview automático puede consumir el cupo y debe considerarse.
- Seguridad: no fusionar borradores incompletos, CI y security verdes, SQL sandbox probado, backup restaurable, Stripe Test validado, aprobaciones editoriales y traducciones cuando corresponda. Respetar costos y no gastar créditos innecesarios.

Documentación de referencia: https://vercel.com/docs/limits
