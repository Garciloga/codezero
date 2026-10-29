# Garciloga Evolution · Corte 6 — previsualización empresarial en Orbit X

Rama: feat/garciloga-evolution-master · PR: #293 DRAFT · Origen: #235 Sala de espera.
No se cambia main, producción, Supabase remoto, Stripe, suscripciones ni se ejecutan Actions de pago.

## Código implementado

1. lib/future-modules/staff-import-csv.ts: parser CSV de navegador sin dependencias nuevas; BOM opcional, CRLF/LF, comillas dobles, columnas en cualquier orden pero nombres exactos, cuatro columnas obligatorias, máximo 100 filas y 48.000 caracteres. Rechaza comillas desbalanceadas, filas partidas, NUL y celdas sobrantes. No normaliza silenciosamente fórmulas ni identificadores; la comprobación canónica sigue en el backend.
2. app/evolution/import-preview/page.tsx: pantalla SSR protegida por sandbox F4, usuario con sesión válida, organización activa y membresía owner/admin de esa misma empresa bajo sesión/RLS. No existe enlace público, robots noindex.
3. app/evolution/import-preview/import-preview-client.tsx: carga y parse local; envío exclusivo POST /api/evolution/import-preview, credenciales same-origin; resultados solo de filas, columnas y códigos. La UI no incluye botón de importación ni aprobación de escritura.
4. app/evolution/import-preview/import-preview.module.css: Orbit X, modo claro/oscuro por tokens, tarjetas de resumen y tabla adaptable a PC y Android.
5. app/teams/page.tsx: muestra acceso solo para organizaciones del usuario con rol owner/admin y solo cuando el sandbox está activo. La página destino verifica de nuevo permisos.

## Contratos y seguridad

- La API continúa siendo solo de previsualización. Nunca crea usuarios, cambia permisos, invita por email, guarda una aprobación ni ejecuta escrituras de lotes.
- Formato: externalEmployeeId,email,teamCode,positionKey (la cabecera puede reordenarse, pero no duplicarse).
- Máximo de archivo en navegador: 48 KB; máximo de cuerpo JSON de API: 64 KB; máximo 100 filas.
- Los valores maliciosos llegan intactos al validador previewStaffImport, que rechaza fórmulas, duplicados y datos inválidos. Nunca se eliminan filas defectuosas sin aviso.
- Solo se envían filas al pulsar Validar sin guardar. La respuesta oculta emails y PII. Limpiar borra selección y resultado de React.
- La huella SHA-256 no es token de autorización ni prueba aprobación guardada.
- La API vuelve a verificar la pertenencia y el rol en cada petición, el origen y el límite de solicitudes.

## Pruebas realmente ejecutadas en este corte

- 13/13 casos de CSV PASS en una copia local aislada de módulo con Node 22.16 (--experimental-strip-types): BOM, CRLF, escapado, columnas, límites, fórmula sin modificación.
- TypeScript estricto de esa misma copia focal con tsc --noEmit PASS.
- Lectura estática de ocho archivos de la rama GitHub y comprobación de reglas de acceso; esto no equivale a pruebas visuales o de servidor.
- Dos suites nuevas en rama: tests/staff-import-csv.test.mjs y tests/evolution-import-preview-ui.test.mjs. Todavía NO ejecutadas en checkout completo.
- NOT RUN: Next build, CI, tests del repositorio, HTTP con sesión real, Android/PC real, transacción PostgreSQL y RLS.

## Pendientes

- F4-05 PARCIAL: UI construida; faltan auditoría, reversión, escritor transaccional y QA visual real.
- F4-02: aprobación durable versionada, bloqueo transaccional por lote, CAS y eventos.
- F4-03: escritura de altas/equipos con RLS y control de planes/asientos, sin invitaciones prematuras.
- F4-04: API de ejecución administrativa/estado distinta del endpoint de previsualización.
- F1 y F3 siguen bloqueados por fuentes de evidencias y mecanismos de autorización verificables.
- No pasar a Zona de abordaje hasta lograr integraciones seguras.

Los porcentajes del maestro se basan en hitos terminados, no número de archivos.
