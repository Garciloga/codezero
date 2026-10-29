# Garciloga 360° — Handoff de bases a Claude (22 oct 2026)

## Qué contiene este lote

Carpeta `lib/roadmap-foundations/`: contratos TypeScript por bloques 1–6, catálogo de **39 pendientes** y política **fail-closed** de búsqueda externa; prueba de contrato `tests/roadmap-foundations.test.mjs`.

**Interpretación estricta:** `scaffolded` = diseño de interfaces y tipados, no módulo implementado, liberado, probado E2E ni disponible a clientes. Se evita crear rutas, botones, tablas, migraciones o API falsas. Las funciones de tenant/consent son utilidades locales, no sustituyen autenticación, permisos ni RLS.

## Trabajo de Claude por bloque

| Bloque | Ya iniciado en otro PR | Qué aporta esta base | Integración pendiente |
| --- | --- | --- | --- |
| 1 · UX y Android | #192, #193, #198 y trabajos móviles | Contratos de preferencias, tour por rol, misión rápida y evidencia móvil; UX-05/06/09/M01/M02 | UI real, controles nativos, persistencia por cuenta, 4 idiomas, QA físico |
| 2 · Academia | #194 | Tipos versionados de microlección, práctica, repaso, rúbrica y revisión | AC-02–08, deduplicación en servidor, evaluaciones, rutas y pruebas E2E |
| 3 · Empresa B2B | #195 y motores existentes | Plan formativo, credencial interna, feedback consentido e impacto | B3.2–3.8, SQL/RLS y auditoría multiempresa |
| 4 · Diferenciadores | #196 | SkillProof, Career GPS, Team Radar y Scenario Studio con evidencia y control humano | Motores, pantallas, pilotos privados y evaluación real |
| 5 · Expansión | #197 y servicios existentes | Conocimiento privado, oferta formativa, integración, movilidad **interna**, importación en staging | B5.2–5.8, moderación, entitlements, trazabilidad y conectores |
| 6 · Vacantes externas opcionales | Artefacto de Claude pendiente de evaluación | Tipo de vacante, política OFF, descuento futuro individual Pro = 20% **solo add-on** | Evaluar licencias/fuentes, backend y permisos, precio aprobado, Stripe Test, privacidad y QA |

## Orden recomendado de integración

1. Claude debe comparar primero estos contratos con los archivos existentes en `lib/` y las ramas de PR #192, #194, #195, #196, #197, #198 y #199; **no sobreescribir ni crear duplicados**.
2. Para cada submódulo: agregar validadores de entrada, modelo persistente/migración reversible en **Supabase QA**, RLS por organización y autorización server-side, servicios, interfaces y pruebas. Introducir feature flags OFF y activar solo tras aprobación.
3. Exigir idempotencia para evaluaciones, importaciones, renovaciones y webhooks; no entregar diplomas o decisiones de empleo basándose únicamente en prácticas.
4. Para B6, no usar fuentes de ofertas sin licencia y no mostrar búsqueda externa a empleados corporativos por defecto (menús, APIs, buscador, sugerencias o alertas). El sitio público sí puede anunciar «Próximamente». El acceso y el 20% deben validarse en backend y Stripe Test; **no crear precios, cobros ni checkout todavía**.
5. Validar Node + `npm run typecheck` + `npm test` + `npm run build` y E2E por rol, 2 organizaciones, ES/EN/PT/FR, 320/360/390/412 px, tablet y Android físico. Registrar SHA y PASS/FAIL/BLOCKED; no inferir QA de los tipos.

## Límites y reglas

- Esta rama es un apoyo aislado; no hacer merge directo a `main`, PR #76 (Zona de abordaje), ni desplegar.
- No tocar Stripe Live, datos o RLS productivos, identidad fiscal, clave privada, tokens, APK o suscripciones actuales.
- Prioridad comercial: **Workforce Development & Skills Intelligence Suite**, no ATS ni reclutamiento.
- Distinguir claramente movilidad interna B5 de vacantes externas B6. B6 es add-on opt-in: OFF corporativo, invisible a empleados sin aprobación; para cuentas individuales el descuento futuro Pro es 20% del add-on.
- El roadmap de Notion mantiene la fuente de verdad editorial; los PR conservan la fuente de verdad de código y evidencias.

## Verificación recomendada

Comando focalizado: `node --test tests/roadmap-foundations.test.mjs`. Luego ejecutar `npm run typecheck`, `npm test` y `npm run build` sobre la **SHA final del PR**. No declarar PASS hasta ejecutarlos.

## Checkpoint de partida

Base: `main` consultado el 22/oct/2026, commit `d2e580628ec5f942e81e5b9b1d3c2c900d24c45b`. Rama: `feat/roadmap-foundations-handoff-20261022`. El documento no debe actualizar porcentajes de avance por crear tipos.
