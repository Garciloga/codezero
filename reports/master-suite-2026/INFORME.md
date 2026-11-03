# Garciloga Master Suite 2026 — informe de implementación y QA

Fecha: 3 de noviembre de 2026. Repositorio: `Garciloga/codezero`.

**Continuación posterior:** [catálogo modular y licencias](modular/INFORME.md), código `20589445`, 130 pruebas PASS. La nueva migración QA sigue bloqueada por una confirmación caducada del conector, incluso después de la autorización expresa. El detalle siguiente conserva la evidencia del primer lote.

**Entrega parcial integrada en rama y QA; no certificación de las diez solicitudes.** Hay código funcional nuevo, migraciones aplicadas en QA y evidencia reproducible. No se fusionó el PR ni se modificó producción. Las funciones sin validación completa siguen marcadas como parciales o pendientes.

## 1. Inventario y estado inicial de las diez solicitudes

La auditoría usa el commit base `cf32eb7081d5d97687c6062a79209b4e3690deb4`, archivos versionados y consultas de esquema/RLS en `garciloga-qa`. No demuestra que cada capacidad existente esté habilitada en producción.

| # | Solicitud | Estado inicial encontrado | Cambios efectivos de este lote | Estado real de entrega |
|---|---|---|---|---|
| 1 | Página pública Suite | Implementado parcialmente: portada, navegación multilingüe, ejemplos, programas publicados, empresas y Talent ya existían. Faltaba una entrada Suite consolidada. | `/suite`, descripciones y públicos por solución en ES/EN/PT/FR, enlaces a rutas reales, precios y contacto; entrada desde portada, navegación y sitemap; metadatos actualizados. Talent se presenta según su habilitación existente. | Integrado en rama; navegador local PASS. Pendiente revisión editorial de todas las demás páginas públicas. |
| 2 | Centro global de comunicados | No se encontró un centro global equivalente. Existían mensajes empresariales y notificaciones. | Administración exclusiva del propietario, siete tipos, prioridad, color, borrador, programación, caducidad, segmentos global/empresa/grupo/rol/usuarios, edición, desactivación, previsualización textual, banner, lecturas y descartes; RLS e historial inmutable. | Backend y migración QA PASS. E2E autenticado de la interfaz y activación de superficie pendientes. No se delegaron permisos globales a administradores empresariales. |
| 3 | Stripe Tax e IVA | Implementado parcialmente: Checkout/Billing, webhooks con leases y fencing, conciliación de saldo y adaptadores Talent. La conciliación de saldo no era un desglose fiscal por factura. | Consulta privada del propietario de facturas Stripe: subtotal sin impuestos, descuentos, impuestos informados, total, cobrado, adeudo, moneda/estado/fecha, PDF, créditos y reembolsos; IVA solo si Stripe identifica la tasa como VAT. No se introduce 16% ni se cambia `automatic_tax`. | Adaptadores y regresiones PASS; consulta real requiere credenciales. Stripe Test Mode, conciliación fiscal persistida universal y cobertura completa de eventos pendientes. |
| 4 | «Tus primeros pasos» | Necesitaba corrección: finalización guardada en `localStorage`, sin ocultamiento persistente por cuenta. | Tabla y endpoint con RLS propia; ocultar tarjeta, completar guía, recuperar desde ayuda; error visible si no se guarda. Objetivo personal continúa en el dispositivo; no se toca progreso académico. | Persistencia por cuenta y aislamiento QA PASS. Cierre de sesión, nuevo inicio y segundo dispositivo en navegador autenticado pendientes. |
| 5 | CRM premium del propietario | Implementado parcialmente: pipeline, contactos, seguimiento, alertas, dirección general y fichas 360° existentes. | Se reutilizan esas vistas; enlaces a facturación real y notificaciones; página financiera exclusiva del propietario con MRR/ARR definido, suscripciones activas y desglose fiscal. | Mejora integrada. No se afirma rediseño ejecutivo completo, integración financiera por cada ficha ni cobertura universal de contratos/módulos. |
| 6 | Marketing y posicionamiento | Implementado parcialmente: suite de competencias, formación y decisiones ya comunicadas; catálogo publicado y marketing Talent con flags. | Copy Suite en cuatro idiomas; soluciones para personas/equipos, analítica y desarrollo, CTA real y disponibilidad Talent condicionada. Texto reutilizable incluido abajo. No se agregan puestos QA al catálogo publicado. | Integrado para las superficies modificadas. Auditoría editorial completa de documentación y dashboards restantes pendiente. |
| 7 | Refinamiento visual global | Implementado parcialmente: numerosas capas visuales, tema claro/oscuro y animaciones existentes. | Componentes nuevos reutilizan tarjetas/formularios; botones verdes y foco visible en las superficies Suite; adaptación móvil; corrección de `stopColor` del vector de marca sin alterar geometría ni animación. | Suite comprobada a 390/1440 px. No equivale a auditoría ni regresión visual de toda la plataforma, Android nativo o todos los temas. |
| 8 | Integración Talent | Implementado parcialmente: flags globales/tenant, red, operaciones, portal candidato, finanzas, rutas comerciales y pruebas existentes. | Talent incorporado al descubrimiento Suite con CTA condicionado; consulta comercial genérica puede registrar interés Talent sobre el mismo CRM. Se conservan autenticación, servicios y autorizaciones existentes. | Catálogo comercial integrado. No se sustituyó el billing Talent ni se demostró contratación modular universal de Talent. |
| 9 | Notificaciones de prospectos | Implementado parcialmente: bandeja y lecturas existentes; intake Talent firmado con protección frente a reenvíos. Contacto público usaba canales externos. | Trigger atómico de nuevo prospecto hacia propietarios activos; enlace directo a ficha; nuevo formulario contacto/demo/cotización condicionado a configuración; RPC con recibo persistente, actualización de contacto/empresa coincidentes y consentimiento/origen/solución en actividades. | HTTP→CRM aislado y SQL QA PASS, incluidos reintentos. Canal público nuevo requiere configuración; correos/WhatsApp externos no se convierten en leads automáticamente. No se añadieron proveedores pagados. |
| 10 | Contratación modular de todos los productos | Implementado parcialmente: planes, `account_entitlements`, complementos, seats, contratos, cupones y adaptadores separados. Hay intents de complementos todavía condicionados a readiness. | Se conserva la infraestructura y los precios. Este lote no cambia contratos ni derechos ni añade un segundo sistema de cobro. Las descripciones Suite son editoriales, no un catálogo de autorizaciones. | **Pendiente de implementación integral**: registro configurable único, mapeos comerciales y derechos unificados para todos los productos; upgrades/downgrades y ciclo completo deben verificarse antes de habilitar venta universal. |

## 2. Cambios y archivos

Inventario exacto de código: [changed-code-files.txt](changed-code-files.txt).

Entradas principales:

- Público: `app/(public)/suite/page.tsx`, portada y contacto; `suite-overview.tsx`, `suite-overview.css`, `suite-lead-form.tsx`, `lib/suite-catalog.ts`, encabezado y sitemap.
- Comunicados: `app/admin/announcements/*`, `app/api/announcements/route.ts`, `lib/announcements.ts`, `announcement-surface.tsx`, `announcement-banner.tsx/.css`; superficie integrada en `/inicio`.
- Onboarding: `app/api/welcome-preferences/route.ts`, `orbit-welcome-wizard.tsx`, acceso desde ayuda. Se mantienen las claves locales existentes y la guía voluntaria.
- Finanzas: `app/admin/direccion/facturacion/page.tsx`, `lib/stripe-financial-view.ts`; accesos desde dirección y CRM. Se limitan las lecturas y se muestran avisos de resultados parciales.
- Prospectos: `app/api/commercial/leads/route.ts`, `lib/suite-lead-intake.ts`, `lib/suite-leads-server.ts`, RPC y trigger de bandeja existente.
- QA: tres suites `tests/master-suite-*.test.mjs`, actualización de dos contratos de onboarding, `scripts/master-suite-browser-check.mjs`, dos pruebas SQL remotas y evidencias de esta carpeta.

Migraciones aplicadas únicamente en `garciloga-qa` (`lfbviwinvgcydgcpfezp`):

1. `supabase/migrations/20261103125656_master_suite_communications.sql`.
2. `supabase/migrations/20261103130043_master_suite_lead_intake.sql`.
3. `supabase/migrations/20261103131630_master_suite_audience_privacy.sql`: los destinatarios no pueden consultar las listas de usuarios objetivo; se verificó también con privilegios de columna en QA.

Las versiones coinciden con `supabase_migrations.schema_migrations` en QA. La CLI local no pudo crear su directorio de configuración en el filesystem de solo lectura; se conservaron las versiones canónicas generadas y registradas por el servicio al aplicar las migraciones.

Reversión preparada en `supabase/rollback/master-suite-2026.sql`. **No ejecutada**. Requiere exportar los datos nuevos y retirar primero las superficies de aplicación; no borra cuentas CRM ni contratos existentes. La reparación del historial de migraciones es una operación separada.

## 3. Seguridad y contratos de datos

- Las cinco tablas nuevas tienen RLS. `anon` no puede leer ninguna; `suite_lead_receipts` tampoco es legible por `authenticated`.
- Publicar/editar comunicados requiere propietario activo tanto en servidor como en políticas. Los roles empresariales no reciben derechos de propietario.
- La superficie de lectura de comunicados usa la sesión del usuario, no `service_role`; verifica publicación, ventana temporal, perfil activo, pertenencia y segmento. Las relaciones de grupo tienen FK compuesta por empresa/grupo. El banner serializa solo sus campos visibles. El panel propietario consulta los metadatos de segmentación mediante el cliente de servidor después de comprobar propietario y sesión; los destinatarios carecen de SELECT sobre listas de usuarios, rol, grupo o autor.
- Recibos de lectura/ocultamiento pertenecen al usuario. La base rechaza descartar avisos no descartables. Un crítico tiene borde y semántica de alerta diferenciados.
- Historial de comunicados solo legible por propietario; ningún cliente puede insertar, editar ni borrar sus versiones. El trigger de auditoría privado valida al actor y usa `search_path` vacío; no es RPC público.
- Intake comercial verifica origen configurado, token HMAC, antigüedad, tamaño, campos únicos, trampa de bots, consentimiento y límites. Solo el servidor determina actor/propietario. La RPC es ejecutable únicamente por `service_role` y comprueba propietario activo.
- Los reintentos usan recibos persistentes; solicitudes separadas del mismo correo/empresa reutilizan la cuenta y añaden seguimiento. La creación y el aviso al propietario forman parte de la misma transacción.
- No se almacenan datos de tarjeta. No se ejecutaron cobros, reembolsos, cambios de precios, registros fiscales ni migraciones productivas.
- Los precios inclusivos cuyo neto no se puede obtener del catálogo se excluyen del MRR y se señalan como revisión pendiente. No se suman monedas diferentes. MRR = precio recurrente mensual normalizado de suscripciones activas, antes de descuentos e impuestos exclusivos; ARR = MRR × 12. Es recurrencia contratada, no ingreso cobrado.

## 4. Pruebas y resultados

| Comprobación | Resultado | Evidencia y límites |
|---|---|---|
| TypeScript | PASS | `npm run typecheck`; [typecheck.txt](typecheck.txt). Repetido tras el ajuste de lecturas Stripe y privacidad de audiencias. |
| Regresiones seleccionadas + nuevas | PASS, 116/116 | [regression-tests.txt](regression-tests.txt). Incluye Stripe, Talent, intake comercial, onboarding, marca y localización. No es la totalidad de `npm test`. |
| Suite focal tras último ajuste | PASS, 8/8 | [focused-final-tests.txt](focused-final-tests.txt); políticas fiscales, RLS, ocultación de listas de destinatarios, recibos, deduplicación y copia. |
| Compilación optimizada Next.js | PASS | [next-build.txt](next-build.txt): compilación, TypeScript y 267 páginas generadas. Build local con el ajuste de botones verdes; usa configuración ficticia, sin acceso a producción. No sustituye la certificación completa de release. |
| PostgreSQL aislado | PASS | PGlite ejecuta SQL real: audiencias, fechas, permisos, recibos, auditoría, preferencias, contacto/demo/cotización y notificaciones atómicas. |
| Supabase QA, comunicados/onboarding | PASS | `supabase/qa/tests/master-suite-communications.sql`; propietario permitido, no propietario rechazado, audiencia, auditoría, crítico no descartable, recibos y preferencia. Fixtures con `ROLLBACK`. |
| Supabase QA, prospectos | PASS | `supabase/qa/tests/master-suite-leads.sql`: captura, reintento, reutilización de cuenta y notificaciones; fixtures con `ROLLBACK`. [qa-database-results.json](qa-database-results.json). |
| Chromium, Suite | PASS | Cuatro idiomas × anchos 390 y 1440 = ocho escenarios; sin desbordamiento horizontal ni excepciones de página; color de acción verde comprobado mediante estilo computado. Capturas `suite-<idioma>-<ancho>.png` y [browser-results.json](browser-results.json). Build optimizado local sin sesión. |
| API anónima | PASS | GET preferencias y POST comunicados rechazan con 401. Es control de acceso anónimo, no prueba de sesión propietaria. |
| Integridad de baseline | PASS | `node scripts/migration-baseline-check.mjs`: 61 hashes históricos conservados. No demuestra backup de datos ni restauración cloud. |
| Staging HTTP, primer commit | PASS | `/suite` HTTP 200 y presencia de título/enlace a precios. [staging-http-result.json](staging-http-result.json). |
| Stripe Test Mode real | BLOCKED | Sin credenciales Stripe de test vinculadas al runtime de esta tarea. Fixtures prueban los adaptadores; no se afirma conciliación contra transacciones Stripe de prueba. |
| E2E autenticado completo | BLOCKED | Sin sesión de prueba de propietario/empresas/candidatos en navegador. SQL bajo roles reales no lo sustituye. |
| Contratación universal y aislamiento de todos los módulos | PENDIENTE | No se implementó ni certificó un ciclo universal nuevo. Se conservaron los controles existentes. |
| Regresión visual integral/Android/animaciones de toda la app | NO EJECUTADA | Se conservaron fuentes de animación y tema; la cobertura de navegador corresponde a Suite. |

Durante la verificación se corrigieron la ausencia de archivos generados de localización y el atributo React `stop-color`. Tres contratos estáticos antiguos de onboarding prohibían cualquier `fetch`; se adaptaron al requisito explícito de persistencia, conservando la prohibición de consentimiento automático de notificaciones/biometría.

## 5. Bloqueos, pendientes y advertencias

1. La contratación modular universal (#10) requiere trabajo de código adicional; no se presenta como bloqueo exclusivamente externo. Priorizarla antes de comercializar todos los productos desde un único checkout.
2. Completar el circuito fiscal persistido y los eventos de crédito/reembolso de todos los adaptadores; ejecutar Stripe Test Mode con datos fiscales válidos, sin modificar registros legales ni clientes activos automáticamente.
3. Habilitar el formulario comercial únicamente después de configurar actor propietario y secreto en QA; no hay una credencial o propietario por defecto. Los canales externos de correo/WhatsApp no tienen ingestión nueva.
4. Ejecutar E2E autenticado de publicación, segmentación, lectura, ocultamiento, segundo inicio de sesión, CRM y candidato/reclutador/cliente. No se usó el laboratorio Nara como requisito de este lote.
5. Revisar el diseño y accesibilidad del resto de pantallas; no se certifican todos los dashboards, contrastes, temas o teléfonos por probar una ruta.
6. QA ya mostraba 124 avisos informativos de tablas con RLS sin políticas, 18 advertencias de funciones `SECURITY DEFINER` ejecutables por usuarios y protección contra contraseñas filtradas desactivada. La revisión posterior a la primera migración no añadió hallazgos para anuncios/preferencias. Tras las tres migraciones, el contador informativo es 125: se añade el recibo idempotente `suite_lead_receipts`, deliberadamente solo servidor y sin permisos para anon/authenticated. No aparecieron advertencias WARN nuevas para este lote. Son hallazgos a revisar, no prueba automática de explotación. En particular, tablas solo servidor pueden tener RLS sin políticas deliberadamente.

Referencias de remediación: [RLS sin políticas](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [funciones definer](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [contraseñas filtradas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

## 6. Commits, PR y despliegue

- Rama: `feat/master-suite-2026`.
- Implementación: `4d251bc4293d6734e2afb0b40f009e8b7d96d55d`.
- Ajuste de lecturas Stripe acotadas/paralelas y precisión del script de QA: `ec172fdf0b5a2e45e70492f1e9e27a0cc22b9f2f`.
- Botones verdes bajo las capas visuales existentes: `04c3f6f5536ece13b474dad52b45319c63a4b3cf`.
- Privacidad de segmentación y campos serializados: `0746c89bd8bfd6056ca317598a5a4687e78681a4`.
- Evidencia inicial: `4442d5e79eb1da4d98d374f2b2862474ce3b062e`; el commit final de evidencia se consulta en el historial del PR.
- PR: [Garciloga/codezero #482](https://github.com/Garciloga/codezero/pull/482), **borrador, sin fusionar**.
- QA DB: las tres migraciones aplicadas y verificadas. Producción DB: sin cambios.
- Primer staging: `dpl_5C11sNQ2vqeTEBXTCrXs3b1TDjY7`, commit `4d251bc4`, estado READY, `/suite` HTTP 200.
- Staging verificado del primer lote: `dpl_78ADt6TUjWQ9XAsn6wJPt84KhZYq`, commit `0746c89b`, URL `https://codezero-a22tv53wm-codezerov1.vercel.app`. Estado **READY**, `/suite` HTTP **200**; evidencia en [deployment-final.json](deployment-final.json). El estado GitHub `Vercel – codezero` es `success`; no implica que todos los workflows de CI hayan terminado.
- Producción web: no promovida. No se afirma que estas capacidades estén disponibles para clientes productivos.

La API rechazó `target=preview`. La revisión automática rechazó omitir el destino por riesgo de producción. Se consultó la documentación oficial y se utilizó el destino explícito **staging**, aceptado y confirmado por Vercel; no se eludió la restricción con una promoción productiva.

## 7. Activación y pasos concretos restantes

1. Revisar el PR y los SQL de QA. Mantener el borrador hasta resolver el alcance comercial pendiente y los controles de integración.
2. Para QA de comunicados, configurar `GARCILOGA_ANNOUNCEMENTS_ENABLED=1` en el entorno de QA. El panel de publicación sigue siendo exclusivo del propietario.
3. Para QA del formulario, conservar `GARCILOGA_OPERATIONS_ENABLED=1` y configurar `GARCILOGA_COMMERCIAL_FORM_SECRET` (mínimo 32 caracteres), `GARCILOGA_COMMERCIAL_CRM_ACTOR_ID` (propietario activo) y `NEXT_PUBLIC_APP_URL` correcto. No copiar secretos a archivos versionados. Probar contacto, demo y cotización antes de exponerlo comercialmente.
4. Proveer mediante el gestor de secretos el entorno Stripe Test Mode; completar escenarios de IVA inclusivo/exclusivo, exención, descuento, renovación, prorrateo, impago y reembolso. No activar impuestos automáticos sin comprobar las configuraciones y registros aplicables.
5. Consolidar contratos/planes/módulos configurables y derechos por tenant reutilizando el billing actual. Verificar compra, renovación, upgrades/downgrades/cancelación y aislamiento antes de anunciar venta universal de Talent y nuevos módulos.
6. Preparar release únicamente sobre un commit verificado, aplicar migraciones productivas después de backup/lectura de compatibilidad y promover con los controles disponibles. Este informe no ejecuta ni autoriza omitir esa verificación.

## 8. Texto comercial reutilizable

> Garciloga es una suite de desarrollo e inteligencia profesional para personas y empresas. Conecta formación especializada, práctica de decisiones, evidencias y seguimiento del aprendizaje para orientar el desarrollo de profesionales y equipos. Explora los programas publicados, compara soluciones y consulta los módulos y accesos disponibles para tu organización.

Para Talent:

> Conoce Garciloga Talent y consulta el alcance disponible de evaluación, búsqueda y servicios especializados de talento.

Reglas editoriales de este lote: identificar siempre los datos ficticios de las demostraciones; no equiparar indicadores de aprendizaje con desempeño laboral real; no prometer empleo, disponibilidad universal de módulos ni contratación de servicios sin configuración comercial comprobada.
