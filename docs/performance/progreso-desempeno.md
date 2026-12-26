# Desempeño y Performance: progreso (auditoría del 9 de diciembre de 2026)

**Avance global: 98 %.** Las funciones están construidas y conectadas a base de datos, permisos y reglas de negocio. Lo único que falta son configuraciones del owner: precios de Stripe y activación del módulo.

Validación local, hecha porque GitHub Actions no ejecutó los jobs por un problema de facturación de la cuenta:
- `npm run build`: pasa.
- `tsc --noEmit`: limpio.
- Semgrep (`.security/semgrep.yml`): 0 hallazgos. El escáner de secretos no marca ningún archivo nuevo.
- `npm test`: 7835 pasan y 62 fallan. Esos 62 son exactamente los mismos que fallan en la rama base (localización global, anclas Git de Nara y otros).
- El único fallo que introducía este PR era la clasificación de datos de las tablas nuevas; ya está corregido.
- Migraciones: recorrido de humo en PGlite.
- E2E: no ejecutadas.

| Bloque | % | Estado |
|---|---|---|
| 1. Motor 90°/180°/360° | 100 | Terminado. Modalidad por ciclo validada contra el plan, ponderaciones que suman 100, participantes y asignaciones congeladas al publicar, bajas y cambios de puesto, y bloqueo de evaluaciones duplicadas. |
| 2. Centro 360° (`/desempeno/360`) | 100 | Terminado. Ciclos activos y archivados, constructor, participantes por equipo, departamento, puesto o toda la organización, autoasignación, KPIs, mapa de calor, exportación y auditoría. |
| 3. Confidencialidad | 100 | Terminado. Mínimo de 3 respuestas anónimas; resultados 360° ocultos hasta el cierre; resultados grupales solo con 5 o más personas; RLS restrictiva; `perf_audit_log`. Nadie revisa su propia recomendación de carrera. |
| 4. Evaluaciones externas | 100 | Terminado. Invitaciones por correo (outbox), individuales o en lote, ad-hoc, renovación (máximo 5), recordatorios diarios (cron), revocación, formularios configurables e integración al resultado global. |
| 5. Créditos Stripe 360° | 85 | Construido: ciclos incluidos por plan, checkout de pago único, webhook dedicado con emisión idempotente, consumo al publicar, vencimiento, reembolso, conciliación y panel. **Bloqueador:** los precios del catálogo están en estado `draft_not_billable`, así que la compra queda deshabilitada hasta configurar los Price IDs. |
| 6. OKR y planes | 100 | Terminado. Tipos de plan, responsables, aprobación del líder, check-ins, comentarios, evidencias (enlace o archivo privado con URL firmada), cierre, reapertura, archivado, alertas y seguimiento grupal (`/desempeno/planes`). |
| 7. Analítica histórica | 100 | Terminado. Vistas ejecutiva y de líder (`/desempeno/analitica`) con filtros, mapa de calor, evolución y participación; historial individual (`/desempeno/historial/[id]`); exportación CSV, Excel y PDF (impresión) auditada. |
| 8. Brechas → Academia | 100 | Terminado. Clasificación de brechas en crítica y relevante, recomendaciones del catálogo activo, asignación real (`learning_assignments`) con línea base, impacto antes/después y necesidades por equipo. |
| 9. Prisma, preparación de carrera | 100 | Terminado. Factores explicados, árbol de decisión, propuesta y revisión humana obligatoria con justificación, plan de carrera opcional e historial. |
| 10. UX, i18n y guías | 92 | Traducciones ES/EN/PT/FR de las pantallas nuevas (313 cadenas), PDF por impresión, navegación cruzada y foco/`aria` en controles. Las guías de Nara están escritas y validadas (`lib/usage-guides/performance.ts`) pero **no publicadas**, porque el módulo está apagado (ver bloqueadores). |

## Migraciones
- `20261209100000_perf_modality_engine.sql`: motor de modalidades, asignaciones, auditoría, ledger de créditos y recordatorios.
- `20261209110000_perf_external_plans_intelligence.sql`: evaluaciones externas, ciclo de vida de planes, Academia, analítica y Prisma.
- `20261209120000_perf_plan_evidence_storage.sql`: bucket privado `perf-evidence` y funciones auxiliares de rol.

Ninguna se ha aplicado en producción. Hace falta autorización expresa del owner.

## Bloqueadores reales
1. **Precios de los paquetes 360°.** Faltan las variables `STRIPE_PRICE_PERF360_{TEAM,BUSINESS,CORPORATE,ENTERPRISE}` y `STRIPE_PERF360_WEBHOOK_SECRET`. Para cobros en vivo también falta `GARCILOGA_PERF360_LIVE_CHECKOUT=1`. No se inventaron precios.
2. **Activación del módulo.** `GARCILOGA_PERFORMANCE_REVIEWS` y `GARCILOGA_PERF_EXTERNAL_FEEDBACK` siguen apagados. Al activarlos:
   - agregar `...performanceGuides` en `lib/public-usage-guides.ts`;
   - mover `desempeno` y `retro` a `guided` en `docs/nara/usage-guide-routes.json`;
   - sumar las preguntas de `docs/nara/usage-guide-questions.performance.json`.
3. **Remitente del correo.** Los correos externos usan `PERF_FEEDBACK_EMAIL_FROM`, o `GARCILOGA_OPS_ALERT_FROM` si la primera no existe.

## Integración con el dossier empresarial
El dossier (`/teams/[org]/person/[id]`) muestra el resultado global del ciclo: interno más externos con el peso del ciclo. Solo aparece cuando ya se publicó (cierre en 360°, mínimo de 3 respuestas).

## Siguiente actividad
Cuando el owner lo autorice: aplicar las migraciones en staging, configurar los Price IDs de Stripe en modo prueba y activar el módulo junto con sus guías.

## Verificación local en navegador — 2026-12-09

Stack local (Postgres 16 + GoTrue + PostgREST, sin Storage ni Stripe) con 15 usuarios reales de prueba.

Correcciones derivadas del recorrido:
- Pesos 360 por defecto suman 100; al activar externos se reparten sin superar 100.
- Asignaciones agrupadas por persona evaluada; bitácora con etiquetas legibles.
- Par evaluador ve el nombre de la persona evaluada.
- Nueva migración `20261209130000_perf_leader_hierarchy.sql`: `perf_is_leader` reconoce managers (toda la jerarquía) y supervisores (nivel 1). Antes solo owner/admin eran "líderes" (bug previo).
- Fecha límite de formación asignada sin desfase de un día.
- Plan de carrera: objetivo "Preparación para <puesto>", KR con nombre de competencia y avance inicial = línea base.
- 36 textos nuevos traducidos a EN/PT/FR.

Verificado (PASS en UI): ciclo 360 completo, confidencialidad, cierre, analítica, historial, brechas → Academia, preparación de carrera con revisión humana.
NO verificado: compra Stripe de créditos (sin precios aprobados ni cobros reales), subida de evidencias (sin Storage local), envío real de correos a externos. Tests: sin fallos nuevos frente a la rama base.

## Verificación local — 2026-12-10

- Bloque 6 (PASS en UI): colaborador envía el plan, líder aprueba (ve «Pedir cambios»), colaborador registra avance (3.1, progreso 25 % del KR y 5 % del plan), agrega evidencia por enlace y el líder publica retroalimentación. Mejora: el formulario de avance ahora es plegable por resultado clave.
- Bloque 7 (PASS): CSV y Excel del ciclo y de la analítica. Corregido: los números negativos salían como `'-0.29` (la protección contra fórmulas tocaba números) y en Excel los números venían como texto. Permisos: el líder solo exporta su equipo (mínimo 5), un colaborador sin equipo recibe solo encabezados, exportación de empresa = 403 para no administradores. PDF: la hoja impresa ya no incluye barra lateral, pestañas móviles, botones ni soporte.
- Bloque 4 (PASS): evaluación externa puntual, invitación, formulario público en móvil, envío, enlace de un solo uso, token falso rechazado sin revelar información, correo interno rechazado como externo. No probado: entrega real del correo.
- Bloque 10: guías listas en `lib/usage-guides/performance.ts`; siguen sin publicarse a propósito porque el módulo está apagado en producción (regla del manifiesto de Nara). Se publican al activar el módulo.
- Pendiente por política: compra de créditos con Stripe (sin precios aprobados) y subida de archivos de evidencia (sin Storage local).

## Estado en producción — 2026-12-10

- PR #904 fusionado en `main` (commit `779c181`). CI de GitHub no corrió (problema de facturación de GitHub Actions); validación local: `tsc` OK, tests de Nara y contratos de datos 30/30, sin fallos nuevos frente a la base.
- Migraciones aplicadas en Supabase de producción: `20261209100000_perf_modality_engine`, `20261209140000_perf_legacy_open_cycles_backfill`, `20261209110000_perf_external_plans_intelligence` (en dos partes), `20261209120000_perf_plan_evidence_storage`, `20261209130000_perf_leader_hierarchy`.
- El ciclo 180° abierto (anterior al motor) se migró: 2 participantes y 3 asignaciones; sus 2 evaluaciones y el plan activo quedaron intactos. Bucket privado `perf-evidence` creado.
- Variables en Vercel (solo producción): `GARCILOGA_PERFORMANCE_REVIEWS=1` y `GARCILOGA_PERF_EXTERNAL_FEEDBACK=1`. `GARCILOGA_PERF360_LIVE_CHECKOUT` sigue sin definir: no hay cobros reales.
- Despliegue de producción `dpl_2sY98pmhPSNNK5pTq7odr8veF8At` en estado READY, sirviendo garciloga.com. Sin errores de ejecución en la primera hora.
- Guías de Nara publicadas (`/guias/ciclos-de-evaluacion-90-180-360`, `/guias/evaluadores-externos`).
- Pendiente: aprobar precios de los paquetes de créditos 360 y crearlos en Stripe; probar en producción la subida de evidencias y la entrega real de correos a externos; comprobación manual de `/desempeno` con una cuenta de administrador.
