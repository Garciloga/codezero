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

## Obligación post-despliegue: identidad, producto y marketing actualizados

**Instrucción permanente del propietario (11/oct/2026):** un despliegue READY no cierra el trabajo hasta sincronizar descripción, ventajas, documentación y materiales de marketing con el SHA publicado.

1. Verificar SHA, URL, entorno, fecha CDMX, smoke público y B2B, seguridad, CI, navegadores y estado Android. APK solo si realmente se compiló y verificó una versión nativa.
2. Obtener inventario exacto de funciones PUBLICADAS, BETA y EN BORRADOR comparando GitHub main, permisos/flags, Roadmap y QA. **No anunciar** lo que solo existe en PR, feature flag desactivada o proyecto de autoría.
3. Revalidar la portada, Acerca de, catálogo de programas, preguntas frecuentes, qué es, para qué sirve, ventajas, cómo funciona, para quién sirve, SEO y traducciones ES/EN/PT/FR. Mantener la misión y visión institucionales aprobadas salvo nueva autorización editorial explícita.
4. Actualizar Notion: Identidad/Misión/Visión/Historia; Marketing y ventas; Operación y control; Roadmap y Sugerencias completas tras publicación verificada. Para cada página incluir cambio, evidencia, fecha, SHA y enlaces.
5. Preparar pitch B2C/B2B, ficha comercial y guía para empresas con promesas respaldadas; las rutas técnicas siguen complementarias. No anunciar nuevos programas, IA Tutor, diagnósticos o apps como disponibles si no están publicados.
6. Reportar al propietario: despliegues visibles en últimas 24 horas, cupos estimados y hora en que se libera el próximo (CDMX), SHA, comprobaciones READY/smoke, estado de la app y sello de **marketing sincronizado**.
7. No modificar Stripe Live, precios, cuota, autorización de organizaciones, datos de personas ni hosting con costo sin autorización específica.

**Misión (primera frase aprobada):** Impulsar el crecimiento profesional de las personas mediante una formación práctica, accesible y enfocada en el mundo laboral real.

**Visión (primera frase aprobada):** Construir una plataforma educativa donde cualquier persona pueda descubrir su potencial, desarrollar nuevas habilidades y avanzar profesionalmente sin límites impuestos por su experiencia inicial.

**Qué es:** Garciloga es una plataforma de formación por puesto con ejercicios, decisiones, casos ficticios y evidencia educativa revisable. Programación e integraciones son complementos opcionales.

**Para qué sirve:** desarrollar conocimientos y practicar procesos laborales, comunicación, resolución de problemas y evaluación de alternativas, con objetivos de aprendizaje y seguimiento autorizado de equipos. No diagnostica personalidad ni determina desempeño real.
