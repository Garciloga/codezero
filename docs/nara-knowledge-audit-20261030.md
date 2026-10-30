# Nara · auditoría editorial inicial (30 de octubre de 2026)

**Origen:** consulta solo de lectura de la tabla \`public.support_faqs\` de \`codezero\` (producción). No se modificaron registros, índices ni permisos.

## Inventario revisado
- 35 artículos con \`status='published'\` en producción.
- 0 artículos presentes en la misma tabla del proyecto \`garciloga-qa\`. Este entorno no permite validar el contenido real hasta tener datos editoriales de prueba.
- Algunos artículos son anteriores a decisiones de producto de octubre: marca anterior CodeZero, plan Free/Nivel 1, 316 horas, 92 lecciones/184 ejercicios, mentorías personalizadas, emisión de 15 niveles, SMTP y Tutor IA.
- Un artículo contiene el nombre personal del mentor; revisar la política de contactos públicos y anonimización.
- El estatus \`published\` de un artículo **no** prueba su vigencia comercial ni que sea idóneo para respuestas automáticas.

## Decisión de seguridad editorial
Se implementó una lista blanca **solo para las respuestas de Nara**, independiente del Centro de ayuda existente:
1. \`practica-seguridad\`: usar datos ficticios y no compartir credenciales de terceros.
2. \`practica-recuperacion\`: pasos generales para diagnosticar una ejecución fallida sin datos sensibles.

Para mostrar alguno, el contenido exacto de pregunta, respuesta y categoría debe coincidir con la revisión versionada en \`lib/nara-knowledge-gate.mjs\`. Cualquier cambio de contenido lo bloquea automáticamente hasta su revisión.

**Resultado esperado en Nara con la base observada:** 2 artículos elegibles y 33 apartados preventivamente de sus respuestas. Esto no despublica ni oculta por sí mismo los artículos del Centro de ayuda, cuya revisión editorial sigue pendiente.

## Cola de revisión prioritaria
- P0: referencias a CodeZero y contactos personales, reglas de menores y condiciones de contratación y cobros.
- P0: afirmaciones de disponibilidad actual de Tutor IA, SMTP y plataformas móviles.
- P1: cifras fijas de niveles, cursos, ejercicios, horas y criterios de certificados.
- P1: rutas de acceso por plan, contratos por empresa, tasas y condiciones de reembolso.
- P2: tutoriales de operaciones y navegación, adaptados a Orbit X / Prisma.

## Para ampliar la biblioteca
1. Verificar cada artículo contra una fuente vigente de producto y política comercial.
2. Reescribir y aprobar en el editor de FAQs (tarea separada; **no** se ejecuta automáticamente sobre producción).
3. Revisar \`slug\`, texto de pregunta, respuesta y categoría, agregando los valores exactos a la lista editorial.
4. Ejecutar \`npm run test:nara\`, comprobar Nara en la vista previa y registrar el SHA.
5. Confirmar que el contenido pueda explicarse sin ambigüedades y no revele datos privados.

**Pendiente:** comprobación end-to-end de sesión autenticada en QA con datos sembrados, revisión manual de PC/Android, y actualizar FAQs públicas históricas mediante un flujo editorial autorizado.
