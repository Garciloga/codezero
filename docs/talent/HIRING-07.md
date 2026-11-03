# Talent 07 · Hiring Room, Offer Desk y colocaciones

Entrega de desarrollo/QA sobre #455, contrato `1.0.0`, commit base
`7cded714d9df9e1c1fc1682ddff297ede9ee14ae`. No despliegue ni SQL remoto.

## Uso

Portal por empresa: `/talent/hiring/<organizationId>/<clientId>`.
Proceso: `/talent/hiring/<organizationId>/<clientId>/<vacancyId>`.
API: `/api/talent/hiring/<organizationId>/<clientId>/<vacancyId>`.

GET devuelve vacante, etapa, perfiles publicados, competencias, evidencias autorizadas,
agenda, propuestas, colocaciones, garantías e historial. `?export=1` descarga JSON solo
si el owner habilitó `export_allowed`; aplica exactamente el mismo filtro de publicación
y consentimiento. Nunca exporta email, teléfono, notas internas ni archivos de Storage.

POST acepta `action`, `requestId` UUID y `expectedVersion`, además de los campos
de `lib/talent/hiring/input.ts`. Cuerpo limitado a 64 KiB de bytes reales; origen
obligatorio del mismo sitio; identidad obtenida exclusivamente de `auth.getUser()`.
Conflicto de versión: 409. Mismo request y contenido: replay; distinto contenido: 409.
No cache compartida, secretos ni SQL crudo en respuestas.

| Capacidad | Implementación |
|---|---|
| Vacantes y estado | Foundation `talent_vacancies`, `talent_applications` |
| Finalistas, perfil y evidencia | Publicación explícita por aplicación; resumen autorizado con competencias y evidencias/entrevistas/roleplays. No copia archivos ni resultados educativos automáticamente |
| Ternas / shortlist | Listas separadas sobre `talent_shortlists/items`; máximo tres por terna; historial de selección |
| Colaboración | Comentarios, mensajes al reclutador, evaluaciones individuales, solicitudes de evaluación, incidencias y negociaciones persistentes |
| Comité | Participante verificado, decisiones por oferta, responsables requeridos para enviar |
| Entrevistas | Foundation `talent_interviews`, programación con zona/offset y cancelación |
| Oferta | Draft → sent → accepted/declined; retiro solo draft/sent. Registrar aceptación exige referencia de confirmación del candidato, solo staff; no representa firma electrónica |
| Contratación | Solo owner, oferta aceptada, fecha efectiva no futura; fee contractual validado; aplicación pasa a hired con evento del pipeline |
| Garantía | Activación tras verificar contrato/pago/ventana; reclamación por causa admitida y no excluida; revisión humana, nunca reposición automática |
| Cancelaciones | Retira ofertas pendientes y cancela entrevistas; no permite cancelar proceso con colocación activa; cerrar colocación anula garantía |
| Reportes | Comparación de competencias y exportación JSON autorizada |

## Autorización y extensión del contrato

No se cambian `lib/talent/core/**`, `lib/talent/server/authz.ts` ni migraciones propiedad
del frente 01. La extensión ejecutable y su rollback están en
`docs/talent/schema-proposals/hiring-room.sql` y `hiring-room.down.sql`.
Este PR se apila contra la rama de #455 para su revisión por el frente 01.
Debe adoptar/versionar la extensión y el nuevo flag antes de habilitarla.

Los clientes externos **no reciben** un rol `hiring_manager` ni membresías de vacante
del modelo interno: eso autoriza lecturas internas más amplias según foundation.
Se dan de alta exclusivamente en `talent_private.hiring_members`, con vínculo explícito
organización + cliente + usuario y rol viewer/reviewer/approver. Los usuarios internos
owner/recruiter mantienen sus permisos de operación, validados con membresía activa.
Suspender el perfil, pausar el cliente, desactivar la organización o quitar el vínculo
del cliente revoca el gateway.

Las tablas nuevas tienen RLS habilitada y ningún permiso para anon/authenticated.
El cliente nunca consulta tablas base: la única vía nueva es una RPC `SECURITY INVOKER`
ejecutable solo por service_role. El servidor pasa el actor verificado y la RPC repite
la autorización dentro de la transacción, bloquea el room y verifica relación
organización/cliente/vacante/aplicación. FKs compuestas refuerzan el aislamiento.
Esta extensión server-only de lectura requiere revisión explícita del frente 01:
la fundación original no contempla el rol cliente ni una proyección granular.

Una publicación requiere consentimiento vigente `sharing_with_client`; se comprueba
de nuevo al leer, exportar y modificar. Revocar publicación o consentimiento oculta
también los eventos asociados. Solo se presenta la proyección aprobada; ninguna
llamada a los módulos de assessment o simulaciones transmite sus datos internos.

## Preparación del entorno de QA

1. Aplicar foundation y la propuesta únicamente en una base desechable. El test usa
   PGlite y el stub de baseline de #455; no demuestra compatibilidad con producción.
2. Provisionar por herramientas internas verificadas `hiring_members` y `hiring_rooms`.
   Cada room debe coincidir con `talent_vacancies.client_id`; `primary_approvers` contiene
   usuarios con vínculo activo `approver`. No se ofrece autoalta por datos del navegador.
3. El contrato se registra por owner desde una fuente firmada y verificada, no por el cliente.
   Campos: `plan`, `signedReference`, `verifiedBy`, `feeBps`, `minimumFeeCents`, `days`,
   `maxReplacements`, `paidOnTime`, `eligibleReasons`, `exclusions`. Sin contrato no se
   permite registrar fee ni activar garantía. Solo una reposición en esta versión.
4. Habilitar en ese entorno `TALENT_ENABLED=1`, `TALENT_HIRING_ROOM_ENABLED=1` y flags
   por organización `talent.core`, `talent.hiring_room`. Ambos están apagados por defecto.
   Kill switch: `TALENT_FLAGS_DISABLED=talent.hiring_room`.
5. Staff publica mediante POST `action:publish`, `applicationId`, `profile` con
   `name`, `summary`, `competencies:[{name,score}]`,
   `evidence:[{kind,title,summary}]`. `kind`: interview/roleplay/work_sample.
   La API elimina propiedades ajenas al contrato; nunca acepta enlaces Storage.

Los importes propuestos Essential (12%, mínimo $18,000), Professional (18%, mínimo
$30,000) y Executive (25%, mínimo $60,000), y ventanas 30/60/90 días, se conservan como
**propuestas** en `commercial.ts`, separadas de un contrato efectivo.
Se calcula `max(ceil(salario mensual en centavos × 12 × bps / 10000), mínimo)`.
El contrato puede configurar otros valores; nunca se activa por nombre del plan.
Fuente: rama `proposal/garciloga-talent-2026-11-02`,
`docs/talent/2026-commercial-pricing-and-rollout.md` (borrador comercial, no contrato).
Fuente de puestos revisada: `lib/position-curricula/published.json`,
`lib/position-curriculum.ts` y `scripts/position-catalog.mjs`. No se inventan rúbricas
ni se transforma una puntuación en rechazo automático.

## APIs compartidas y entrega a consumidores

Cada mutación escribe su evento y outbox en la misma transacción; no hay pérdida
de evento si falla después la respuesta HTTP. No se realizan envíos externos.

`GET /api/talent/hiring/<org>/<client>/integrations` devuelve hasta 100 pendientes
al owner verificado; nunca a clientes. Envelope con `id`, `event_id`, `organization_id`,
`client_id`, `vacancy_id`, `topic` y `payload` (`contractVersion`, `eventId`, `applicationId`).
El consumidor usa `event_id` como clave de idempotencia y valida sus propios permisos:

| Consumidor | Eventos / lectura compartida |
|---|---|
| CRM | `talent.hiring.*`: cliente/vacante/aplicación para actualizar actividad; no infiere organización desde nombres |
| Evaluaciones / simulaciones | `assessment_request`, `evaluation`, `publish`: solicitud/revisión; publicación de resultados solo mediante perfil autorizado |
| Finanzas | `placement`, `cancel_placement`, `activate_warranty`, `claim_warranty`: consulta `talent_placements/warranties` del contrato 01; sin facturación automática ni reembolsos |

Tras persistir en destino, el consumidor confirma con POST a la misma API:
`{eventId: <id de fila outbox>, deliveryReference: <acuse del consumidor>}`.
El acuse vuelve a comprobar org/cliente; los fallos quedan pendientes para reintentar.
La entrega es al menos una vez: el receptor debe deduplicar por event_id.
Los módulos actuales de CRM/finanzas usan APIs administrativas específicas y no tienen
un contrato de ingestión Talent publicado. **Su suscripción/consumo efectivo sigue
pendiente de integración**; una fila outbox no se presenta como sincronización realizada.

## Verificación y límites

```
npm ci --ignore-scripts
node --experimental-strip-types --test tests/talent-hiring.test.mjs tests/talent-hiring-api.test.mjs
node --experimental-strip-types --test tests/talent-core-contract.test.mjs
node scripts/talent-foundation-db-check.mjs
npm run typecheck
npx playwright install chromium
node scripts/talent-hiring-browser-check.mjs
```

Windows puede usar `CHROMIUM_PATH` con el Chrome instalado. Evidencia en
`reports/talent-hiring/`. Navegador: componente React real, navegación adaptada y HTTP
simulado; no es E2E autenticado. Sesión/ruta: código real con sesión y transporte
Supabase sustituidos. SQL: ejecutado realmente como service_role en PGlite, incluyendo
aislamiento entre organizaciones y dos clientes del mismo tenant, revocación, versiones,
replay, cancelaciones, ofertas/aprobaciones, fee, garantía, outbox y rollback/reaplicación.

Antes de integrar/activar quedan: adopción del esquema por frente 01, baseline QA real,
advisors de seguridad, carreras con dos conexiones Postgres reales, sesiones autenticadas
de empresa, integración de consumidores y validación contractual humana. No se certifica
el shell global ni se ejecuta despliegue o build de producción. El workflow aislado
no utiliza secretos ni bases remotas. Ningún flag se habilitó fuera de tests locales.

CI remoto: el run `41600441067` falló antes de ejecutar pasos (`steps: []`, runner 0).
La causa no está confirmada; el conector no permite leer sus anotaciones.
No se presenta como CI aprobado. Evidencia en `reports/talent-hiring/github-actions.txt`.
