# Garciloga · Operación: CRM, Excel, licencias, retención, informes y beta (21 oct 2026)

Todo queda **apagado** hasta activar `GARCILOGA_OPERATIONS_ENABLED=1` (y `GARCILOGA_CLOSED_BETA=1` para la página de alumnos de la beta) **después** de aplicar la migración `supabase/migrations/20261021120000_operations_crm_seats_retention_beta.sql`. La migración es aditiva: no borra ni modifica datos existentes.

## Qué se construyó

| Pendiente | Código | Dónde |
|---|---|---|
| **CRM-01** Prospectos, contactos y ventas cerradas | Embudo prospecto → contactado → demo → propuesta → venta/perdido; contactos; notas; pronóstico ponderado; tasa de cierre; vincular venta con la compañía cliente. Transiciones validadas en `lib/crm.ts` y de nuevo en SQL (`crm_move_stage`). | `/admin/crm` |
| **ENT-IMPORT-01** Alta masiva por Excel | Lector propio de `.xlsx`/`.csv` sin dependencias, con límites (2 MB, 500 personas, protección contra zip bombs y fórmulas). Vista previa por fila, plantilla descargable e importación **todo o nada** (`import_company_invitations`) que respeta asientos, equipos y jefes directos. El puesto se aplica al aceptar la invitación. | `/teams/[org]/import` |
| **BILL-SEAT-01 · LIC-02 · OFF-01** Licencias, reasignación y bajas | Uso de asientos, vigencia, liberar invitaciones, baja segura (`offboard_company_member`: libera el asiento, mueve reportes directos al sucesor, retira equipos y permisos, conserva evidencias y certificados) y reasignación atómica a una persona nueva (`reassign_company_seat`). | `/teams/[org]/licenses` |
| **RET-05** Alertas CRM de retención | Renovación próxima, contrato vencido, asientos sin usar, equipo inactivo (14 días), alumno de pago inactivo, oportunidad sin seguimiento. Sin duplicados (clave mensual). | `/admin/crm` + trabajo diario |
| **LIF-01** Ciclo de vida de datos | Borrado diario solo de registros operativos vencidos (alertas resueltas 180 d, importaciones 365 d, actividad de prospectos perdidos 730 d, comentarios de beta 365 d). **No** borra progreso, certificados, cuentas, facturación ni auditoría. | `/admin/operations` |
| **Informes de evaluación** Plan 7/30/90 + informe posterior | Cortes día 7 (arranque), 30 (ritmo) y 90 (dominio) por persona, con evidencia registrada antes de cada corte; informe posterior con tasas, promedio, competencias y recomendaciones; exportación CSV segura para Excel. | `/teams/[org]/evaluation` |
| **Dominio propio + webhook** | Redirección 308 de `*.vercel.app` al dominio canónico (solo producción, solo GET/HEAD, nunca `/api/*` ni el webhook de Stripe); panel de estado (URL, dominio, webhook de Stripe y último evento procesado, remitente de correo) y pasos del cambio. | `/admin/operations`, `proxy.ts` |
| **Beta cerrada 10–20 alumnos (meta 2 nov)** | Invitación por correo (tope de 20 en SQL), consentimiento obligatorio, retiro voluntario, comentarios con calificación (10 por día), indicador de preparación hacia la meta. | `/admin/beta`, `/beta` |
| **Propuesto** | 14 módulos, 4 cursos/detector, 3 complementos para empresas, App iOS y otros quedan como catálogo interno **no publicado ni vendible** (`lib/proposed-catalog.ts`). | `/admin/operations` |

## Estado en producción (21 oct 2026)

- Supabase producción: aplicadas como `operations_1_crm`, `operations_2a_invitation_columns`, `operations_2b_import_function`, `operations_2c_seat_events`, `operations_3a_retention_alerts` y `operations_3b_closed_beta` (mismo SQL que la migración del repo, dividido en partes).
- **Pendiente**: `supabase/manual/20261021_operations_pending.sql` (bajas/reasignación de asientos y purga LIF-01). El conector de Supabase exige confirmación humana para SQL con borrados; ejecutarlo en SQL Editor.
- Vercel producción: `GARCILOGA_OPERATIONS_ENABLED=1` y `GARCILOGA_CLOSED_BETA=1` configuradas. **Pendiente**: `CRON_SECRET`.
- Security Advisor: sin hallazgos nuevos salvo el aviso informativo esperado de RLS sin políticas en tablas solo de servidor.

## Activación (en orden)

1. Aplicar la migración en Supabase (revisar primero con `node scripts/operations-db-check.mjs`, que la ejecuta en PostgreSQL desechable: 13 comprobaciones).
2. En Vercel producción: `GARCILOGA_OPERATIONS_ENABLED=1`, `CRON_SECRET` (16+ caracteres aleatorios). Opcional: `GARCILOGA_CLOSED_BETA=1`.
3. El cron diario (`vercel.json`, 13:17 UTC) llama a `/api/cron/operations`; sin `CRON_SECRET` responde 401 y no hace nada.
4. Dominio: solo cuando esté comprado y verificado, definir `NEXT_PUBLIC_APP_URL` y `GARCILOGA_CANONICAL_HOST` y seguir los pasos en `/admin/operations`.

## Seguridad

- Tablas nuevas con RLS activo y sin permisos para `anon`/`authenticated`; todas las escrituras por RPC ejecutable solo por `service_role`, que vuelve a comprobar permisos.
- CRM, alertas y beta: solo personal de plataforma (owner/admin). Importación, licencias e informes: responsable/administrador de la compañía (informes también gerente y supervisor, limitado a su alcance por RLS).
- Los archivos se detectan por contenido, no por extensión; las celdas que empiezan con `= + - @` se rechazan o se neutralizan en el CSV exportado.

## Bloqueado o pendiente del propietario (no implementado a propósito)

- **Términos y privacidad**: falta domicilio completo del responsable y aprobar el aviso integral. Por eso LIF-01 no borra datos de alumnos.
- **Impuestos con contador**: RFC/régimen, tratamiento fiscal y proveedor de CFDI.
- **RET-03**: alternativa comercial para equipos con menos de cinco personas (propuesta sin aprobar).
- **REV-04**: decisión pendiente.
- **Comprar el dominio**: requiere autorizar precio y renovación.
- Traducción EN/PT/FR de las pantallas nuevas: se reportan como pendientes (aviso, no error) hasta activarlas para clientes fuera de español.
