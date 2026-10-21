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

## Hallazgos que requieren decisión

1. **Producto:** el plan free permite 1 examen al mes; quien reprueba el nivel 1 no puede reintentar hasta el mes siguiente.
2. **QA (#131):** los triggers `qa_invite_count_guard`, `qa_invitation_before_insert` y `qa_member_seat_guard` (vía `qa_assert_seat_capacity`) son `SECURITY INVOKER` y leen `auth.users`; `service_role` no tiene permiso, por lo que toda invitación desde la app falla en QA. Corregir en las migraciones `supabase/qa/migrations` de la rama QA.
3. **QA (#131):** el recorrido del alumno no puede correr en garciloga-qa hasta aplicar las migraciones de aprendizaje y cargar el catálogo.
4. **Producción:** `20261021140000` y `20261021141000` están solo en el repo; la primera es idéntica a lo que ya existe en producción y la segunda reemplaza una función verificada idéntica (md5 `79557028…`) a la del repo.
