# Frente 9 — checkpoint técnico, 16 octubre 2026

**Rama:** `workstream/business-intelligence`  
**Base original:** `main@c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`  
**Sin merge, sin deploy, sin cambio de tablas fuente ni configuración compartida.**

## Implementado hasta este ciclo
- Nueve medidas por contrato de lectura; rollups indexados por fecha/indicador/segmento.
- Total de flujo únicamente con cobertura diaria y segmentación completa; snapshots con fecha de última observación y cobertura declarada.
- Aritmética entera segura; validación de datos multitenant y rechazo de duplicados.
- Cifras sintéticas deterministas y visualmente etiquetadas; no son datos de operación.
- Tablero por organización, selección de fechas y segmentos, tendencia gráfica, variaciones interperíodo, descarga de resumen/detalle CSV y XLSX.
- API protegida, lectura RLS con sesión del usuario, acceso limitado a owner/admin, máximo de 30,000 filas y paginación.
- Restricción del modo real mediante `GARCILOGA_BI_APPROVED_VIEW=1`, apagada hasta contar con aprobación de fuente y pruebas RLS de QA.

## Pruebas ejecutadas
- **15/15 pruebas de lógica**: ejecutadas como funciones JavaScript en entorno aislado, incluidas ventanas de 180 días, salto bisiesto, 29,160 registros, overflow, completitud, contaminación entre empresas y validación de adopción.
- Comprobación básica de generación del resumen CSV y sus 13 columnas en el mismo entorno.
- Guardadas pruebas de exportación XLSX (incluye inspección del ZIP) para ejecutar con Node real.
- *No* se corrió `npm test`, `npm run typecheck`, `npm run build`, navegador, ni QA con base de datos real. Sin test runner completo no afirmar compatibilidad verificada con Next.js 16.

## Bloqueos restantes antes del 100%
1. Ejecutar conjunto Node / TypeScript / build y validación XLSX real.
2. Vista y cargas agregadas procedentes de fuentes autorizadas, con revisión de los propietarios de cada módulo.
3. Validar RLS tenant A/B y permisos en Supabase QA; excluir metadatos personales de todos los reportes.
4. Pruebas E2E y accesibilidad en navegador con cuenta simulada y cuenta real autorizada.
5. Perfilado de SQL con EXPLAIN ANALYZE, política de retención y tratamiento de segmentos pequeños; confirmar calidad en cada fuente.

El trabajo sigue en progreso exclusivamente en este frente. La documentación se actualiza sin atribuir información simulada a empresas reales.

## Continuación del ciclo — comprobaciones nuevas

- Adicionado `transport.mjs`, declaraciones TypeScript y pruebas específicas; lectura RLS sólo desde la sesión autorizada.
- Corregida la conversión errónea `Number(null) → 0` y aceptados únicamente enteros decimales seguros no negativos.
- El lector detecta exceso sobre 30,000 filas con una página centinela; no permite informes truncados sin advertencia.
- **Pruebas reales con Node.js 22:** 5/5 casos de transporte superados; fuente y suite contrastadas contra SHA Git de los archivos remotos.
- **Prueba real de XLSX con Node.js 22:** los formatos resumen y detalle pasaron generación y `unzip -t`, se comprobaron workbook, hoja y valor numérico. Archivo `export.mjs` contrastado bit a bit con blob GitHub.
- Los campos ausentes de CSV/XLSX ejecutivos se marcan explícitamente `Sin datos`.
- Todavía faltan el `npm test` total del repo, `typecheck`, build Next y verificaciones RLS/QA autenticadas; se conservan los bloqueos ya enumerados.
