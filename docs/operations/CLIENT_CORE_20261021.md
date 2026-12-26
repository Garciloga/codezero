# Clientes, datos y núcleo empresarial · 21 octubre 2026

## Entrega

Centro interno `/admin/clients`: búsqueda paginada en servidor (25 compañías), estado operativo, contrato, cupo, miembros, equipos, última actividad y alertas. Ficha y exportación en `/admin/clients/[organizationId]`. Acceso desde Administración y navegación de plataforma. Los administradores de compañía usan `/teams/[organizationId]/continuity`.

DAT-01: contrato explícito para doce fuentes del núcleo, separado de cualquier auditoría general de todas las tablas y RPC de la plataforma. No unifica correos CRM con identidades Auth ni concede membresías por ganar una oportunidad. No declara resueltos los hallazgos globales de PR #96 fuera de este módulo.

CRM-01: reutiliza creación, etapas, seguimiento y vinculación comercial existentes; añade deduplicación normalizada de contactos activos mediante bloqueo transaccional por correo. Los importes del pipeline son pronóstico, no ingresos contables.

ADM-01: expediente empresarial, modificación auditada del nombre/estado, estructura y accesos a contrato, CRM y equipo. La suspensión cierra acceso empresarial; los contratos y cobros se gestionan por separado. No muestra contraseñas, claves ni objetos Auth.

LIF-01: solicitudes de exportación, rectificación, restricción, eliminación/retención y cambio de compañía; flujo solicitado → revisión → atendido/rechazado. Sólo operadores de plataforma resuelven y deben registrar evidencia. La solicitud no ejecuta borrado masivo ni traslada cuentas. La exportación empresarial incluye datos del expediente y estructura; los datos personales completos se exportan desde el perfil. Retención legal de evidencias, facturas y cuentas conserva la política existente hasta resolución documentada.

RET-05: la baja de una membresía activa genera una alerta agregada por compañía/día con contador de bajas. No incluye causa de baja, identidad de exempleados ni genera mensajes. El trigger es privado y su único privilegio elevado consiste en insertar/actualizar esta señal derivada; las siete RPC del módulo son SECURITY INVOKER y sólo ejecutables por service_role.

Continuidad: procesos por compañía, área, pasos, competencias/ruta, decisiones, rúbrica, responsable y respaldo diferentes y activos. Versión optimista rechaza sobrescrituras; editar invalida revisión. Se rechaza revisión con respaldo de baja. No se inventan procesos ni competencias reales de clientes.

## Verificación

- TypeScript: PASS.
- Pruebas Node específicas: 22/22 PASS (4 nuevas y 18 de operaciones existentes).
- PostgreSQL QA real: 21/21 PASS, repetidas con service_role; rollback y 0 compañías sintéticas persistidas.
- QA cubre lista, exportación y bitácora; denegaciones entre compañías y roles; solicitudes y evidencia; tres procesos sintéticos/nueve decisiones; edición y revisión; bajas y alertas; suspensión/reactivación; deduplicación; RLS y privilegios.
- Contrato de datos: doce tablas/columnas verificadas en producción.
- Migración productiva `20261021184722_customer_data_enterprise_core.sql` aplicada y privilegios de las siete RPC verificados: service_role sí, anon/authenticated no.
- Turbopack local encontró restricción Windows de creación de junction a sharp; se verifica compilación remota antes de cerrar despliegue.

## Cierre y límites

Publicación de código, pruebas SQL y aceptación humana son evidencias distintas. No certifica los 35 E2E integrales del producto ni cambia PR #76. Pendientes de aceptación: recorridos HTTP autenticados completos por rol, Android físico, accesibilidad ampliada, revisión legal de solicitudes y tres procesos piloto reales con sus responsables. Los pilotos SQL son datos sintéticos, no aceptación operativa.

## Reversión

Restaurar el despliegue de aplicación anterior mediante Vercel. Las tablas nuevas son aditivas y pueden permanecer para preservar expedientes. Si hubiera un problema de señal, deshabilitar el trigger `client_workforce_signal` sobre `organization_memberships` y `crm_contact_dedup` sobre `crm_contacts`; no borrar registros, auditorías ni evidencia. No hay activación de correo ni cambios de cobros Stripe en este lote.
