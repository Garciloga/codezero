# Harkat / Talent / Evaluaciones — Centro de headhunting empresarial

**Desarrollo:** rama \`feat/harkat-headhunting-control-center-20261103\`. No despliegue LIVE ni migración de producción por este cambio.

## Alcance y flujo

- **Harkat** \`/admin/crm/headhunting\`: cartera consolidada por organización vinculada al CRM o con solicitudes Talent. Lista la solicitud, honorarios propuestos, acuerdos aceptados/propuestos, candidatos presentados con consentimiento, evidencias revisadas, facturas LIVE abiertas/pagadas y próximos seguimientos. La vista usa únicamente fuentes existentes; los honorarios no se clasifican como ingresos. Los importes de distintas monedas nunca se suman. La rentabilidad se muestra como **no calculable** hasta tener costos reales atribuibles por encargo, netos y conciliación bancaria.
- **Talent · Mesa privada**: reutiliza \`/admin/talent/sourcing\`, \`/admin/crm/talent\` y \`/admin/crm/talent/operaciones?case=<id>\`. Las personas son incorporadas exclusivamente por el propietario autorizado, con bases legales y consentimientos verificables. No se habilita inscripción pública, postulación espontánea ni bolsas de empleo.
- **Evaluaciones** \`/admin/crm/evaluaciones?case=<id>\`: vista por encargo y candidato con comparación exacta de competencias **declaradas** frente a competencias del brief. Esto NO es una puntuación de idoneidad. Presenta casos, roleplays, sesiones completadas y evidencias revisadas del expediente existente. El propietario escribe recomendaciones justificadas y privadas, que se insertan como **nuevas versiones** append-only en \`talent_employer_assessment_recommendations\`.
- **Integración:** cada encargo tiene vínculos entre Harkat, Talent y Evaluaciones; sólo datos necesarios para la función. Los clientes siguen usando sus rutas empresariales previas, nunca la zona de operación interna.

## Semáforo determinista de atención

- **Rojo:** factura LIVE de servicio con pago fallido/disputa, seguimiento activo vencido o solicitud nueva sin cotizar por más de 24 horas.
- **Ámbar:** nueva solicitud aún sin 24 h, cotización sin aceptación, acuerdo a verificar tras aprobación, factura LIVE abierta, búsqueda sin candidatos presentados.
- **Verde:** sin reglas activadas; no implica certificación, validación del candidato ni decisión automática.
- La prioridad es operativa, no un diagnóstico algorítmico de la persona. El reloj es inyectable para pruebas y las reglas están en \`lib/harkat/headhunting-signal.ts\`.

## Persistencia, privacidad y cautelas

- \`supabase/manual/20261103_talent_employer_assessment_recommendations.sql\` crea una tabla privada, con RLS y **sin permisos directos** para \`anon\` ni \`authenticated\`. Sólo API servidora con \`service_role\` y verificación de propietario real, sin sesión de soporte.
- La API \`POST /api/admin/crm/evaluaciones\` requiere petición de navegador confiable, límite de tasa, expediente candidato ligado al encargo, consentimiento particular y vigente para compartir, y evidencia revisada o sesión completada antes de emitir cualquier valoración distinta de preliminar. Ningún dictamen se entrega automáticamente a empresas ni desencadena oferta/contratación.
- Los campos de fortalezas y brechas tienen que registrar criterios observables del puesto. No utilizar datos protegidos, salud, edad, género, origen o inferencias sensibles.
- La vista de comparación presenta nombres y habilidades sólo con consentimiento vigente; sin él, oculta identificación y bloquea nuevas recomendaciones.
- No se altera Stripe, no se envían correos, no se genera CFDI y no se hacen cobros.
- Si falla una fuente en Harkat, la vista no simula conteos cero. Límites de lecturas impiden tratar una cartera de más de 500 encargos como total contable. Las cifras de pagos Stripe no demuestran liquidación bancaria.
- El total de costos por cliente y margen verdadero requiere un siguiente desarrollo de asignación de horas, gastos, honorarios de terceros y comisiones Stripe, además de conciliación por moneda.

## Validación

1. Preparar Vercel Preview contra la rama exacta y **Supabase QA**, jamás credenciales productivas para pruebas.
2. Aplicar la migración \`20261103_talent_employer_assessment_recommendations.sql\` en QA; comprobar existencia de tabla, RLS, grants y acceso denegado a \`anon\`/\`authenticated\`. Mantener intacta producción.
3. Ejecutar \`npm run typecheck\` y \`node --experimental-strip-types --test tests/harkat-headhunting-intelligence.test.mjs\` (incluido en \`test:visual:fullhd\`/prebuild).
4. Ejecutar E2E autenticado \`npx playwright test --config=playwright.talent-employer.config.mjs\` en preview y commit SHA exacto, con owner, empresa, outsider y candidato sintético. Incluye \`intelligence.spec.mjs\`, que verifica fronteras de propietario. Confirmar que el expediente de recomendaciones se guarda sólo después de consentimiento y evidencia revisada, versiona y no aparece al empleador.
5. Probar manualmente modos claro/oscuro/personalizado y diseños 390/768/1440 px; validar caracteres largos, filtros por empresa, estados Stripe, vencimientos, accesibilidad y permisos.
6. Antes de producción, comprobar que los esquemas Talent existentes estén desplegados y que las nuevas rutas no expongan datos. Los pagos LIVE y timbrado fiscal no se modifican mediante este PR.

## Pendientes de conciliación y ampliaciones sin cifras inventadas

- Registrador de costos reales por encargo: `supabase/manual/20261103_talent_employer_case_costs.sql`, `/admin/crm/headhunting/costos?case=<id>` y API `POST /api/admin/crm/headhunting/costs` implementados en QA; RLS, permisos y trigger de inmutabilidad auditada verificados. Requiere E2E antes de producción.
- Falta conciliación definitiva de horas, comisiones Stripe, reembolsos, gastos indirectos y liquidación bancaria antes de llamar rentabilidad final.
- Centro de cotizaciones/contratos descargables por organización, con aprobaciones, dependencias y documentos legales revisados.
- Reportes de evaluación descargables y presentación controlada de recomendaciones al cliente con consentimiento y revisión explícita.
- Alertas de operaciones con asignación, SLA ajustable y notificaciones opt-in.


## Informe ejecutivo privado por empresa
- Nueva ruta exclusiva del propietario: `/admin/crm/headhunting/empresa/[organizationId]`, enlazada en cada tarjeta de cliente Harkat.
- Agrupa encargos, prioridades, acuerdos, presentaciones autorizadas al momento de registrar, evidencias revisadas, cobros LIVE, costos y seguimientos próximos.
- **Sin nombres, correos, CV ni dictámenes individuales**, sin links compartibles con empleadores, sin cambios automáticos a Stripe ni a Talent.
- Controla RLS en las fuentes, sesión owner, organización de la URL y referencias de casos de esa organización. Los límites de lectura obligan a marcar los totales como parciales y no aptos para cierre contable.
- Vista responsive e impresión exclusiva para uso interno; pruebas de contrato y E2E de acceso denegado añadidas, todavía sin E2E autenticado PASS.

## Prueba de integridad en Supabase QA
- Ejecutada en transacción reversible sobre `garciloga-qa`: alta de empresa y solicitud **ficticias**, registro de costo, intento rechazado de modificar importe (violación de restricción), anulación auditable e intento rechazado de sobrescribir anulación.
- Resultado de SQL: `QA_TRANSIENT_COST_LEDGER_INSERT_IMMUTABILITY_VOID_PASS`. Tras `ROLLBACK`, **0 empresas y 0 costos de prueba persistidos**.
- Esto verifica integridad de esquema, **no sustituye** una E2E autenticada de interfaz, permisos ni Stripe TEST. La base QA aún no contiene solicitudes, candidatos, evidencias ni facturas sintéticas para recorrido funcional completo.


## Protección de integridad entre encargo y evaluación
- Migración complementaria QA: `20261103_talent_assessment_request_link_integrity.sql`; índice único `(request_id,id)` sobre enlaces de Talent y FK compuesta de dictámenes `(request_id,link_id)` a la misma pareja.
- Prueba de transacción reversible **PASS**: dos encargos ficticios de la misma organización, candidato sintético, dos versiones internas válidas, intento de combinar la recomendación del caso B con el vínculo del caso A **rechazado por FK**.
- Resultado: `QA_TRANSIENT_ASSESSMENT_VERSIONING_CROSS_CASE_FK_PASS`; tras `ROLLBACK`, **0** organizaciones y recomendaciones de prueba persistidas.
- Este resultado valida integridad de Postgres; **no es** una certificación E2E autenticada de web, aceptación real de consentimiento ni un resultado de Stripe.


## Evaluaciones: criterios empresariales, consentimientos vigentes e historial
- Comparación ahora incluye **unión de competencias del catálogo oficial y del brief empresarial**, sin duplicados por mayúsculas o acentos; identifica el origen y distingue habilidad declarada de competencia probada.
- La consulta de candidatos se restringe a los `candidate_id` asociados al encargo, no consulta masivamente toda la red. Un enlace profundo al encargo sigue siendo válido aunque exceda las primeras 500 solicitudes.
- La vista permite desplegar **todos** los criterios observables de la rúbrica y el historial completo de dictámenes humanos, con fundamento, evidencias, fortalezas y brechas; solo los visualiza el propietario mientras exista permiso vigente.
- Nueva migración complementaria `20261103_talent_assessment_current_consent_gate.sql`: trigger `BEFORE INSERT` que bloquea recomendaciones si el enlace de caso no está aceptado, fue revocado, o no existe consentimiento `talent_pool` activo. Utiliza bloqueos `FOR SHARE` para impedir carreras con revocación concurrente.
- **QA SQL transaccional PASS:** inserción con ambos permisos, bloqueo de enlace `invited`, bloqueo por retiro de consentimiento general; `QA_ASSESSMENT_INSERT_CONSENT_GUARDS_PASS` y cero residuos tras `ROLLBACK`.
- Esta prueba de seguridad SQL no reemplaza E2E autenticada. **Las cuatro migraciones QA** (recomendaciones, integridad entre caso y vínculo, consentimiento vigente, costos) siguen **sin aplicar en producción**.


## Control de liberación · QA sin GitHub Actions
- `npm run test:visual:fullhd` incorpora la prueba estática/determinista de Harkat y Evaluaciones.
- Suite autenticada existente: `playwright test --config=playwright.talent-employer.config.mjs tests/talent-employer-qa/intelligence.spec.mjs`, con estados owner/empresa/outsider y variables `TALENT_EMPLOYER_QA_APPROVED=1`, `TALENT_EMPLOYER_PREVIEW_ONLY=1`, `TALENT_EMPLOYER_QA_BASE_URL` configuradas para la rama preview. No permitir producción ni datos reales de candidatos.
- El error de consentimiento revocado detectado **en el momento de INSERT** (código SQL 23514, trigger de consentimiento) se informa como HTTP 409, no como error genérico del servidor.
- Pendiente: pruebas Playwright autenticadas (el entorno QA no tiene aún casos sintéticos persistentes y los jobs de GitHub Actions terminan sin steps/logs). Vercel `READY` verifica compilación y contratos del prebuild, **no certifica** el flujo E2E.
