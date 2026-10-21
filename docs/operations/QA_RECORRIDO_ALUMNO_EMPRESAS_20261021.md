# Recorrido alumno y empresas con cuentas sintéticas · 21/oct/2026

Rama `ccr-e546873b-04nuco`. Dos entornos, ambos sin Stripe, correos ni producción.
**No es E2E por navegador**: valida base de datos, RPC y RLS en el orden que usan
las rutas. El contador de 0/35 E2E empresariales no cambia.

## 1. PostgreSQL 16 local con las 88 migraciones del repo (equivalente a producción)

Arnés: `scripts/qa/local-journey/`. Resultado: **21/21 PASS**.

| ID | Caso | Resultado |
|---|---|---|
| ACC-01 | 7 cuentas sintéticas, perfil automático, plan free, sin rol privilegiado | PASS |
| SEC-01 | perfil ajeno ilegible; role/plan no editables por el usuario | PASS |
| LRN-01 | free ve solo el nivel 1 (8 lecciones); nivel 2 bloqueado por plan | PASS |
| LRN-02 | lección fuera de orden → `locked`; sin ejercicios correctos → `blocked` | PASS |
| LRN-03 | ejercicio incorrecto → réplica idempotente → correcto; inserción directa rechazada | PASS |
| LRN-04 | nivel 1 completo: 8/8 lecciones verificadas | PASS |
| LRN-05 | examen aprobado 100 %; reenvío no duplica; sesión ajena rechazada | PASS |
| LRN-05b | free reprueba (20 %) y el reintento queda en `limit` (1 examen/mes) | PASS · ver decisión 1 |
| LRN-06 | free aprueba nivel 1 pero nivel 2 sigue exigiendo plan | PASS |
| LRN-07 | diploma del bloque 1 idempotente; sin requisitos rechazado; aislado | PASS |
| LRN-08 | pro: reprueba → nivel 2 cerrado; aprueba → nivel 2 abierto, 3 cerrado | PASS |
| LRN-09 | progreso visible desde otra conexión | PASS |
| LRN-10 | cuenta suspendida: RPC `FORBIDDEN` y catálogo vacío | PASS |
| ENT-01..05 | empresas A/B, invitación con correo verificado, aislamiento, cupo 3, baja | PASS |
| SUP-01 | ticket privado; respuesta ajena y cambio de estado por alumno rechazados | PASS |
| C86-01 | aprobar nivel 1 de otro curso no cuenta para el curso principal | PASS |
| C86-02 | diploma con dos cursos publicados | **FAIL antes** (`query returned more than one row`) → PASS con `20261021141000` |

Durante la corrida LRN-06/LRN-08 fallaron hasta agregar `20261021140000`: ninguna
migración del repo creaba la política de lectura de `courses` que producción sí tiene.

## 2. garciloga-qa (bloque que siempre se revierte)

Arnés: `scripts/qa/local-journey/qa_checks.sql`. Verificado después: 7 usuarios,
0 empresas, tickets, asientos o eventos sintéticos restantes.

| ID | Resultado |
|---|---|
| ACC-01, SEC-01, ENT-01, ENT-03, ENT-03b, ENT-05, SUP-01 | PASS |
| FIN-01 | PASS · reenvío devuelve el mismo asiento; payload distinto → `IDEMPOTENCY_CONFLICT` |
| WH-01 | PASS · `claimed, busy, finish ajeno=false, propio=true, processed` |
| ENT-02 / ENT-06 | **FAIL** · invitar como `service_role` (como la app) → `permission denied for table users` |
| LRN-QA | **FAIL** · faltan `complete_verified_lesson`, `submit_graded_lesson_attempt`, `finish_exam_sitting`; catálogo con 0 niveles |

## Decisiones de Isaac (21/oct/2026) y lo aplicado

1. **Producto · decidido:** el plan free con **1 examen al mes** es intencional. Quien reprueba el nivel 1 reintenta el mes siguiente o con un plan de pago.
2. **Producción · aplicado** (`codezero`, autorizado):
   - `20261021073140 stripe_webhook_claim_rpc`: columna `claim_token` y RPC de reclamación/cierre, solo `service_role`.
   - `20261021073430 courses_read_policy_parity`: crea la política solo si falta; en producción ya existía, así que no cambió nada. El primer intento con `DROP POLICY` agotó el tiempo esperando el bloqueo de `courses`, por eso la migración quedó condicional.
   - `20261021073548 core_course_block_diploma`: la función previa era idéntica a la del repo (md5 `79557028…`, verificado de nuevo justo antes).
   - Avisos de seguridad sin hallazgos nuevos.
3. **QA · aplicado** (`garciloga-qa`, autorizado):
   - `qa_seat_guards_verified_email` (`supabase/qa/migrations/20261021150000_…`): los guardas de cupos e invitaciones leen el correo verificado con `codezero_private.company_verified_email()` en lugar de `auth.users`. Ningún rol recibió permisos nuevos. Invitar como `service_role` ahora funciona: crear, aceptar, rechazar correo ajeno, bloquear entre empresas, `ALREADY_MEMBER` y `SEAT_LIMIT`.
   - `qa_learning_journey_parity` (`supabase/qa/migrations/20261021151000_…`): columnas `category`, `correct_sequence` y `verified_at`; tabla `exam_sittings` solo de servidor; `consume_quota`, `complete_verified_lesson`, `submit_graded_lesson_attempt` y `finish_exam_sitting`, idénticas a producción por md5.
   - Catálogo copiado de producción con los mismos ids: curso `codezero`, niveles 1–2, exámenes 1–2 con 10 preguntas, y las 8 lecciones y 18 ejercicios del nivel 1. El md5 de lecciones y ejercicios es igual al de producción. El nivel 2 no tiene lecciones en QA.

## 3. garciloga-qa · recorrido del alumno tras la paridad

Arnés: `scripts/qa/local-journey/qa_learner_checks.sql` (se revierte siempre). **7/7 PASS.**

| ID | Resultado |
|---|---|
| QLRN-01 | alumno free ve el nivel 1 y sus 8 lecciones |
| QLRN-02 | `locked` fuera de orden, `blocked` sin ejercicios, `incorrect`, respuesta inválida rechazada |
| QLRN-03 | 18 ejercicios correctos y 8/8 lecciones completadas |
| QLRN-04 | examen `submitted` → reenvío `replay` → sesión ajena `SITTING_UNAVAILABLE` |
| QLRN-04b | free reprueba y el reintento queda en `limit` |
| QLRN-05 | A ve solo lo suyo; `exam_sittings` cerrado a clientes |
| QLRN-06 | diploma emitido una vez; alumno sin examen aprobado → `BLOCK_INCOMPLETE` |

Después de cada corrida QA conserva sus 7 usuarios y 0 filas sintéticas de progreso, intentos, sesiones de examen, diplomas o invitaciones.
