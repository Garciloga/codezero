# Fase 3 — Matriz comercial explicativa por plan

Fecha: 2026-11-04. Rama `feat/matriz-planes-20261104` apilada sobre Fase 2 (`feat/catalogo-capacidades-20261104`).

## Lo que se desarrolló
- `lib/plan-capability-matrix.ts`: reglas puras para mostrar la matriz Free, Starter, Pro y Enterprise **tomadas de los productos y fuentes existentes** en `lib/commercial-catalog.ts`, sin inventar nuevos precios, promesas ni inclusiones.
- `/teams/[organizationId]/mi-plan`: pantalla empresarial solo lectura, accesible únicamente a personas con `companyContext` y rol owner/admin.
- Consulta del contrato `organization_contracts` exclusivamente con la sesión de usuario `ctx.supabase`, delimitada a `organization_id`. Los errores, la falta de visibilidad o los estados inválidos se comunican como **Plan por verificar**; jamás se infiere Free.
- Diseño adaptable a PC y móvil con tabla horizontal desplazable, encabezados semánticos y contraste de alto contraste.
- Enlaces desde módulos, catálogo, ampliación empresarial y la navegación de empresa.
- Pruebas de contrato, catálogo, inclusiones sujetas a readiness, independencia de Talent, funcionalidad no vendible y aislamiento multiempresa.

## Estados de las celdas
| Estado | Interpretación, no privilegio |
|---|---|
| Plan base | Corresponde al producto comercial base |
| Inclusión declarada* | El catálogo aprobó la inclusión y el servidor reporta readiness; **no afirma acceso real, contrato ni despliegue** |
| Declarado · por habilitar* | Metadato de inclusión existente, pero no hay readiness validado |
| Cotizable si habilitado | Candidato para consulta de ampliación en el flujo comercial actual; **no significa checkout final exitoso** |
| Sin inclusión registrada | El catálogo no define la inclusión bajo esta base; **no es exclusión de contratos heredados** |
| Contratación independiente | Talent / Oportunidades se contratan en sus flujos propios, no en el plan general |
| Según contrato | Enterprise depende del contrato firmado; no se presumen inclusiones |

Ninguna celda aplica cambios al backend. Las cotizaciones reales, prorrateos, asientos y cualquier confirmación de compra siguen la validación actual del lado servidor y Stripe.

## Conciliación de funcionalidades
- Fase 2 definió 45 capacidades con IDs técnicos estables; no se comercializan automáticamente.
- Únicamente 3 capacidades Time Tracking tienen vínculo exacto documentado con el producto `time_tracking` y el entitlement `time_tracking`.
- Las demás capacidades se mantienen `reconciliation_required` o `planned`; se requiere confirmar un vínculo con la vía real de cobro, plan contratado, bandera de servidor, autorización de ruta y evidencia operativa.
- Las funciones internas Harkat, finanzas y QA **no** entran en el catálogo comercial de clientes.
- Enterprise interno Garciloga es explícitamente exento de cobros; la exención no evita permisos operativos.
- Talent On-Demand, Talent subscription, Oportunidades y contratos históricos continúan independientes.

## Sin cambios de producción
Sin migrations, nuevas tablas, cambios en Stripe, nuevos precios, licencias gratuitas, activaciones, cobros ni reasignación de roles. Este PR requiere compilar y verificar con datos reales autorizados en QA.

## Pruebas necesarias
```sh
node --experimental-strip-types --test tests/plan-capability-matrix.test.mjs tests/feature-catalog-navigation.test.mjs tests/suite-taxonomy-navigation.test.mjs tests/navigation-workspaces.test.mjs tests/commercial-catalog.test.mjs
npx tsc --noEmit
```
Y después comprobar manualmente QA owner, admin, manager, learner; contratos activos, expirados e invisibles para RLS; cobertura del flujo Talent legacy; menú responsive a 320, 768 y 1440 px.

## Próximo desarrollo
Construir un manifiesto de **criterios de activación** para cada familia: función, plan, bandera, licencia, rol, seat, dependencia y readiness. Reconciliar con las ofertas existentes por contrato, sin consolidar productos legacy hasta verificar qué condiciones fueron aceptadas por los clientes.
