# Garciloga · congelamiento funcional y plan de cierre — 12 octubre 2026

**MANDATO DEL PROPIETARIO.** Trabajar HOY 12/oct en A01–A20, C01–C25 y V01–V09; reservar B01–B10 para MARTES 13/oct, preservando el resto del backlog comercial de B11–B18 en seguimiento HOY documental. Esta autorización cubre **solo diseño, desarrollo, pruebas, documentación y revisión en BORRADOR**. Prohibidos merge a main, despliegue productivo, Stripe Live, migraciones/SQL productivos, compras, publicación externa, envío de correos y activación de flags.

## Resumen de evidencia existente antes de este lote
- Fuente de integración: [PR #64](https://github.com/Garciloga/codezero/pull/64), HEAD inicial `9d9ca51df8b03d106f69b23d44507d35be08e0f6`. CI #38228032059 SUCCESS, Security #38228032193 SUCCESS; navegadores Chromium/Firefox/WebKit en CI. Son pruebas automáticas, **no** prueba real Auth, multiempresa, Android físico o cobranzas.
- Supabase de producción activo, pero **ninguna rama aislada habilitada** al consultar; prohibido probar escrituras de tenants ficticios contra producción.
- A01–A09: revisión de rúbricas versión `proposal_2026_10_12_v1`; briefs 9/9 con conformidad editorial anterior; **dictámenes individuales 0/9**. No inventar firma humana.
- Vercel Hobby devolvió `api-deployments-free-per-day` al intentar preview en el proyecto correcto. No evadir cuota con merge.
- PR #59 de cobros se mantiene fuera de #64. No habilitar periodos de pago ni actualizar tarifas.
- Módulos P/O/D/R/Q se conservan como componentes / políticas / fixtures sintéticos y algunos UI protegidos. No equivale a integraciones finales públicas.

## Diseño mínimo de cierre por dependencias
1. **Seguridad aislada:** reservar Supabase Test dedicado, producir dos organizaciones ficticias Alfa y Beta, 2 alumnos, manager Alfa, reviewer Beta, support, owner. Implementar permisos con *origen DB confiable*, no `user_metadata`. Probar SELECT/INSERT/UPDATE/DELETE propios y de otro tenant, grants revocados, invitaciones, reset autorizado, aislamiento Storage y acceso a reportes; guardar solo IDs sintéticos y resultados, nunca tokens.
2. **Aprendizaje real:** una ruta piloto de Customer Success de inicio a fin: registro → elección de puesto → lecciones → decisiones con efectos → entrega distinta por etapa → rúbrica servidor → revisión humana independiente del alumno → estado privado → reporte → reintento. No elevar un resultado por escribir «terminé». Una sola ruta bien concluida prima sobre doce ampliaciones.
3. **Académico:** revisión del propietario para pertinencia profesional de cada A01–A09; registrar por expediente `revisor`, `versión`, `fecha`, `aprobado/cambios/rechazado`, `motivos`, `evidencias`. Distinguir aprobación de rúbrica del revisor de una entrega humana diferente del alumno. ES/EN solo después de revisión; PT/FR con bloqueo contextual.
4. **Informe:** fortalezas sustentadas por al menos dos observaciones; falta de evidencia cuando no haya datos; límites explícitos (no psicometría ni predicción laboral); revisión de errores críticos; plan educativo 7/30/90. Manager solo accede con grant específico y consentimiento.
5. **Usabilidad:** responsive, Android web Chrome, teclado, lector pantalla, accesibilidad, persistencia de preferencias, sesión/recarga. APK firmado **no se distribuye** sin prueba física completa.
6. **Operación:** runbooks, ensayo de backup/restore, trazabilidad de incidentes, rate-limit 429 de invitaciones, soporte, métricas privadas, continuidad, comprobación de flags OFF y rollback antes de liberar.
7. **Productos adicionales C01–C25:** hoy se **inventarían y congelan** sin crear características nuevas; solo remediaciones necesarias y reutilización en la ruta piloto. Fuera del piloto no pueden marcarse «hechos» por existir una clase o fixture.

## Matriz de aceptación comprobable
| Gate | Evidencia de pase | Estado al inicio |
| --- | --- | --- |
| Código y compilación PR #64 base | sha exacto, unitarias, TypeScript, build, 3 navegadores, security | Aprobado en HEAD anterior; revalidar si hay commit |
| Auth/RLS real | Sesiones firmadas de Alfa/Beta y matriz CRUD negativa | **Pendiente** |
| Progreso y evaluación | Alumno de prueba completa ruta sin atajos y persistencia verificada | **Pendiente** |
| Revisión A01–A09 | 9 dictámenes por expediente sobre versión fija | **0/9, pendiente** |
| Privacidad y consentimiento | Evidencias expuestas solo a asignados con grants y revocación | **Pendiente** |
| Android físico | Web móvil y APK firmada solo para distribución posterior | **Pendiente** |
| Idiomas | ES/EN revisados por ruta; PT/FR no afirmados como completos | **Pendiente** |
| Pagos | Stripe Test, seats, webhooks idempotentes, RPC periodo pagado | **MARTES; pendiente** |
| Release | Preview proyecto correcto, smoke y rollback, aprobación de propietario | **Bloqueado / pendiente** |

## Norma de estatus
- `INVENTARIADO`: listado, no desarrollado.
- `CÓDIGO_BORRADOR`: fuente presente en rama, puede carecer de conexión a la app.
- `QA_AUTOMÁTICA`: pruebas en commit identificado, no suple test real.
- `QA_AISLADA_REAL`: sesión Auth y RLS con usuarios/organizaciones distintos comprobados.
- `DICTAMEN_HUMANO`: revisor da fallo explícito de caso, versión y evidencia.
- `LISTO_PARA_DESPLIEGUE`: todos los gates aplicables aprobados y autorización separada.
- `PUBLICADO`: existe release productivo verificado (prohibido hoy).

Estado de este documento: **BORRADOR**. Registro de trazabilidad (72 identificadores A/B/C/V): [manifiesto de cierre](./garciloga-cierre-scope-20261012.DRAFT.json). Revisión académica: [expediente V01–V09](../../academy/garciloga-V01-V09-owner-review-20261012.DRAFT.md).
## Segundo desarrollo en BORRADOR — test real de Auth/RLS entre empresas · <mention-date start="2026-10-12"/>

Se preparó `scripts/garciloga-real-tenant-readonly-check.mjs` y su regresión `tests/garciloga-real-tenant-readonly-check.test.mjs`: exigen explícitamente entorno `sandbox`, referencia Supabase separada de producción, dos JWT distintos de cuentas ficticias y dos assignments existentes (Alfa/Beta). Bloquean `VERCEL_ENV=production` y el ref productivo, prueban perfil propio, aislamiento de membresías y asignaciones mediante tokens reales. **Solo lecturas; no usan service_role, no crean cuentas y no guardan credenciales.**

**Importante:** sin sandbox aislado ni fixtures reales, esto es un **harness preparado, NO un test real aprobado**. La prueba en CI verifica que el script falla cerrado; no acredita autorizaciones de INSERT/UPDATE/DELETE, soporte, invitaciones, revocaciones o reinicios. Esas fases siguen siendo necesarias antes de activar funcionalidad empresarial.


## Dictamen académico A01/V01 del propietario · 12/oct/2026

**Rúbrica Customer Success APROBADA para el expediente en BORRADOR**, versión `proposal_2026_10_12_v1`, revisor propietario de Garciloga, observaciones: «Sin observaciones adicionales». Ahora **1/9 rúbricas individuales aprobadas**, V02–V09 pendientes. Mantener las nueve sondas de calibración con veredicto `PENDING` (no equivale a revisión de entregas). No modificar calificaciones, matrícula, progreso, certificación, acceso, idioma ni producción. Ningún gate técnico queda liberado automáticamente.

## Cierre del dictamen conjunto A02–A09 · 12/oct/2026 · 9/9 rúbricas aprobadas

**Confirmación individual del propietario para A02, A03, A04, A05, A06, A07, A08 y A09: APROBAR**, todas sobre versión `proposal_2026_10_12_v1`, fecha CDMX 12/oct/2026, observaciones «Sin observaciones adicionales para las seleccionadas». Se conserva A01 aprobada anteriormente, sin sobreescribir la fecha, texto ni revisor. **Total 9/9 rúbricas individuales aprobadas; A01–A09 continúan DRAFT_ONLY/Coming soon.** No se aprobó la calibración de ninguna respuesta de alumno: 9 sondas siguen PENDING; ninguna credencial ni calificación cambia. Siguen bloqueados Auth/RLS aislado real, pruebas E2E, idiomas, APK, migraciones, Stripe Test y autorización expresa de publicación. CI deberá pasar de nuevo en el SHA final. Las referencias históricas a 0/9 o 1/9 de secciones previas documentan el estado de aquellos cortes, no sustituyen este estado vigente.
