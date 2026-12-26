# Garciloga · Suite de 10 módulos · QA de aceptación (31/10/2026)

**Alcance:** PR #382, rama `feat/garciloga-suite-10-modulos-v1-20261031`; base de datos aislada `garciloga-qa`. **No producción, no merge, no envíos de correo.**
**SHA de código sometido a esta revisión:** `8f7546a6781b6f1acc17aeee6d1592c28b7c2a74`.

## Ejecuciones comprobadas con Supabase QA (transacciones con ROLLBACK)
- **PASS:** 14 aserciones de lectura autorizada o bloqueada para los participantes de parejas de mentoría, sesiones, reuniones 1:1, proyectos empresariales y campañas (incluida su tabla privada de resultados). Actor externo de otra organización no pudo consultar las filas sintéticas.
- **PASS:** siete aserciones de MentorMatch/Career Mobility: preferencia de mentor visible por consentimiento, objetivo de movilidad visible solo al dueño, bloqueo entre empresas y ocultación de preferencia tras retiro del opt-in.
- **PASS:** cola de correo sin envío: preferencia opt-in, inserción sintética, clave única que rechaza el duplicado, opt-out; revertido sin tocar un proveedor. Esto **no** prueba el despachador ni la entrega de correos.
- **PASS:** flujos de persistencia de reuniones y mentoría (propuesta → aceptación → resumen/acuerdos → cierre) en SQL, sin afirmar ejecución de la API o de un navegador. ProjectProof completó asignación → entrega → solicitud de cambios → nueva entrega → aprobación, con 5 eventos históricos y conservación de ambos snapshots de evidencia.
- **PASS (revisión previa del 31/10):** Campaigns claim SQL: primera reserva = 1, segunda simultánea inmediata = 0, reserva vencida recuperable y cancelada no reclamable. La función solo admite al rol servicio. La migración `20261103151100_growth_suite_campaign_claims.sql` ya estaba aplicada en QA.
- **PASS:** comprobación posterior de limpieza: 0 parejas, 0 sesiones, 0 reuniones, 0 proyectos, 0 eventos de proyecto, 0 campañas, 0 jobs de correo sintético y 0 preferencias/objetivos de estas pruebas persistidos.

## Estado de las diez rutas
| Módulo | Evidencia ejecutada hoy | Pendiente para aceptación real |
| --- | --- | --- |
| GrowthPlan | RLS/migraciones y replanificación documentadas en iteraciones anteriores | E2E con manager/empleado y 13 semanas; revisión posterior |
| Academia Corporativa | Tabla con RLS presente y tests contractuales en rama | Sin academia publicada ni materiales QA; flujo de lectura E2E BLOQUEADO |
| Conversation Lab | Catálogo y test de compilación de seis simulaciones en fuente | Ejecutar prueba Node y recorrido con sesión autenticada en los cuatro idiomas |
| MentorMatch | RLS multiempresa, opt-in/retirada, privacidad PASS | Emparejamiento real y propuesta/consentimiento por UI |
| Onboarding | Código de autoevaluación y permisos previamente documentado | Recorrido 30/60/90 con usuario autenticado |
| One-on-One | Persistencia de estados y RLS PASS | QA no tiene relaciones `reports_to`; recorrer API/UI con manager-employee |
| Learning ROI | Tests contractuales de cálculos y CSV en rama | Ejecutar Node + E2E con estudio y dos periodos de datos agregados |
| ProjectProof | Cinco cambios de estado, historial persistente y RLS PASS | Carga/revisión en UI con dos cuentas; pruebas concurrentes |
| Training Campaigns | Reserva SQL, RLS, resultados privados y deduplicación de outbox PASS | Sin asignaciones QA; ejecutar cron real seguro, cambios de consentimiento y email de prueba allowlisted |
| Career Mobility | Privacidad y revocación de objetivo PASS | Guardar/cambiar/quitar desde sesión autenticada; verificar puestos válidos |

## Bloqueos reales
- GitHub Actions en `8f7546a...`: CI, Security y Release certification **FAIL** antes de ejecutar pasos; jobs sin runner asignado, `steps=[]`, terminados en ~3 s. No atribuir a errores de Next.js sin logs.
- GitGuardian pasó (sin secretos detectados en 154 commits), pero no sustituye CI.
- Último Vercel Preview verificado `READY` es `9fa9e1c...`, **anterior** al SHA auditado. La solicitud de nueva Preview para este SHA fue bloqueada por la herramienta; **BUILD/TYPECHECK actuales = BLOCKED/NOT RUN**.
- Supabase QA no contiene academias publicadas, materiales, asignaciones vigentes, parejas de mentoría aceptadas, reuniones ni campañas. Hay seis membresías activas en cuatro organizaciones, ninguna relación `reports_to`.
- `CODEZERO_GROWTH_ADVANCED` y el envío de correo **no se han encendido en producción**. No enviar mensajes a personas reales sin entorno QA y whitelist explícita.

## Puertas de liberación
1. Recuperar capacidad de GitHub Actions o compilar el SHA **exacto** con `npm ci`, `npm run test:growth-suite`, `npm run typecheck`, `npm run build` y registrar los logs.
2. Preparar fixtures de prueba independientes y relaciones de rol necesarias en QA; configurar cursos, academia y datos de impacto sin información de clientes.
3. Desplegar solamente Preview sobre QA con banderas separadas; ejecutar Playwright/browser autenticado (owner/admin, manager, empleado y outsider), incluyendo revocaciones, condiciones de carrera y vista móvil.
4. Probar cron real y correo exclusivamente con destinatarios allowlisted de pruebas: enqueue, retry, supresión, recepción real y separación estricta entre "encolado", "aceptado" y "entregado".
5. Auditar los diez recorridos completos y cerrar fallas. **Solo después** considerar Zona de abordaje, aprobación de migración y publicación en producción.

**Resultado:** validaciones SQL específicas = PASS; certificación integral y compilación final = **BLOCKED**, no se declara 100% terminado.
