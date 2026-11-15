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
- Requiere que las migraciones del Banco de retos estén aplicadas antes que esta.
- No cambia Auth, RLS existente, Stripe, precios, cuotas, planes ni entitlements. No activa Tutor IA.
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
- Plan comercial: **decisión de Isaac del 15-nov-2026: el Mercado de misiones va incluido en el asiento base de Enterprise Modular.**
  Está registrada aquí y **sin efecto técnico ni comercial todavía**: el acceso sigue siendo solo el flag. Motivos de no cablearlo:
  - `lib/enterprise-modular-pricing-proposal.ts` es una propuesta (`draft_owner_approval_required`), declara no ser fuente de permisos y
    `grantsEntitlements:false`; `lib/enterprise-feature-mapping-proposal.ts` pide no convertir sus asociaciones en derechos automáticamente.
  - En `lib/commercial-catalog.ts` una inclusión (`includedIn`) solo actúa sobre ítems vendibles con precio; Enterprise y asientos son `sellable:false`.
  - Falta definir en qué base(s) de la propuesta (Essential, Growth, Enterprise Base) va incluido, y el mecanismo de derechos aprobado.
  Cuando se cierre eso, el cambio previsto es: ítem de catálogo + derecho `internal_missions` + comprobación `has_module_access` en servidor
  (como `time_tracking` y `performance_reviews`). No se tocaron catálogo, planes, precios, cuotas ni Stripe.
- Piso de 3 a toda la plataforma: **decidido que no** (15-nov-2026). Se queda solo en misiones.
