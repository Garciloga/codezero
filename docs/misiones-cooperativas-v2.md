# Misiones cooperativas V2 — revisión de colaboración

## Desarrollo sobre infraestructura existente
El motor de Prisma/Detroid ya permite una simulación compartida, turnos por actor ficticio, consecuencias causales y seguimiento de contribuciones bajo permisos de laboratorio. La pantalla `/detroid/misiones` ya estaba publicada detrás de `CODEZERO_EVOLUTION_MISSIONS=1`.

## Mejora de experiencia
- Nuevo informe visual tras consultar una misión autorizada: roles ficticios participantes, número de decisiones simuladas, relevos y consecuencias que alcanzaron a otros roles.
- Recomienda **próxima práctica** según hechos observados: activar la misión, cubrir roles pendientes, practicar relevos, conectar consecuencias diferidas o reflexionar sobre el resultado colectivo.
- Cada recomendación se presenta como orientación para la simulación, no como evaluación, clasificación o calificación de personal.
- ES/EN/PT/FR, PC/Android y temas claro/oscuro.
- Se elimina la presentación de resultados antiguos cuando cambia organización, equipo o identificador; las respuestas obsoletas de red se ignoran aunque terminen después de cambiar la selección.
- Enlace desde Gestión Prisma visible únicamente cuando el flag de misiones está habilitado.

## Aislamiento y riesgo
- Conserva las verificaciones `corporateManagementSession`, `session.revalidate` y el API de gestión existente con permisos sobre equipo.
- El resumen que se envía al cliente contiene roles ficticios, no IDs de usuarios, nombres ni razones privadas.
- Sin nueva consulta RLS, SQL/migraciones, API de IA, facturación ni acción autónoma.
- La activación productiva sigue detrás de `CODEZERO_EVOLUTION_MISSIONS` y `prismaManagementEnabled`.

## Gates
- `tests/cooperative-mission-review.test.mjs` como parte del prebuild.
- Vercel preview READY y TypeScript para declarar listo.
- E2E y GitHub Actions no disponibles: omitidos por autorización, no certificados.
