# Garciloga · Mercado interno de misiones (idea 1 de Danielo) — estado

Rama de trabajo: `claude/garciloga-mercado-misiones-fsl261` (base `main` @ `787b906`).
Destino: borrador. **No** hay merge a `main`, despliegue, migración aplicada ni flag activado.
Alcance: solo la idea 1. Las ideas 2 a 5 de Danielo quedan fuera y no se adelantaron.

## Qué es

Un manager publica una misión real y corta; un colaborador la solicita; un líder elige; la persona entrega y la entrega se
revisa con rúbrica. No es un curso, ni una bolsa de empleo, ni un ATS: todo está acotado a una organización.

**Decisión de arquitectura:** extiende el Banco de retos (Evolution, Frente 10) en vez de crear un modelo paralelo.
Una misión es un reto con `application_mode='apply'`. Reutiliza roles, grafo de acceso (`codezero_private.organization_access`),
auditoría, revisión optimista, cupos y el pipeline de evidencia existente.

## Tres estados que no se mezclan

| Estado | Significado | Quién lo produce | ¿Escribe evidencia? |
|---|---|---|---|
| Evidencia presentada | Hay un entregable en el pipeline de práctica | La persona | No (lo hace el pipeline existente) |
| Misión completada | Un líder aceptó la entrega como trabajo | `accept_mission_delivery` | **No** |
| Evidencia validada | Revisión humana de manager/admin, sin errores críticos y todas las competencias ≥ 3 | `review_training_practice` (existente) | Sí, solo ahí |

La validación de una misión combina la regla compartida `isValidated` (`lib/validated-evidence.ts`: revisión humana de manager o
admin y cero errores críticos) con un **piso exclusivo de misiones**: todas las competencias puntuadas deben ser **3 o más**
(`MISSION_MIN_SCORE`, escala 0–4). Decisión de Isaac del 15-nov-2026.

- **El piso vive solo en misiones.** La regla compartida, SkillProof (y su espejo SQL `skillproof_evidence_ok`), el Centro de impacto y la
  matriz de competencias **no cambiaron**. Una prueba fija que `isValidated` con puntuación 2 sigue siendo `true`.
- **Consecuencia conocida:** una revisión con alguna competencia menor a 3 sigue contando en el historial y en SkillProof, pero la misión
  no figura como «Evidencia validada» (queda en «Misión completada» o «Evidencia presentada»).
- Decide la **última** revisión humana posterior a la asignación: una re-evaluación posterior más baja o con error crítico revoca la
  validación; una posterior que cumpla la restaura. Las filas `self` y `auto` nunca cuentan. Solo cuenta el trabajo posterior a la asignación.
- Si se quisiera aplicar el piso a toda la plataforma habría que cambiar `isValidated`, la función SQL `skillproof_evidence_ok` y la prueba
  existente de `tests/validated-evidence.test.mjs`. No se hizo.

## Piezas

- `supabase/migrations/20261114120000_internal_missions_market.sql` (**BORRADOR**) + `supabase/rollbacks/…down.sql`.
  Depende de `20261103110000` (Banco de retos) y `20261103130000` (reconocimientos).
  - `organization_challenges`: `application_mode` (`invite`|`apply`), `real_context`.
  - `organization_challenge_participants`: `delivery_accepted_at/by`.
  - Tabla nueva `organization_challenge_applications` (RLS: la persona o quien la ve por el grafo de acceso).
  - Funciones (solo `service_role`, actor verificado): `apply_…`, `withdraw_…_application`, `decide_…_application`, `accept_mission_delivery`,
    `mission_active_count`; `save_organization_challenge` gana 2 parámetros opcionales (los llamadores de 12 argumentos siguen funcionando).
  - Tope de **2 misiones activas** por persona y de 5 solicitudes pendientes, aplicados en SQL.
- `lib/evolution/mission-market.ts`: contrato puro (decodificación acotada, RPC, etapas, errores).
- `lib/localization/mission-market.ts`: ES · EN · PT · FR.
- `app/api/misiones/route.ts` (`POST`) y `app/misiones/page.tsx`.

## Flag y dependencias

- `CODEZERO_INTERNAL_MISSIONS=1` (apagado por defecto → 404). Es independiente de `CODEZERO_EVOLUTION_CHALLENGES`.
- Requiere, en este orden: Banco de retos (`20261103110000`, `20261103130000`), catálogo comercial (`20261107090000`), `20261114120000` y `20261114130000`.
- No cambia Auth, RLS existente, Stripe, precios ni cuotas, y no modifica los derechos de ningún otro módulo (solo añade `internal_missions`). No activa Tutor IA.
- El nombre técnico evita colisionar con `CODEZERO_EVOLUTION_MISSIONS` (misiones cooperativas de simulación en Prisma).

## Matriz de permisos (aplicada en SQL, no en el navegador)

| Acción | Owner | Admin | Manager/Supervisor | Colaborador |
|---|---|---|---|---|
| Publicar / cerrar | Sí | Sí | Sí | No |
| Solicitar | No | No | No | Sí |
| Elegir o rechazar | Sí | Sí | Solo su grafo de acceso | No |
| Aceptar entrega | Sí | Sí | Solo su grafo de acceso | No |
| Aceptar la propia entrega | No | No | No | — |
| Ver solicitudes de otros | Por grafo | Por grafo | Por grafo | Nunca |

## Pruebas

- `npm run test:missions` — unidad y garantías estáticas (contrato, 4 idiomas, ruta y página sin escritura de evidencia).
- `MISSIONS_DISPOSABLE_CONFIRM=1 MISSIONS_LOCAL_PG_URL=postgresql://postgres@127.0.0.1:55432/garciloga_missions_disposable npm run test:missions:db`
  — PostgreSQL desechable solo en localhost; se niega a correr contra cualquier otra base.

## Pendiente / fuera de alcance

- Menú: acceso directo en Inicio, solo con el flag (`app/inicio/orbit-home.tsx`) y `/misiones` agrupada en «growth» (`lib/suite-navigation.ts`).
  La barra lateral principal NO se tocó: se arma desde el catálogo de funciones y la matriz de planes, y el plan/módulo está sin definir.
- E2E con sesiones reales por rol y empresa: **NO EJECUTADO** (política vigente: avisos, no bloquean). No hay certificación.
- Archivos adjuntos en misiones: no incluidos (solo texto acotado).
- Plan comercial: **decisión de Isaac del 15-nov-2026: incluido en el asiento base «Enterprise Base» de Enterprise Modular**; catálogo autorizado el mismo día.
  Implementado como **borrador** (nada aplicado ni desplegado):
  - `lib/commercial-catalog.ts`: ítem `internal_missions` (`kind: module`, `billing: contract`, **sin precio, no vendible**, `includedIn: ['enterprise']`,
    `flow: 'included:enterprise-base'`). `resolveEntitlements('enterprise')` lo incluye; free, starter y pro no. **`plan_enterprise` no cambió**
    (sigue concediendo exactamente `plan_enterprise` y `company_workspace`, fijadas por la certificación QA).
  - `lib/plan-capability-matrix.ts`: una línea para que la matriz no muestre este módulo como «Contratación independiente» en Free, Starter y Pro.
  - `supabase/migrations/20261114130000_internal_missions_enterprise_base.sql` (+ rollback): fila en `commercial_modules`, y el derecho
    `internal_missions` **se deriva del contrato Enterprise vigente** (`organization_contracts` activo o suscripción `plan_enterprise` vigente) con triggers,
    más una fila `organization_module_subscriptions` con `source='included'`. Alta, renovación y vencimiento siguen al contrato.
    Incluye un alta inicial (backfill) para las organizaciones con Enterprise vigente, incluida la interna del propietario.
  - `20261114120000`: crear (modo solicitud), solicitar, elegir y aceptar entrega exigen el derecho y **fallan cerrado** con `MISSION_MODULE_NOT_INCLUDED`.
    Retirar una solicitud nunca se bloquea. El Banco de retos por invitación no cambia.
  - `/misiones`: pregunta al servidor con `has_module_access` antes de mostrar nada; sin derecho muestra un aviso en 4 idiomas.
  - El acceso real exige **ambas** cosas: `CODEZERO_INTERNAL_MISSIONS=1` y el derecho. El acceso directo de Inicio sigue dependiendo solo del flag.
  - Sin precio propio, sin Stripe, sin checkout, sin cambios de planes, cuotas ni derechos de otros módulos.

### Riesgos conocidos (leer antes de aplicar)

- **Al aplicar la migración `…130000` se concede el derecho a todas las organizaciones con Enterprise vigente** (alta inicial). El módulo sigue apagado por flag.
- **Riesgo preexistente, ajeno a este cambio (reproducido el 15-nov-2026 con la definición VIGENTE de `commercial_recompute_entitlements`,
  la de `20261108130000`, que añade una guarda para la organización interna):**
  - La organización **interna del propietario sí está protegida**: la función vigente devuelve 0 si `platform_internal_org(p_org)`.
    (Una versión anterior de esta nota decía lo contrario; era un error, porque se probó con la definición original.)
  - Para **cualquier otra organización**, `recompute` desactiva todo derecho activo que no provenga de una suscripción. El derecho de Desempeño 360°
    (`performance_reviews`, concedido a mano a todas las organizaciones por `20261104112000`, origen `launch_included_unbilled_20261104`) se pierde
    cuando ocurre un evento comercial en esa organización: (a) un evento de Stripe de un módulo `commercial-v1` (`commercial_apply_stripe_item`) o
    (b) el cron `/api/cron/commercial-expiry`, si la organización tiene cualquier otro derecho vencido y activo.
    Una organización sin eventos comerciales no se ve afectada. Hoy es latente porque los cobros de módulos no están certificados; se activará con la
    primera venta o expiración de un módulo.
  - Corrección mínima probada en PostgreSQL desechable, redactada como **migración borrador** (NO aplicada), autorizada por Isaac el 15-nov-2026:
    `supabase/migrations/20261114140000_commercial_recompute_preserve_manual_grants.sql` (+ rollback `…down.sql`). Es genérica (no nombra ningún módulo)
    y difiere de la definición vigente en exactamente dos puntos: (1) el bucle de revocación excluye los derechos con alguna fuente sin `:`
    (`and not exists(select 1 from unnest(e.sources) src where position(':' in src)=0)`); (2) al recalcular se conservan las marcas manuales junto a
    las derivadas. Con ella, Desempeño 360° se conserva y un derecho vencido derivado de una suscripción se sigue revocando (con auditoría y liberación de
    asientos). No modifica datos: **no reactiva** derechos ya revocados (la migración trae una consulta de diagnóstico de solo lectura).
    Pruebas: `npm run test:commercial-recompute` (estática: solo dos diferencias) y `npm run test:commercial-recompute:db` (PostgreSQL desechable; incluye
    una línea base que demuestra el defecto sin la corrección, y el rollback).
  - `internal_missions` no está expuesto a esto: no llama a `recompute` y mantiene una fila `included`, así que `recompute` la deriva.
- `commercial_audit_log` es append-only: el rollback conserva sus filas.
- Enterprise Modular sigue siendo propuesta; «Enterprise Base» se mapeó a la base `enterprise` del catálogo operativo (contrato Enterprise). Si el
  contrato Enterprise Modular se certifica con otra estructura, hay que reconciliar este ítem.
- Piso de 3 a toda la plataforma: **decidido que no** (15-nov-2026). Se queda solo en misiones.
