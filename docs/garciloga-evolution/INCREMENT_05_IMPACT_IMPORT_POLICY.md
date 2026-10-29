# Garciloga Evolution · Corte 5 — Analítica segura, preview y activación

**Origen:** PR #293 DRAFT. **Rama:** feat/garciloga-evolution-master.
**Estado:** desarrollo aislado; no merge, no despliegue ni escrituras SQL remotas.

## F3 · Analítica de impacto

Archivo nuevo: `lib/future-modules/learning-impact-service.ts`.

El contrato exige:
- actor con sesión actual y rol owner/admin de la organización exacta;
- cohorte fija incluida en una lista previamente autorizada (sin filtros ad hoc);
- fuente identificada `HUMAN_REVIEWED_PAIRED_ASSESSMENT`, revisión y fecha válidas;
- conjunto íntegro de participantes y al menos cinco observaciones emparejadas verificadas;
- salida agregada solamente, sin identidades ni filas de origen;
- información estrictamente formativa: diferencia en puntos porcentuales, NO causalidad ni ROI.

Los fallos por falta de permisos, grupo pequeño o fuente incompleta responden igual: `NOT_AVAILABLE`. No existe todavía un lector conectado a una fuente real de evaluaciones humanas emparejadas. Por eso los hitos F3-02 y F3-03 permanecen **parciales** y no hay una función publicada ni datos mostrados al usuario.

## F4 · Previsualización de importaciones

Archivo nuevo: `app/api/evolution/import-preview/route.ts`.

- Solo API POST autenticada de sandbox con `GARCILOGA_EVOLUTION_IMPORT_PREVIEW=1`.
- Solo dueño o administrador de la organización activa, desde membresía consultada bajo la sesión actual.
- Origen mismo sitio, JSON, 64 KB como máximo, hasta 100 empleados por preview, cuota de solicitudes.
- Reutiliza `previewStaffImport` y `prepareStaffImportPlan`.
- Los errores regresan solo número de fila/columna/código; nunca correos ni nombres del archivo.
- Una vista previa válida produce huella SHA-256, id de lote efímero y caducidad en una hora.
- **No guarda el lote** ni lo aprueba, no crea empleados, no invita, no escribe registros ni concede permisos. Los hashes no son tokens de autorización.

F4-04 está **parcial**: solo existe la API de preview. Pendiente: API de aprobación durable, CAS, migración y ejecución transaccional segura, UI y auditoría.

## F5 · Política central de encendido

Archivo nuevo: `lib/roadmap-foundations/evolution-feature-policy.ts`.

- F1 SkillProof, F2 Career GPS y F4 Import Preview ahora usan la misma función `evolutionFeatureEnabled`.
- Exige un entorno sandbox validado con URL exacta de base, `CODEZERO_ENVIRONMENT`, `CODEZERO_WORKSPACE_SANDBOX` y que Vercel no sea producción.
- Requiere el flag individual correspondiente.
- F3/F5/F6 permanecen siempre desactivados.
- La política de feature flags NO sustituye Auth, RLS, las reglas de datos ni una certificación.

Se cierra **F5-03** como hito de código compartido. Prisma con consecuencias diferidas sigue reservado.

## Evidencia y límites

- Suite local focal ejecutada con Node 22.16: **33/33 PASS** sobre copias aisladas de módulos, más pruebas de la política de activación y del contrato de impacto.
- Analítica: 4/4 pruebas locales y TypeScript `--strict --noEmit` focal PASS.
- Política: 3/3 pruebas locales.
- Se añadieron pruebas de contrato a GitHub para el servicio de impacto, el preview de importación y las banderas centralizadas. **No ejecutadas desde checkout completo**.
- `npm test`, build de Next, RLS en Supabase, concurrencia PostgreSQL, UI real, Android y E2E: **NOT RUN**.
- **Progreso:** 10/25 hitos = 40%; +4 puntos respecto al corte 4; siete hitos parciales. Este porcentaje evalúa los hitos de código de la rama, no preparación para producción.

## Próximo corte

1. Diseñar fuente RLS de mediciones humanas emparejadas sin abrir filtros que permitan inferir identidades.
2. Montar persistencia de intención de importación con CAS, aprobación actual y auditoría; no comenzar creación de usuarios hasta probar el esquema descartable.
3. Reconciliar procedencia de SkillProof con una fuente que incluya revisor, sello de revisión y revocación. Solo entonces programar sus RPCs.
4. Construir UI Orbit X de previsualización administrativa y sección Analytics, manteniendo ambas restringidas a sandbox.
