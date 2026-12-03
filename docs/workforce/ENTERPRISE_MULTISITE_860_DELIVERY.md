# Enterprise multifrente · 860 personas — plan de cierre
Fecha: 2026-11-26. PR #781. Estado: diagnóstico y alcance de implementación; no certifica producción.

**Actualización del 27 de noviembre de 2026:** este documento conserva el plan y los criterios de aceptación originales. El estado vigente por bloque, la evidencia de pruebas y los límites de la rama están en [ENTERPRISE_860_BLOCK_PROGRESS.md](ENTERPRISE_860_BLOCK_PROGRESS.md). Desde este plan se integraron importación de altas de hasta 5000 filas por lotes, bajas masivas Excel/CSV con RPC atómica, recibos e historial, y la guarda de jornadas abiertas durante la baja. Las dos migraciones de bajas siguen locales; los criterios C01–C08 no han pasado QA integral.

## Caso de referencia (anonimizado)
Una organización, cuatro frentes (80, 150, 30 y 600 personas; 860 en total estimado). Aproximadamente 150 administrativos requieren evidencia de ubicación al fichar y movilidad entre frentes; los restantes 710 son una estimación. Alta rotación operativa. No presupone que todos tengan correo corporativo ni teléfono propio. No rastreo continuo. No nómina.

## Reutilizar, no sustituir
- Base de `main` reconciliada: app/teams/[organizationId]/import/page.tsx, TeamImport e ImportStaging (el flujo de alta aún requiere correo; esta rama amplió el archivo a 5000 filas por lotes); app/teams/[organizationId]/licenses/page.tsx y app/api/teams/[organizationId]/seats/route.ts (baja individual, liberar invitación y reasignar); lib/seat-lifecycle.ts (miembros activos e invitaciones vigentes ocupan cupo); app/teams/[organizationId]/departures/page.tsx y lib/company-departures-server.ts (baja programada y reservas). No introducir segundo motor de cupos ni segundo flujo de baja.
- PR #784 (abierto al revisar) rediseña esas pantallas. PR #814 fusionado moderniza Asistencia. Reconciliar main y coordinar cambios; no sobrescribirlos. PR #144 histórico no fusionado, base QA antigua: no importar indiscriminadamente.
- Presence Shield en main, lib/time-tracking/presence-shield.ts: exige GPS preciso, geocerca y QR temporal cuando está activo para sucursal; branchId nulo devuelve NOT_REQUIRED. La selección/autorización de branchId debe comprobarse en el servidor antes de invocar la verificación; no aceptar una sucursal arbitraria ni una nula para evadir la política de un empleado obligado.
- #781 contiene reportes, cola offline, métricas, migraciones y runbook de asistencia; revisar ATTENDANCE_ENTERPRISE_800_READINESS.md y los cambios recientes antes de programar. No duplicar reportes ni migraciones.

## P0 — ciclo de vida y alta rotación
1. Trazar invitación, alta, ficha tt_employee, membresía, asignación a centro y licencia; documentar identificadores y fuentes de verdad. Verificar atomicidad de baja/reasignación existente, revocación de sesiones/autorización por membresía, acceso móvil, enlaces y marcas offline pendientes. Preservar evidencia histórica sin permitir nuevas operaciones de una persona inactiva.
2. Extender la importación existente con vista previa de altas, reactivaciones, cambios de centro y bajas masivas autorizadas. Identificación estable por número de empleado scoped al tenant y correo cuando exista; sin inventar correos ni crear identidades compartidas. Resolver la experiencia de quiosco/identidad de personal sin correo como requisito de descubrimiento, no capacidad vendida. Validación por fila, duplicados dentro del archivo y contra DB, motivos, fecha efectiva, simulación de cupo, confirmación, resultado por fila y reintentos idempotentes. Proteger al propietario y reasignar reportes. Reutilizar RPCs y permisos; no ejecutar SQL de cliente ni bypass RLS.
3. Cupos: 860 contratados como escenario; el uso real incluye invitaciones y reservas según contrato/implementación vigente. Reemplazar a 100 personas sin subir el cupo si se liberan/reasignan 100 asientos; no reducir automáticamente el contrato ni tocar Stripe. Evitar carrera de cupo bajo altas concurrentes. Reactivar expediente preexistente previa autorización; no heredar permisos antiguos. Verificar historial de asistencia, documentos y certificados con retención aplicable.

## P0 — movilidad y geolocalización
4. Modelo autorizado por organización + grupo/empleado + centro + vigencia, reutilizando asignaciones existentes; separar centro base de centro autorizado de fichaje. RH asigna una o varias ubicaciones a los 150 requeridos; supervisor acotado. Resolver política efectiva server-side, precedencia explícita y default seguro. Si GPS/QR es obligatorio no se puede omitir por branchId nulo ni elegir otro tenant. Verificar ubicación al fichar, no seguimiento continuo; informar propósito y limitar acceso/retención. QR de centro elegido autorizado; no declarar GPS infalible.
5. Mantener el lugar real del evento inmutable y distinto de centro programado/actual; cambios posteriores no reescriben historia. Tratar GPS denegado/impreciso, QR vencido, offline y simulación como estados explícitos con revisión autorizada, sin convertir provisionales en verificados. Definir con cliente si GPS solo o GPS+QR es requerido, y qué ocurre en obra temporal, visita no planificada y sin señal.
6. Pocket para operativos y Clásico para administración como propuesta de configuración, no autorización implícita. Supervisores pueden usar el perfil que su función requiera.

## P1 — escalabilidad y visibilidad
7. Panel RH: plantilla activa, ocupación/reservas/invitaciones, altas/bajas, rotación con denominador y periodo explícitos, filtros por centro/equipo; paginar y mantener autorización server-side. Evitar listados de una tarjeta por persona para 860 si el rendimiento lo desaconseja.
8. Reutilizar reportes de #781, históricos por centro del evento, XLSX/PDF y colas de exportación, sin exponer coordenadas por defecto. Comprobar métricas y reportes para altas/bajas, cambios de ubicación y periodos cerrados.

## Criterios de aceptación (todos pendientes de ejecución integral)
- C01: cargar 860 identidades sintéticas, distribución 80/150/30/600, sin exceder cupo ni mezclar tenants; comprobar 861.ª alta, invitaciones y reservas.
- C02: 100 bajas y 100 altas de reemplazo; cupos consistentes y contrato sin cambio; repetir lotes y simular concurrencia sin duplicados; preservar historial y negar accesos a inactivos.
- C03: recontratar una persona, recuperar expediente autorizado y no restaurar permisos revocados; probar último propietario y alcance de supervisores.
- C04: 150 sujetos con política de ubicación, 710 sin requisito adicional (según configuración); centro A/B autorizado, centro C no autorizado, branchId nulo, otro tenant, QR de otro centro, GPS impreciso/denegado y offline provisional.
- C05: transferir centro base y comprobar que reporte anterior conserva el lugar original; validar salida, pausa, turno nocturno y recuperación sin duplicados.
- C06: carga sintética 860/1000/2000, pico concurrente definido y medido; latencias/error observados, memoria, exportaciones completas, sin truncamientos silenciosos. No convertir benchmark sintético en certificación de usuarios reales.
- C07: ejecutar QA con roles reales sintéticos Owner/RH/supervisor/empleado/externo; verificar web, Pocket/Clásico y Android, autorización, recuperación y privacidad.
- C08: guías públicas Nara de cada flujo real, rutas y preguntas de cobertura según AGENTS.md; typecheck/build y tests con resultados PASS/FAIL/NOT RUN explícitos.

## Entrega y límites
Trabajar sobre #781 o PR dependiente únicamente tras reconciliar main y coordinar #784. Leer documentación Next instalada antes de escribir código. No merge, despliegue, activación de banderas, SQL remoto, gastos, cambios Stripe ni envío al cliente en esta etapa. La propuesta comercial describe alcance objetivo sujeto a validación, no certificación. No usar datos reales del prospecto en QA ni publicar guías con referencias privadas.
