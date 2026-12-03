# Enterprise 860 · Evidencia de escala y concurrencia (bloque 14)

Fecha: 28 nov 2026. Entorno: PostgreSQL 16.15 local y desechable (base temporal creada y borrada por el script), Node 22. No se tocó QA ni producción.

Se reproduce con:

```bash
E860_DATABASE_URL=postgres://postgres@localhost:54329/postgres NODE_PATH=/ruta/node_modules \
  node scripts/enterprise-860-concurrency.mjs
node --test tests/attendance-export-5000.test.mjs
```

## Concurrencia real (conexiones distintas en paralelo)

| Escenario | Intentos simultáneos | Resultado | Tiempo |
| --- | --- | --- | --- |
| Turno de marcas de una misma persona (`tt_acquire_punch_lock`) | 30 dispositivos | 1 obtiene el turno, 29 esperan, 0 errores | 96 ms |
| Cupo de 20 con 1 miembro: altas de fichas sin correo | 40 | 19 creadas, 21 rechazadas con `SEAT_LIMIT_NO_EMAIL`, uso final 20/20 | 124 ms |
| Mismo lote de importación (500 filas) reenviado | 20 | 1 solo lote, 500 filas, 0 errores | 69 ms |

## Reportes y exportación

| Medición | Resultado |
| --- | --- |
| Filtro por departamento en la fecha (`tt_report_department_scope`) sobre 5000 tarjetas de 250 personas con transferencias | 1000 tarjetas en 227 ms |
| Columna «Departamento en la fecha» para 1000 tarjetas | 45 ms |
| Exportación completa de 5000 tarjetas · CSV | 5 partes, 60 ms |
| Exportación completa de 5000 tarjetas · XLSX | 5 partes, 231 ms |
| Exportación completa de 5000 tarjetas · PDF | 25 partes, 11 s |

En los tres formatos, el manifiesto se verifica con su SHA-256 y la suma de filas de las partes da exactamente 5000.

## Pendiente

- Benchmarks E2E sobre la aplicación desplegada (navegador → API → Supabase) con datos reales: NOT RUN.
- Los tiempos son de una máquina local; en Supabase dependen del plan y de la carga.
