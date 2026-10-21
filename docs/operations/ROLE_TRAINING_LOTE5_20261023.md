# Lote 5 · Formación por puesto · 23 de octubre de 2026

Once habilidades transversales, cada una con una idea clave y un ejercicio calificado en el servidor con el motor del Lote 4. El puesto de aprendizaje de cada persona define cuáles son prioritarias. **No requiere migración:** los ejercicios se guardan en `activity_attempts` con claves `skill-*`.

## 5.1 · Mapa por puesto

`lib/role-skills.ts` asigna a cada habilidad las competencias que trabaja (de la matriz existente) y un peso por cada uno de los 16 puestos: prioritaria o recomendada; si un puesto no aparece, la habilidad es opcional para él. Todos los puestos tienen al menos dos habilidades prioritarias, y la página las muestra primero.

## 5.2 a 5.5 · Habilidades

| Bloque | Habilidades |
|---|---|
| Comunicación | Comunicación con el cliente · Discovery · Escritura profesional · Idiomas de trabajo |
| Operación | Manejo de incidentes |
| Ingresos y cartera | QBR · Forecast · Upsell y cross-sell · Retención |
| IA y cumplimiento | IA aplicada · GRC |

- Cada habilidad tiene tres preguntas con explicación y usa datos ficticios de la cuenta Faro.
- Está traducida a inglés, portugués y francés (228 frases nuevas).
- Las respuestas numéricas se comprueban contra sus propios datos en `tests/role-skills.test.mjs`.

## 5.6 · Avance por puesto

- **Persona:** `/role-skills` muestra el puesto, «X de Y habilidades prioritarias dominadas» y el estado de cada habilidad. Se enlaza desde Formación por rol y desde los laboratorios.
- **Compañía:** `/teams/[organizationId]/skills` muestra, por persona, su puesto, las habilidades prioritarias dominadas, el total dominado y los intentos.
  - Reutiliza `organization_activity_progress`, así que solo cuenta la práctica hecha desde esa compañía y solo de las personas que quien consulta puede ver.
  - El puesto se consulta solo para esas personas.
  - Se enlaza desde el panel del equipo.
- Los laboratorios de herramientas siguen con su propio resumen de 11 laboratorios; las habilidades no se mezclan con él.
- El formulario de sugerencias ahora reconoce los laboratorios avanzados del Lote 4 y las habilidades.

## Validación

- TypeScript y `next build` correctos.
- 5 pruebas nuevas.
- Base de datos sin cambios: las verificaciones PGlite siguen en PASS.
- Suite completa: 782/787. Las 5 fallas ya existían en `main`.

## Límites

- Es práctica, no una competencia validada: la evidencia oficial sigue siendo la revisión humana de `/role-training`.
- La prueba integral autenticada queda para el cierre del roadmap.

## Reversión

Revertir el commit. No hay cambios de base de datos. Los intentos `skill-*` que ya existan quedan guardados, pero no se muestran.
