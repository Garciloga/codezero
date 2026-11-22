# Guía en espera: ciclos 360° de equipo (audiencia `administrador`)

**No publicar todavía.** `/desempeno` responde 404 mientras `GARCILOGA_PERFORMANCE_REVIEWS` no sea `1` (exención en `docs/nara/usage-guide-routes.json`). Al activarlo: pasar esto a `lib/usage-guides/admin.ts` con slug `ciclos-360-de-equipo`, mover `desempeno` a `guided` y agregar las preguntas de abajo a `docs/nara/usage-guide-questions.json`. Texto tomado de `app/desempeno/360/`.

- **¿Cómo abro una evaluación 360°?** En Evaluación de desempeño pulsa «Ciclos 360° de equipo (12 o más personas)». Crea un borrador con nombre y fechas («Crear borrador»), elige a las personas evaluadas, pulsa «Guardar grupo», elige un ciclo disponible y pulsa «Abrir ciclo 360°».
- **¿Puedo hacer un 360° para una sola persona?** No. El 360° se abre por ciclo completo de equipo, con al menos 12 personas evaluadas con licencia activa de evaluaciones y hasta 100 por ciclo.
- **¿Qué es un ciclo 360° disponible?** Un paquete de capacidad (Team 12, Business 21, Corporate 45 o Enterprise 100) incluido en tu plan o contratado aparte, según lo acordado con tu empresa. Crear un borrador no lo usa; se usa al abrir el ciclo.
- **¿Puedo cambiar el grupo después de abrir el ciclo?** No. Al abrirse el ciclo el grupo queda fijo y solo se evalúa a esas personas.
- **¿Por qué no puedo abrir el ciclo?** Revisa el mensaje: el grupo guardado tiene menos de 12 personas, supera la capacidad del paquete o no hay un ciclo disponible del mismo año.

Preguntas reales para el banco: «¿Cómo hago una evaluación 360 a mi equipo?», «¿Puedo evaluar 360 a una sola persona?», «¿Por qué no me deja abrir el ciclo 360?».

## Evaluadores externos y ciclos incluidos (tras integrar PR #747)
- Las invitaciones externas viven en «Desempeño → Evaluadores externos» (`/desempeno/externos`, de #747) y la persona externa responde en `/retro/[token]`. Solo se ofrecen en ciclos 360° de equipo abiertos y para personas de su grupo.
- **¿Cómo uso un ciclo 360° incluido en mi plan?** En «Ciclos 360° de equipo» crea el borrador, guarda el grupo (12 o más personas con licencia) y pulsa «Usar ciclo incluido en mi plan». Growth incluye 1 al año y Complete 2. Se cuenta el grupo guardado, no un número escrito.
- Si el plan no incluye ciclos o ya se usaron, se abre con un paquete de grupo contratado.
