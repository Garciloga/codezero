# Fase 8 — Growth & Career, Pasaporte Profesional y compra separada de Oportunidades

Implementación 2026-11-04. Rama `feat/conciliacion-growth-pasaporte-20261104`, basada en `feat/conciliacion-formacion-inteligencia-20261104` (PR #579).

## Objetivo y alcance
Conciliar las **siete capacidades restantes** de Skills Passport + Growth & Career usando las rutas y políticas heredadas. Una capacidad con prerrequisitos verificados **no es un derecho comercial**, y la existencia de una ruta no garantiza que esté operativa en un entorno determinado.

| Función | Ruta | Prerrequisitos del nuevo preflight | Comprobaciones que conserva la ruta |
|---|---|---|---|
| Pasaporte profesional | `/pasaporte` | Cuenta activa y membresía autenticada | `accountNavigation`, evidencia personal, lecturas con RLS; formación por puesto opcional |
| GrowthPlan personal | `/plan-90` | `roleTrainingEnabled()` | Evidencias personales y recomendaciones, sin marcar un plan simulado como persistido |
| Plan de desarrollo del equipo | `/teams/:org/growth-plan` | Líder + `roleTrainingEnabled()`; dependencia del plan personal | `trainingPlanContext`, personas visibles y oferta de aprendizaje autorizado |
| Movilidad interna | `/growth/mobility` | `roleTrainingEnabled()` | `trainingPerson`, miembros activos, datos de puesto agregados, preferencia personal privada |
| Mentoría individual | `/mentoring` | `workspaceEnabled()` + correo confirmado en Auth + tablas de mentoría legibles por servidor | `socialSession`, aprobación/horarios/disponibilidad, confirmación administrativa; solicitar **no implica cobro automático** |
| MentorMatch | `/teams/:org/mentor-match` | Miembro activo + `growthAdvancedEnabled()` | Preferencias voluntarias, `suite_mentor_preferences`, `my_colleagues`, consentimiento individual y doble aceptación |
| Oportunidades personales | `/oportunidades` | `workspaceEnabled()` + `opportunitiesEnabled()` | `hasOpportunitiesAccess` y `account_addons`, validación del pago y pantalla de contratación si falta derecho |

### Oportunidades: no simular acceso comercial
`growth.opportunities.view` usa `commercialEntry:'personal_opportunities'` y nunca retorna `permission_verified` ni `legacy_prerequisites_verified` por el solo hecho de que existe una ruta. Si se cumplen sus flags, retorna el estado especial `purchase_path_available`: la página puede presentar **consulta del acceso o contratación independiente**. El API agrega `purchasePath`, separado de `verified` y `routePreflight`.

La ruta concreta decide la inclusión personal o complementaria según `hasOpportunitiesAccess(session)`, que comprueba la situación del perfil y `account_addons.status/paid_until`. No se creó una excepción de plan empresarial, se modificó la facturación ni se generaron enlaces Stripe.

### Mentorías: consentimiento e infraestructura
El preflight de mentorías personales deriva `emailConfirmed` de `ctx.user.email_confirmed_at` verificado en servidor; no usa `user_metadata`. Si el correo no está confirmado, devuelve `email_confirmation_required`.

`lib/mentoring-storage-preflight-server.ts` sigue la misma arquitectura de servidor que `socialSession` y hace tres consultas `SELECT HEAD LIMIT 1` (sin datos ni escritura) a `mentoring_profiles`, `mentoring_slots`, `mentoring_requests`. Si falta una tabla o se produce un error, retorna `verification_unavailable` en vez de anunciar mentoría disponible. Se llama solamente para la capacidad pertinente por el endpoint puntual; el inventario completo la evalúa cuando se carga la suite.

MentorMatch interno permanece una operación diferente, sin equivalencia a sesiones personales de pago ni divulgación de preferencias sin consentimiento.

## Evidencia QA / producción (metadatos SQL, solo lectura)
Se inspeccionaron las relaciones siguientes en ambos proyectos. **Sin consultar datos de personas ni modificar esquema**:

- **Existen con RLS en QA y producción:** `account_addons`, `certificates`, `learning_development_plans`, `skillproof_proofs`, `suite_career_targets`, `suite_mentor_preferences`.
- **Ausentes en QA y presentes con RLS en producción:** `mentoring_profiles`, `mentoring_slots` y `mentoring_requests`.
- Diferencia pendiente detectada en fase 6: `organization_messages` ausente en QA y presente en producción.

Los resultados de inspección **no certifican** la eficacia del control de permisos para un actor concreto, el estado de una reserva ni la vigencia de una suscripción. Las migraciones para paridad QA se deben localizar, validar e integrar aparte, no reconstruir con SQL improvisado.

## Cobertura acumulada y pendientes
- **48** capacidades en catálogo.
- **3** derechos comerciales `time_tracking` exactamente conciliados.
- **39** capacidades con reglas de prerrequisitos de ruta; incluye la ruta de contratación separada de Oportunidades, que no se califica como derecho concedido.
- **6** restantes: cuatro funciones Talent con reglas comerciales y de consentimiento autónomas + Time Off y Documentos laborales, todavía planificadas en este inventario.
- **42/48 = 87.5% de clasificación de rutas/permisos**. Esto no es porcentaje de avance del producto, pruebas completadas, cobros activos ni funcionalidad desplegada.

## Pruebas
Se añadió `tests/growth-passport-capability-preflight.test.mjs` y se actualizaron las pruebas de fases 4–7 para soportar 39 reglas, 14 estados, confirmación de correo y verificación de estructura de mentoría.

Pendiente ejecutar `node` / `tsc` en una compilación real del PR y pruebas autenticadas para:
- Empleado, manager, owner/admin y miembro con varias organizaciones.
- Confirmación de correo, sesión activa y baja.
- Mentoría sin slots, slots sin disponibilidad, preferencias consentidas/no consentidas, ausencia de tablas en QA.
- Cuenta sin complemento `opportunities`, pago activo/vencido, inclusión personal Enterprise y ruta de compra.
- Pasaporte con y sin evidencias, datos compartidos sin consentimientos y privado por defecto.
- Móvil/PC, estados vacíos y ES/EN/PT/FR.

Comandos:
```sh
node --experimental-strip-types --test \
 tests/growth-passport-capability-preflight.test.mjs \
 tests/advanced-learning-intelligence-preflight.test.mjs \
 tests/evidence-people-preflight.test.mjs \
 tests/legacy-capability-preflight.test.mjs \
 tests/capability-decision.test.mjs \
 tests/feature-catalog-navigation.test.mjs \
 tests/plan-capability-matrix.test.mjs
npx tsc --noEmit
```

## Integración y límites
No se aplicaron migrations, no se tocaron tablas/RLS, pagos, precios, contratos, endpoints operativos ni licencias. La capa sigue siendo informativa y las rutas actuales mantienen los controles de consentimiento, pagos, membresía y permisos.

**Siguiente etapa:** conciliar Talent como conjunto separado de servicios, órdenes y autorizaciones (sin confundirlo con una bolsa de empleo); Time Off y documentos laborales deberán mantenerse fuera de las reglas hasta que sus rutas estén validadas. Unificar y certificar los PR #573–#580 por etapas, no asumir despliegue por haber creado un PR apilado.
