# Garciloga · The Office Division — organigrama, permisos y reglas

Estado: **BORRADOR PARA FIRMA DEL PROPIETARIO · Fase 1 + delegación a Michael · 2026-10-27**

## 0. Qué es y qué NO es esto (leer primero)

- **Es** el diseño de una oficina de agentes de IA, con reglas ejecutables en código (`lib/office-agents.mjs`), pruebas (`tests/office-agents.test.mjs`) y un esquema de base de datos **en borrador** (`docs/office/draft-migrations/`).
- **No está activo.** No hay agentes corriendo, no hay horarios programados, no se aplicó ninguna migración y no se creó nada en Supabase, Vercel, Notion ni GitHub fuera de esta rama.
- Los personajes son identidades internas de trabajo. No se presentan ante terceros como personas reales.
- Los agentes **no** están encendidos todo el día: cada uno se ejecuta cuando lo dispara su horario o una tarea. La "atención" viene de revisiones frecuentes y de un vigilante (Erin), no de procesos permanentes.

## 1. Organigrama: 17 puestos, 6 activos

| Activo | Puesto | Absorbe | Modelo sugerido |
|---|---|---|---|
| **Erin Hannon** | Coordinación, Sala de espera y vigilancia | Michael (priorización y resumen) | ligero |
| **Jim Halpert** | Líder de ingeniería y frontend, reconcilia ramas | Gabe (integraciones) | capaz |
| **Oscar Martinez** | Backend, datos y Supabase | — | capaz |
| **Dwight Schrute** | Jefe de QA y seguridad, **con veto** | Stanley, Toby, Creed | capaz |
| **Darryl Philbin** | CI, builds y vistas previas | — | ligero |
| **Kelly Kapoor** | Marketing y contenido (solo borradores) | Ryan, Andy | capaz |

**En banca** (sin costo fijo; solo corren si una tarea los nombra): Michael Scott, Gabe Lewis, Stanley Hudson, Kevin Malone, Toby Flenderson, Creed Bratton, Pam Beesly, Ryan Howard, Andy Bernard, Angela Martin, Phyllis Vance.

## 2. Permisos por puesto (mínimo acceso)

Ningún agente, activo o en banca, tiene estos permisos. Lo imponen el código, una restricción del esquema y las pruebas:

`merge:main` · `deploy:production` · `write:production_data` · `migrate:production` · `stripe:live` · `charge:activate` · `publish:social` · `send:bulk` · `send:external` · `spend` · `delete:customer_data` · `change:permissions` · `change:approval_controls`

| Puesto | Puede hacer |
|---|---|
| Erin | leer repo y CI, escribir en Notion, mantener la Sala de espera, asignar tareas, reporte diario |
| Jim | leer repo/CI/previews, crear ramas, PR en borrador, correr pruebas, revisar a Dwight |
| Oscar | leer repo/CI y Supabase **QA**, ramas y PR en borrador, pruebas, migraciones **solo en borrador** (no revisa a otros) |
| Dwight | leer repo/CI/QA, correr pruebas, revisar, **bloquear entregables** |
| Darryl | leer repo/CI/previews, ramas y PR en borrador, pruebas |
| Kelly | leer repo, borradores de contenido, Notion |

Detalle completo por agente en `ROSTER` (`lib/office-agents.mjs`).

## 3. Parejas de revisión (nadie aprueba su propio trabajo)

| Autor | Revisa y firma QA |
|---|---|
| Jim, Oscar, Darryl, Kelly, Erin | Dwight |
| Dwight | Jim |
| Pam (banca) | Kevin |
| Angela (banca) | Toby |

El código y la base de datos rechazan que un agente revise lo suyo (`SELF_REVIEW`) o que firme alguien fuera de su pareja (`NOT_AUTHORIZED`).

## 4. Estados de una tarea

`BACKLOG → ASSIGNED → IN_PROGRESS → REVIEW → QA → WAITING_APPROVAL → APPROVED → READY_FOR_RELEASE → RELEASED`, más `BLOCKED`, `CHANGES_REQUESTED`, `REJECTED` y `CANCELLED`.

- **Solo el propietario** mueve una tarea a `APPROVED`, `READY_FOR_RELEASE` y `RELEASED`.
- `APPROVED` equivale a "Aprobado para Zona de abordaje" y **no autoriza desplegar**.
- Para liberar hace falta un evento aparte, **autorización de liberación**, que nunca se hereda de la aprobación.
- A `WAITING_APPROVAL` solo llega lo que tiene **evidencia completa** y **resultado de QA = PASS**.
- Un bloqueo se reanuda únicamente donde se detuvo. Bloquear, cancelar, rechazar o pedir cambios exige motivo escrito.
- Tus cuatro decisiones sobre un entregable: aprobar para Zona (`APPROVED`), regresar para correcciones (`CHANGES_REQUESTED`), mantener en espera (sin cambio de estado) y rechazar (`REJECTED`).

## 5. Niveles de aprobación (para tu firma)

| Nivel | Qué entra | Quién decide |
|---|---|---|
| **1** | Documentación, reportes y pruebas nuevas, cambios pequeños (200 líneas o menos) y reversibles | Hoy: **tú**. Con política firmada: podría avanzar solo con CI en verde, QA PASS de un revisor independiente y bitácora |
| **2** | Código de producto, marketing y finanzas sin acciones externas | **Tú, en lote** una vez al día |
| **3** | Rutas sensibles (autenticación, cobros, administración, migraciones, flujos de CI, `proxy.ts`, `vercel.json`, variables de entorno, **y los controles de esta oficina**) y toda acción de fusionar, desplegar, publicar, gastar o tocar datos reales | **Siempre tú** |

**Actualización 2026-10-27:** el propietario decidió que Michael firme y libere en cualquier nivel mediante una delegación firmada, con vencimiento y revocable: Michael firma y fusiona, pero **solo despliega con tu orden por tarea**. Ver `docs/office/DELEGACION.md`; no cambia el nivel de riesgo de las tareas ni quita el veto de Dwight.

**El Nivel 1 automático está APAGADO.** Solo se enciende con tu política firmada y CI funcionando. Incluso entonces `APPROVED` no despliega nada.

## 6. Reglas "rudas"

1. **Sin evidencia, se rechaza solo.** Rama, SHA completo de 40 caracteres, descripción, pruebas, riesgos y revisión. Lo no medido se escribe `NO MEDIDO`; nunca se inventan porcentajes.
2. **Dwight tiene veto.** Un QA `FAIL` o `BLOCKED` no llega a la Sala de espera. Aprobar por encima de un QA no-PASS solo puede hacerlo el propietario, con motivo escrito que queda en la bitácora como `OWNER OVERRIDE`.
3. **Todo intento queda registrado**, también los denegados, con actor, acción, estados, resultado y motivo. Los secretos se censuran (`[REDACTED]`). La bitácora es solo-anexar.
4. **Plazos** (en horas de oficina): asignada 1 h, en progreso 4 h, revisión 2 h, QA 2 h, pendiente de tu firma 8 h, bloqueada 4 h. Erin detecta lo vencido.
5. **Latido:** un agente activo que no reporta en su ventana dentro del horario se marca como silencioso. Importa porque dos tareas programadas anteriores murieron sin avisar.
6. **Tope de cola:** con 10 entregables esperando tu firma, los agentes dejan de producir hasta que se vacíe.
7. **Autonomía ganada:** todo agente nuevo empieza *supervisado*. Con menos de 5 entregas la tasa se muestra `NO MEDIDO`; con más de 40 % de retrabajo vuelve a supervisado.
8. **Kelly, Ryan, Andy y Phyllis solo redactan.** Dwight verifica que no se anuncien funciones aún no disponibles.

## 7. Reportes

- **Individual diario:** fecha, agente, cargo, estado, tareas asignadas/iniciadas/terminadas, trabajo verificable, archivos, PR, SHA, pruebas y su PASS/FAIL/BLOCKED, problemas, riesgos, pendientes, elementos en Sala de espera y plan del siguiente día.
- **Ejecutivo diario** (Erin consolida; lo lees tú): actividades, cambios de código, resultados de QA, avance por área, marketing preparado, problemas críticos, consumo medible, entregables esperando firma, recomendaciones.
- **Semanal** (viernes 17:00): completado, pendiente, PR creados/aprobados, defectos, avance contra roadmap y riesgos.

## 8. Horario

Lunes a viernes, 09:00 a 18:00, `America/Mexico_City`, sin la pausa de 13:00 a 14:00 (las funciones de reloj la excluyen). Apertura 09:00, cierre con reporte 17:30, revisión semanal viernes 17:00.

## 9. Decisiones pendientes del propietario (nada se activa sin ellas)

| # | Decisión | Estado |
|---|---|---|
| 1 | Tope mensual de gasto de ejecuciones de agentes | **Pendiente** |
| 2 | Frecuencia de revisión (30 o 60 minutos) | **Pendiente** (propuesta: 30) |
| 3 | GitHub Actions: hoy los trabajos no arrancan por facturación o límite de gasto | **Pendiente, bloquea la verificación objetiva** |
| 4 | Firmar los niveles de aprobación de la sección 5 | **Pendiente** |
| 5 | Autorizar aplicar el borrador SQL **solo en `garciloga-qa`** | **Pendiente** |
| 6 | Encender o no el Nivel 1 automático | **Pendiente, apagado** |

`assertCanSchedule()` rechaza activar horarios mientras falten el tope, la frecuencia, la firma de la política y la confirmación de que el CI corre.

## 10. Verificación realizada y sus límites

- **30 pruebas automáticas** del módulo y del esquema (`node --test tests/office-agents.test.mjs`), incluida una que falla si el SQL y el código se desalinean (estados, permisos prohibidos, transiciones, agentes).
- **SQL validado con el parser de Postgres** (48 sentencias y cuerpos PL/pgSQL de las 13 funciones).
- **35 escenarios ejecutados en un Postgres real embebido (PGlite 0.5.12, PostgreSQL 18)** simulando propietario y agentes con sus credenciales: autoaprobación denegada, estado no escribible a mano, bitácora inmodificable (incluso `truncate … cascade`), liberación separada, QA y evidencia como puertas, secretos censurados, RLS.

**Límites que debes conocer:**
- La base de pruebas fue PostgreSQL 18; Supabase corre 17. **No se ejecutó en Supabase QA** ni se ha probado con inicios de sesión reales de Supabase Auth.
- `lib/office-agents.mjs` confía en el actor que recibe. **La autenticación real la hace la base de datos** (el propietario es una fila de `office_owners`; cada agente entra con su propio usuario y `office_agent_id` en `app_metadata`, que el usuario no puede editar).
- La evidencia de pruebas que adjunta un agente es **autodeclarada**. Lo que la verifica es el resultado de QA de otro agente, y hoy ese QA no tiene CI automático detrás.
- Dwight es un punto único de firma para casi todo. Para Nivel 3 convendría un segundo firmante independiente (Toby o Stanley, en banca).
- La regla de autoaprobación por política (`system`) existe en el código pero **la base de datos la rechaza a propósito**: habilitarla exigiría otra migración revisada y firmada por ti.

## 11. Siguiente fase (no iniciada)

1. Tú decides los puntos de la sección 9.
2. Aplicar el borrador en `garciloga-qa` con tu autorización y probarlo con usuarios reales de Auth.
3. Orquestador mínimo, tablero en Notion para Erin y primeras tareas programadas en modo "solo preparar", empezando por Erin, Jim y Dwight.
4. Medir una semana (entregables listos por día, tiempo de tu revisión, retrabajo) antes de activar más puestos.
