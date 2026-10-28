# Garciloga 360° · Motores para módulos futuros — Lote 1 (22 oct 2026)

**Estado:** código de dominio preparado, no funcionalidad liberada. Diseñado para integrarse después con los contratos del PR #200 y las pantallas Garciloga Executive. Sin tocar producción, PR #76, Stripe Live ni tablas Supabase existentes. No es un motor de reclutamiento.

## Archivos y propósito

- `lib/future-modules/skillproof.ts` (bloque 4): valida evidencias verificadas distintas, revisores diferentes del titular, procedencia de la misma empresa y fechas coherentes. Entrega un candidato a **revisión humana**, NO una credencial emitida.
- `lib/future-modules/career-gps.ts` (bloques 3–4): calcula brechas de nivel 0–4 con explicaciones y unidades de aprendizaje. Si faltan tres evidencias revisadas, reporta *nivel desconocido*, NO nivel cero, y no recomienda contratar/despedir empleados.
- `lib/future-modules/learning-impact.ts` (bloque 3): media y diferencia de puntos porcentuales de aprendizaje para pares verificados; suprime grupos con menos de cinco pares. Sin identificadores personales en la respuesta; NO calcula ROI financiero ni causalidad.
- `lib/future-modules/bulk-import.ts` (bloque 5): previsualiza un lote de empleados, detecta correos/IDs duplicados y fórmulas maliciosas; normaliza email; **nunca escribe, envía invitaciones o concede permisos**.
- `lib/future-modules/shared.ts`: tipos de resultado y validadores base.
- `tests/future-modules.test.mjs`: pruebas de funciones puras y regresión de privacidad.

## Evidencia local reproducible

En ejecución local aislada de estos nuevos módulos sobre Node 22.16.0 y TypeScript 5.x global: `node --test tests/future-modules.test.mjs`: **13/13 PASS**, 0 FAIL. `tsc --strict --noEmit --target ES2022 --module commonjs --moduleResolution node lib/future-modules/*.ts`: **PASS**. El helper del repositorio en `tests/helpers/load-typescript.mjs` fue usado con idéntica lógica en una copia de pruebas, salvo ruta local de instalación global de TypeScript. No equivale a `npm test`, build Next completo, revisión de seguridad externa ni E2E real.

## Integración futura por Claude

1. Comparar con PR #200 (`lib/roadmap-foundations/*`), implementación actual de `lib/certificate-policy.ts`, roles y `lib/career-learning-path.ts` antes de reutilizar. No añadir funciones ni campos repetidos.
2. Implementar lectura transaccional desde servidor con Auth y RLS probados; nunca aceptar `organizationId`, `reviewerConfirmed` o evidencias verificadas directamente como hechos confiables del navegador. Los guardas de este lote **no sustituyen autorización**.
3. SkillProof: persistencia auditada y revisión humana; verificar dos usuarios de distintas organizaciones en E2E. No otorgar certificados automáticamente por crear una propuesta.
4. Career GPS: utilizar fuentes verificadas existentes y contenidos de cursos publicados; evitar afirmaciones sobre empleabilidad externa. Separar movilidad interna de búsqueda de vacantes externas opcional (bloque 6).
5. Analytics: agregar controles de consultas, ventanas temporales equivalentes, permisos y supresión de cohortes pequeñas en servidor; no presentar porcentajes inventados ni correlación como ROI causal.
6. Importación: previsualización antes de grabar, permisos admin/owner del tenant, idempotencia en backend, transacciones parciales/rollback, duplicados contra DB actual y protección CSV al exportar. Nada se sube por el preview de este lote.
7. Ejecutar `npm run typecheck`, `npm test`, `npm run build`, pruebas SQL/RLS multiempresa, E2E por rol y UI Executive móvil/escritorio antes de considerar integrar.

**Regla:** este lote debe estar en PR DRAFT independiente hasta que Claude valide e integre. No subir automáticamente el porcentaje de avance general ni declarar nuevos módulos disponibles al público.
