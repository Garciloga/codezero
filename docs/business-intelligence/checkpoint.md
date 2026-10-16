# Frente 9 — checkpoint 2026-10-16

**Rama exclusiva:** `workstream/business-intelligence`  
**Base auditada:** `main@c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`  
**Sin merge ni despliegue provocado desde este trabajo.**

## Implementado
- Catálogo tipado de nueve indicadores con métricas flow/snapshot; comparaciones UTC de ventanas iguales.
- Validación fail-closed de alcance multiempresa, duplicados y valores inválidos.
- Demostración sintética determinista con indicadores y archivos marcados como simulados.
- Adaptador de lectura autorizado con sesión RLS, paginación, límite de filas y habilitación explicita (apagada por defecto).
- Tablero responsive por organización con filtros, KPI, gráfico temporal, navegación por día y desglose por segmento.
- Exportaciones CSV UTF-8 y XLSX generadas en servidor, con cabeceras no-store y escapes preventivos.
- Pruebas unitarias puras y pruebas de estructura de exportaciones incorporadas al script `npm test` (por coincidencia `tests/*.test.mjs`).

## Verificación real realizada
- Consulta del repositorio, rama y archivos fuente; GitHub confirmó los commits de BI.
- Se ejecutaron **6/6** casos de agregación y validación en runtime JavaScript aislado (no equivale a `npm test` en Node).
- Se comprobó que el modo live no sustituye valores ausentes por datos demo.
- No se encontró ejecución de Actions CI para esta rama; el workflow existente se activa en main o PR hacia main.

## Pendiente antes de 100%
- Ejecutar `node --test tests/business-intelligence*.test.mjs`, `npm run typecheck` y `npm run build` en checkout aislado con dependencias.
- Validar XLSX en Excel/LibreOffice y CSV en un entorno local o QA; comprobar descargas autenticadas y denegadas.
- Aprobación de vista, RLS y carga de agregados reales desde los frentes fuente; ver `read-contract.md`.
- Pruebas multiempresa reales A/B en Supabase QA, revisión de confidencialidad y de rendimiento.
- Revisión UI/UX y accesibilidad con navegador; no hay evidencias de ejecución de browser tests.
- Mantener este frente aislado hasta su revisión; no activar vistas productivas ni desplegar.

**No declarar terminado hasta que estos puntos estén cerrados con evidencia.**
