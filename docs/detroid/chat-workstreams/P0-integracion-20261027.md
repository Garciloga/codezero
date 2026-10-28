# P0 · Prisma / Detroid · Integración segura (27 octubre 2026)

## Alcance y aislamiento
- Base: PR #262, rama detroid, SHA fd8be3ca651be71040e143ce688a525cc404cf45.
- Rama exclusiva: feat/detroid-p0-integracion-gates-20261027.
- **Sin merge, despliegue, migración remota ni cambios de producción o Stripe.**
- Código: `lib/detroid/p0-integration-gates.ts`.
- Pruebas: `tests/detroid-p0-integration-gates.test.mjs`.

## Contrato P0 de reconciliación
El integrador del Frente 6 debe construir un candidato en una rama aislada y adjuntar evidencia **real** por SHA, entorno y ruta de reporte para:
1. Conciliar seis frentes, verificar conflictos y dependencias.
2. TypeScript completo.
3. Build Next.js completo.
4. Regresión unitaria (incluye contratos 1–5).
5. Sesiones Auth reales, bajas y revocación.
6. RLS multiempresa con sujetos de organizaciones distintas.
7. PostgreSQL: concurrencia y CAS en conexiones independientes.
8. Integridad académica: revisión humana y no autoconceder competencias/certificados.
9. E2E navegador/responsive con identidad auténtica.
10. Android físico/distribución (antes de afirmar compatibilidad móvil final).

`assessP0Integration` trata ausencia, FAIL, BLOCKED, NOT_RUN, duplicados, SHA ajeno, metadatos inválidos y evidencia mayor a 7 días como **no listo**. Los resultados sólo señalan `readyForReview`, nunca permiso de fusionar/desplegar. La autenticidad de los reportes debe comprobarse externamente: ninguna función pura puede verificar por sí sola logs, membresía o RLS.

## Plan de integración
- P0-01: inventario de los HEAD de los frentes 1–6, comparación contra detroid, propietarios de archivos y colisiones; sin cherry-pick automático.
- P0-02: integración en orden 1 motor → 2 capítulos → 3 competencias → 4 corporativo → 5 UI → 6 certificación; conciliar contratos de lectura y escritura entre cada par.
- P0-03: sesión, membresía, aislamiento/consentimiento fail-closed para escenarios, academia, laboratorio y pasaporte; cero promoción automática de niveles.
- P0-04: pruebas reproducibles por SHA y reporte de los diez gates, con errores/pendientes visibles.
- P0-05: sólo tras resultados reales, revisar el PR #262 y solicitar la aprobación explícita para la siguiente fase. Mantener DRAFT hasta entonces.

## Estado de esta contribución
Validador puro y diez pruebas focales; **no conectado aún a pipelines ni servicios reales**. La reconciliación de seis ramas, SQL/Auth/RLS remoto y E2E deben ejecutarse en el entorno de integración. El 27% base de Detroid se conserva hasta validación del denominador ampliado.
