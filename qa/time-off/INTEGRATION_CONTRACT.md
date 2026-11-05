# Guía de reconciliación — Time Off QA → Garciloga

**Repositorio destino:** `Garciloga/codezero` — `main`; **dependencia funcional:** [#584](https://github.com/Garciloga/codezero/pull/584).

## Diseño de la integración

### Motor y datos
Mantener el libro mayor de doble partida, idempotencia, bloqueo concurrente y RLS del PR #584. Comparar una por una las 35 firmas `qa_leave_*` de este snapshot con el esquema final. Extraer migrations incrementales revisadas para calendario de descansos, ausencias parciales, conciliación de turnos, documentos, solicitudes excepcionales y autorización retroactiva por doble revisión. **No ejecutar las instantáneas como un conjunto SQL en producción.**

### Autenticación
El API QA usa `verify_jwt=true`; los portales HTML QA reciben login público pero verifican sesiones antes de cualquier operación. El servidor es responsable de verificar el usuario; `service_role` jamás debe ser accesible en el cliente. El flujo de usuarios de la plataforma oficial debe validarse con el proyecto de producción, no con JWT de QA ajenos.

### Datos personales y cumplimiento
Documentación médica: depósito privado con verificación de tamaño y hash; cuarentena hasta scanner real, aceptación humana separada de aprobación de ausencia; no confundir folio IMSS con certificación ante IMSS. Retención y eliminación deben configurarse tras revisión legal y de privacidad.

### Pruebas y release
- Estáticas: `node --test tests/timeoff-qa-source-snapshot.test.mjs`.
- Contables: tests de SQL en laboratorio con `BEGIN/ROLLBACK`, incluyendo reserva, aprobación, cancelación y conflictos de fichajes.
- Multiempresa: actor externo, rol empleado/leader/admin/owner, acceso a documentos, reintentos, doble firma, cambios en turnos nocturnos.
- Build: `npm run typecheck` y `npm run build` tras integrar con la rama base adecuada.
- E2E: pendientes/no bloqueantes automáticamente, sin reportar PASS cuando no se ejecutaron.

## Estado de este PR
**Código fuente complementario recopilado y auditable**. No implementa directamente rutas Next.js productivas, no compila la aplicación completa, no toca producción ni lleva funcionalidad de nómina. Se requiere una PR posterior de integración operativa/revisión de dependencias antes de permitir acceso de clientes.
