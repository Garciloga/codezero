# Frente 07 — Hiring Room y Offer Desk

**Draft. No certificado. Producción y activación: BLOCKED.** Refs #441, #455, #459, #458, #463.

Base de implementación: `feature/talent-05-assessment`, `e91f1b9f1e27d919a6ae13ed3fb292744f76ec3b`.
Se revisaron la épica, fundación e informe de integración, PR 05/06, árbol del repositorio,
búsquedas de Hiring Room/Offer Desk y ramas talent-07. No se encontró una entrega 07 previa.
La rama se apila sobre 05 para reutilizar su comité real; no incluye/copía sus motores.
El informe #463 se leyó al SHA `1486e48c7488d2c30d6e91c8365e1b3e5d4125bf`.

## Comportamiento y límites

- `/talent/[organizationId]/hiring`: navegación ES/EN/PT/FR, catálogo de vacantes/postulaciones/ofertas con alcance, finalistas, comité y ofertas.
- Una Hiring Room es una shortlist de la fundación, única por vacante, con acceso explícito. HM necesita además asignación vigente a esa vacante. Los roles se vuelven a consultar por operación, sin confiar en metadata del usuario.
- Solo se incorporan postulaciones existentes en etapa shortlisted y de la misma vacante. Una decisión humana registra motivo, actor y referencia al comité existente; no rechaza ni mueve automáticamente la postulación.
- Las opiniones permanecen internas en `talent05_committee` y se deliberan también en su workbench. La única modificación en 05 devuelve el UUID que su inserción ya genera. Las proyecciones de empresa excluyen opiniones, motivos internos, respuestas, notas y documentos completos.
- La autorización granular de evidencia la da exclusivamente el candidato vinculado: fuente/revisión concreta, sala, destinatario actual, expiración y estado de consentimiento. La sala almacena referencias, nunca otro expediente, transcript o motor de scoring.
- La lectura revalida processing/sharing/assessments, participación, consentimiento usado para la concesión y destinatario; vuelve a comprobar referencias después de montar la proyección. Retirar y volver a conceder consentimiento no revive concesiones anteriores en el flujo probado. La vista INVOKER del adaptador deniega timestamps ambiguos del ledger 01; no crea otro ledger.
- No hay enlaces públicos ni URLs firmadas reutilizables. Respuestas privadas no-store. La pestaña oculta borra datos; la visible refresca cada 15 s y aborta peticiones a los 5 s. Esto tiene un límite de actualización de hasta 20 s, **no revocación instantánea de píxeles ya renderizados**. Cada nueva operación se deniega en servidor inmediatamente tras la revocación confirmada.
- Portal candidato: lectura/respuesta exclusivamente a ofertas propias presentadas; se comprueba el vínculo incluso con rol dual. Los borradores nunca son visibles. El candidato puede autorizar/revocar referencias propias, sin obtener acceso al contenido interno de evaluaciones.
- Los selectores de navegación usan registros existentes; los controles administrativos y de concesión granular aún reciben referencias UUID. Su integración de selección/navegación desde el portal 04 y directorio de personas queda para composición 12. No se declara un journey comercial terminado.

## Contrato aditivo propuesto

`lib/talent/hiring/contracts.ts`: `talent.hiring.v1` sobre foundation **1.0.0**. No se cambia a escondidas la versión compartida.
`scripts/talent-07/schema.sql` es una **propuesta QA**, no una migración productiva ni una migración aplicada remotamente.
Precondiciones: foundation exacta + extensión 05. Frentes 01/12 deben adoptar/versionar esta extensión y acordar permisos antes de activarla.
El preflight rechaza ofertas legacy no draft: requieren reconciliación y backfill legal explícitos de sus condiciones, nunca una versión fabricada durante la aceptación.

Estados foundation de oferta intactos: draft, sent, accepted, declined, expired, withdrawn. `review_status` agrega draft/review/authorized mientras status permanece draft.
`version` cerca cualquier transición; `terms_version` identifica condiciones inmutables. Cambiar condiciones exige una nueva versión y borra autorización.
Autoriza otro owner distinto de quien redactó; publicar exige autorización vigente y postulación ya en offer. El movimiento a offer corresponde al flujo humano de pipeline existente.

`publish` es una **acción humana explícita para presentar en el portal**. No envía correo, SMS ni mensajes a terceros. No hay integración con proveedores de comunicaciones.
Una oferta ya presentada no se edita: se retira y se prepara una nueva. Una aceptada no se retira mediante este contrato; cualquier rescisión requiere otro proceso jurídico.

Cada comando incluye actor verificado en servidor, tenant, offer/application, expectedVersion, termsVersion, requestId y motivo.
La RPC se ejecuta como INVOKER y está revocada a public/anon/authenticated; solo el servidor puede invocarla.
Revalida perfil, membresía/rol o vínculo candidato y consentimientos antes de atender incluso reintentos.
Bloquea primero la postulación y después la oferta; compara versión, revisa el reloj después de adquirir el bloqueo y conserva el índice foundation de una aceptación por postulación.
El mismo requestId+actor+contenido devuelve el resultado confirmado; reutilizarlo con otro contenido da conflicto.
Una aceptación que espera hasta después del vencimiento confirma expired, sin outbox. El evento de expiración registra el comando humano que lo detectó.

Se restringe escritura directa del marcador Hiring Room y del feedback humano; un trigger exige vacante coincidente incluso por acceso SQL directo.
Tablas nuevas con RLS deny-by-default; términos, eventos, decisiones y outbox solo tienen select/insert para service_role.
La concesión room_access es visible únicamente para su propio usuario. No se conceden permisos globales a candidatos/HM sobre consentimientos/evaluaciones.

## Adaptadores 05/06

- **05:** consume revisión humana inmutable, rúbrica y `report()` existente. La DTO allowlist conserva versión, digest, autor, revisión editorial, cobertura, puntuación y competencias. Excluye justificaciones literales, respuestas, documentos y notas. El adaptador para `exportClient()` también está disponible; no reutiliza `dossier()` como proyección externa.
- **06:** consume `talent_assessments.notes` con schema `talent.simulation.evidence.v1`, tenant/application, autor/revisor, versión, fingerprints y rúbrica. Conserva `synthetic:true`, revisión experimental y límites. No copia transcript ni recalcula scoring. Se ejecutó con una fixture extraída de `support-prudent-v1.json` de #458, SHA `cec679f42def7e150c241aaba5b1140dc77f8759`, conservado en la fixture; solo se ligaron identidad/tenant al laboratorio.
- Los resultados y límites fuente conservan su idioma original; los controles y estados de oferta tienen ES/EN/PT/FR. La localización editorial de límites fuente queda pendiente de sus autores.

## Handoff 08

La aceptación y un único `talent07_accepted_outbox` se confirman en la **misma transacción**.
Payload `talent.offer.accepted.v1`: eventId, organizationId, applicationId, candidateId, vacancyId, offerId, termsVersion, acceptedAt.
La versión aceptada se referencia por FK; no se inventan fee, garantía, fecha efectiva de contratación ni membresía.

08 debe implementar `PlacementConsumer.consume()` con inbox `UNIQUE(eventId)` y creación/vinculación de placement en una sola transacción.
Una repetición devuelve el mismo placement; un mismo eventId con payload distinto se rechaza. Ack solo después del commit; error mantiene pendiente el evento.
No hay worker que envíe mensajes, cree una colocación o escriba finanzas desde 07. La conexión de consumidor real está **BLOCKED** hasta adopción del contrato por 08/12.

## Ejecución independiente de Nara

```sh
npm ci --ignore-scripts
npm run typecheck
npm run test:talent
npm run test:talent:db
npm run test:talent:05
npm run test:talent:07
CHROMIUM_PATH=/usr/bin/chromium npm run test:talent:07:browser
npm run test:talent:07:concurrency
GARCILOGA_BUILD_CPUS=2 npm run build
```

Para browser sin Chromium del sistema: `npx --no-install playwright install chromium`; omitir CHROMIUM_PATH.
Concurrencia requiere Docker local: crea su propio PostgreSQL 17 con imagen fijada por digest, sin red ni puertos publicados; lo destruye en finally.
Los tests SQL usan baseline stub de 01; navegador usa handler/servicio/SQL reales con sesión y transporte sustituidos. No prueban Supabase Auth real.
`.github/workflows/talent-07.yml` automatiza QA aislada, sin Nara ni secretos productivos. Su ejecución remota se consulta por separado y no se presupone.

Resultados ejecutados, hashes y matriz para 12: `evidence/`, `capabilities.json`, `qa.json`. Ningún PASS de otro autor se atribuye a esta rama.

CI remota: el run 07 `41605123046` del commit de implementación `6ffaccc36f0b0cb53827634165ce935b72202217` terminó failure sin ejecutar pasos. GitHub anotó que el job no inició por pagos recientes fallidos o límite de gasto insuficiente. No se modificó billing ni se reintentó el run. `evidence/remote-ci.json` conserva la anotación; esto es BLOCKED de infraestructura, no PASS remoto. El run 05 `41605122775` también figura failure sin pasos; no se presume su causa por analogía.

## Bloqueos antes de certificar

1. Adopción del contrato por 01/12, aplicación en baseline Supabase QA real, advisors y Auth/PostgREST/RLS reales, suspensión/roles duales y revocación bajo sesión autenticada.
2. Foundation ordena consentimiento por timestamp e UUID aleatorio. Se reprodujo el empate y 07 lo deniega de forma conservadora (11.º bloque SQL). Timestamps suministrables y orden autoritativo aún requieren contrato de secuencia/identidad del ledger en 01, con pruebas de todos los consumidores, incluido export 05. Mantener flags OFF hasta reconciliarlo.
3. Consumidor 08 e inbox/ack reales, reinicio y reintento después de caída; integración Candidate Experience 04 y navegación empresarial de 02.
4. Auditoría de accesibilidad con axe, lector de pantalla, orden completo de teclado y errores, dispositivos físicos. La prueba actual verifica foco y ausencia de overflow; no certifica WCAG.
5. Los motivos de deliberación se mantienen internos. Compartir comentarios requeriría un contrato explícito, revisión y consentimiento propios; no reinterpretar opiniones internas como contenido para empresa.

## Pendientes legales

Jurisdicción y empleador contractual, remuneración/bruto/neto/periodicidad/divisa, prestaciones y condiciones suspensivas;
plazos y zona horaria; qué constituye presentación y aceptación jurídicamente válida; firma o autenticación reforzada;
retirada, vencimiento, contraoferta y rescisión tras aceptación; conservación de versiones/consentimiento y derechos ARCO;
aviso de privacidad/transferencias, garantías e igualdad de trato. `legal_version` es trazabilidad de un borrador, no aprobación jurídica.
No se afirma cumplimiento STPS, validez de firma ni contratación vinculante. No hay cobros a candidatos ni cambios Stripe.

## Reversión

Mantener `TALENT_ENABLED`, `TALENT_HIRING_ENABLED` y flags org core/shortlists/assessments/offers OFF por defecto.
Si una QA falla, apagar `TALENT_HIRING_ENABLED`, retirar navegación y revertir exclusivamente el commit 07; no tocar main, flags de otros frentes ni historial 05.
No ejecutar down de foundation: destruiría datos ajenos. La propuesta SQL solo se probó en bases desechables, que se eliminan al terminar.
Si se adopta en un QA persistente, exportar y verificar restauración de ofertas/términos/eventos/outbox y concesiones antes de diseñar rollback SQL con 01/12.
No borrar condiciones aceptadas ni eventos para revertir UI. Producción requiere plan propio; esta entrega no aplica migraciones, no despliega ni fusiona.
