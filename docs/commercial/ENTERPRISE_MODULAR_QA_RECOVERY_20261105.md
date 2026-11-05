# Garciloga Enterprise Modular — Recuperación de QA (5 nov 2026)

**Rama:** `feat/enterprise-modular-pricing-proposal-20261105`, PR #589. Todo pendiente de validación. No desplegar, no modificar pagos, no declarar paridad con producción.

## Comparación de esquema: confirmada mediante consultas SOLO LECTURA

| Objeto en public | QA garciloga-qa | Producción codezero |
| --- | --- | --- |
| organizations | Existe, RLS | Existe, RLS |
| organization_memberships | Existe, RLS | Existe, RLS |
| profiles | Existe, RLS | Existe, RLS |
| platform_internal_organizations | **Falta** | Existe, RLS |
| enterprise_modular_quotes | **Falta** | Falta |
| enterprise_modular_quote_revisions | **Falta** | Falta |
| enterprise_quote_commit | **Falta** | Falta |

Se comprobó que las tres tablas compartidas tienen RLS habilitada en ambos entornos. La ausencia de `platform_internal_organizations` en QA impide probar la identidad del propietario tal como está diseñada hoy. El SQL del PR permanece bajo `docs/commercial/sql/*REVIEW_ONLY.sql` — no se ejecutó sobre ninguna DB.

Para repetir la verificación sin consultar datos de clientes: `docs/commercial/sql/enterprise_modular_readiness_READONLY.sql`.

## GitHub Actions

Los trabajos previos CodeZero CI, Security, Release certification y Enterprise modular proposal validation reportan fallo. El conector devuelve listas de pasos vacías para los jobs consultados, y anteriormente sus registros no pudieron recuperarse. **No se puede afirmar la causa** ni que los tests y TypeScript estén aprobados. Reintentos anteriores no solucionaron la ausencia de diagnóstico. No usar el estado READY de Vercel como sustituto de autorización y flujos operativos.

## Ruta de validación alternativa sin depender de Actions

Con un checkout del PR #589 en un equipo con Node 22+:

```bash
npm ci
npm run test:enterprise-modular:offline
```

El nuevo script `scripts/enterprise-modular-offline-check.mjs` ejecuta once archivos de tests con el runner integrado de Node, y luego `tsc --noEmit`. Si faltan dependencias, no se ejecutan tests o falla TypeScript, devuelve error. No usa secretos, red, servicios conectados, Stripe, Supabase, GitHub ni despliegues. **Aún no se ha ejecutado** ese comando aquí sobre un checkout íntegro; es una ruta reproducible, no una certificación ya realizada.

Los checks del repo no sustituirán posteriormente las pruebas de PostgreSQL, la seguridad por tenant y la simulación de cobro en Stripe Test.

## Correcciones de seguridad en el PR

- La ficha del propietario ahora compara también `status`, moneda `MXN`, intervalo `year` y exclusión de IVA antes de mostrar una cotización como verificada.
- Pruebas adicionales de paquetes duplicados y cotizaciones con importes que exceden la capacidad segura del entero.
- Los botones de aprobación/rechazo siguen desactivados en producción y su persistencia requiere las verificaciones actuales de QA.

## Secuencia de reconciliación recomendada

1. Resolver diferencias de migración del entorno QA con la rama más avanzada (sin copiar ni sustituir datos de producción).
2. Revisar y corregir, si fuese necesario, el SQL `REVIEW_ONLY` según esquema efectivo; validar primero sobre DB local/desechable.
3. Ejecutar casos DB: restricciones de rol, RLS, FK, idempotencia, CAS simultáneo, aislamiento multitenant, monto alterado y expiración.
4. Revisar `get_advisors` de seguridad/performance después del cambio; los avisos generales de QA ya existentes no son atribuibles a estas tablas ausentes.
5. Ejecutar comando offline y conseguir build limpio; recuperar CI cuando Actions vuelva a funcionar.
6. Probar portal en web, PC, Android, claro/oscuro; integrar a clientes solo lo aprobado, sin habilitar pagos ni módulos incompletos.
7. Stripe Test, facturas, webhooks e idempotencia; Live requiere aprobación comercial final independiente.

## Alcance de esta sesión

Se realizaron únicamente consultas de metadatos y de advisors Supabase, y cambios en la rama de GitHub. **No se instaló esquema, no hubo accesos a datos personales, no se ejecutó SQL de escritura, no se fusionó ni desplegó.**

## Actualización: verificación aislada y endurecimiento (5 nov 2026)

- Corregido el controlador QA de aprobar/rechazar para conservar el mismo `request_key` después de errores de red al reintentar exactamente la misma solicitud.
- El endpoint de decisiones ahora consulta el evento persistido con esa clave, organización, revisión, tipo de decisión e identidad del propietario. Si existe, devuelve un reconocimiento de **reintento verificado** sin escribir otra revisión. Para rechazos, comprueba también el motivo registrado.
- El SQL de revisión ahora rechaza comandos y snapshots JSON con campos obligatorios nulos/ausentes mediante `IS DISTINCT FROM` y controles explícitos de claves. Esto evita el comportamiento permisivo de los `CHECK` SQL cuando la condición resulta `UNKNOWN`.
- Pruebas estáticas del PR ampliadas para cubrir estos invariantes.
- Verificación **local parcial**: se recrearon los dos módulos TypeScript puros de precios y ciclo de vida a partir de su contenido de GitHub en un entorno aislado de Node.js 22; se ejecutaron **cinco smoke tests, todos superados**, y `tsc --noEmit` sobre esos dos módulos terminó sin errores. Este resultado **no certifica** la rama completa, JSX/Next, RLS, SQL, pagos ni compilación.
- Se ejecutaron ocho comprobaciones estructurales en las fuentes actuales del PR mediante el conector de GitHub y todas cumplieron.
- Los trabajos de GitHub Actions siguen reportando fallo, con descarga de logs 404 `BlobNotFound`; la causa precisa no pudo determinarse.
- **No se tocó Supabase, Stripe, Vercel o `main` en esta actualización.**

## Actualización posterior — visibilidad de precios y reintentos

1. **Oferta no aprobada oculta por defecto.** `lib/enterprise-modular-preview-server.ts` y la política pura asociada requieren simultáneamente un sandbox válido y `GARCILOGA_ENTERPRISE_MODULAR_PREVIEW=1`. La página `/teams/[organizationId]/cotizador-modular`, el endpoint de simulación y su acceso desde Mi plan usan esa condición. En producción, el interruptor no tiene vía de activación.
2. **Pruebas de política:** `tests/enterprise-modular-preview-gate.test.mjs` comprueba sandbox habilitado, bandera ausente, Vercel producción, referencia de Supabase productivo y URL de base equivocada. Se incluyó en Actions y en el runner offline. Tres pruebas dinámicas equivalentes ejecutadas localmente con Node 22 en una copia aislada del código pasaron; todavía falta ejecutar la prueba del repositorio íntegro.
3. **Reintentos de decisiones más estrictos:** el SQL de revisión solo reconoce un `request_key` existente si también coinciden la revisión previa, la solicitud, la cotización, el propietario/actor y, para rechazos, el motivo. No existe segundo evento para esa misma decisión.
4. **Origen de operaciones administrativas:** el endpoint sensible de decisiones requiere que la cabecera Origin coincida exactamente con el origen solicitado; no acepta alternativamente un dominio externo configurado.
5. **Estado:** DDL y RPC siguen siendo `REVIEW_ONLY`; no se modificó ninguna base. GitHub Actions continúa sin evidencia de ejecución correcta; evitar fusionar o desplegar hasta completar las comprobaciones esenciales. La autorización real de precios y cobros permanece separada.
