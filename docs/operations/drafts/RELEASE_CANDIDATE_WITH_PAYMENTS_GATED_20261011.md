# Garciloga · candidato de lanzamiento único CON PAGOS · borrador 11 octubre 2026

**Estado: APROBADO POR EL PROPIETARIO PARA INCLUIRSE EN EL BORRADOR DEL PRÓXIMO DESPLIEGUE. AÚN NO CERTIFICADO PARA PRODUCCIÓN.**

**Cambio de alcance (11/oct/2026):** después de pedir un candidato «excepto pagos», el propietario actualizó expresamente su decisión: «¿Puedes agregar pagos a lo aprobado?». La instrucción más reciente **sustituye exclusivamente la exclusión de pagos**. Se conserva la opción A de lanzamiento único con controles obligatorios. Esto **no** autoriza cobros reales, modificación inmediata de Stripe Live, cambios de tarifas, despliegues automáticos ni saltarse pruebas. No se enviarán correos durante la preparación mientras SMTP continúe pendiente.

## Lote que se empaqueta en borrador

| Módulo | Alcance del próximo despliegue y condición |
| --- | --- |
| Seguridad, CI, navegadores | Consolidar controles, mejoras de sesión y errores, RLS y regresiones. Para el SHA base `bd0fe26e01f8b8cf5bb7e5dd3922554b02991837`, [CI](https://github.com/Garciloga/codezero/actions/runs/38182898563) y [Security](https://github.com/Garciloga/codezero/actions/runs/38182898565) finalizaron SUCCESS (build y Chromium/Firefox/WebKit). **Repetir para SHA final.** |
| Administración y organizaciones | Modelo owner + roles internos, auditoría, revocación, acceso limitado y aislamiento por organización. El centro interno permanece desactivado hasta migraciones/QA aisladas y sesiones reales. |
| Finanzas México | Proyecciones, controles y corrección de ISR empresarial expuesto indebidamente para situación fiscal de persona física, únicamente como borrador y simulación hasta contar con pruebas de migración/rollback y contador. |
| Formación y evaluaciones | Nueve capstones A1–A9 conformes editorialmente, doce programas Coming soon, prácticas, progreso/asignaciones y rúbricas. Mantener no disponibles programas y certificaciones sin validaciones académico-técnicas. |
| Android y UX | APK beta/debug 1.0.2 compilado; pruebas en dispositivo real y versión comercial firmada pendientes. No anunciar descarga comercial hasta entonces. |
| Documentación, ayuda y marketing | Fichas, FAQ, guía empresarial, novedades y guiones preparados; no duplicar contenido que ya está en main ni publicar novedades no certificadas. |
| **Pagos y facturación** | **AHORA INCLUIDOS EN EL ALCANCE APROBADO DEL BORRADOR**: checkout, suscripciones/planes existentes, asignación de asientos, webhooks, renovaciones, cancelaciones y reembolsos, así como visibilidad por organización. **Estado: PENDIENTE DE QA DE STRIPE TEST Y REVISIONES DE CONTRATOS/IMPUESTOS.** No activación Live ni anuncios de disponibilidad antes de verificar. |

## Puerta de pagos: requisitos antes de habilitar

- [ ] Revisar inventario actual del código y diferencias de Stripe: la [PR #49](https://github.com/Garciloga/codezero/pull/49) **no agrega actualmente cambios a checkout, webhooks ni precios**. Esta aprobación añade **el trabajo de pagos al alcance del candidato**, no demuestra una implementación nueva o certificación de cobros.
- [ ] Verificar configuración de productos, precios aprobados, monedas MXN, tratamiento fiscal, cuotas y límites por plan sin cambiar el catálogo comercial vigente sin nueva decisión explícita.
- [ ] En entorno **Stripe Test** y con organizaciones/usuarios **sintéticos**: checkout de suscripción y de asientos, recepción de webhook con firma válida, rechazo de firma inválida, idempotencia de eventos, actualización de permisos, renovación, reintento, cancelación y reembolso. No ejecutar cargos reales, no usar Stripe Live y no registrar datos de tarjetas.
- [ ] Probar aislamiento entre organizaciones, conservación/reversión de asientos y acceso con pagos fallidos/cancelados; comprobar ausencia de duplicados y auditoría transaccional.
- [ ] Documentar reembolso, cancelación, obligaciones CFDI/IVA/ISR con dictamen fiscal y condiciones transparentes de venta. Mantener plan anual/precio fundador desactivados salvo nueva aprobación comercial concreta.
- [ ] Revisar plan de recuperación y desactivar funcionalidades nuevas de pagos si una puerta falla, dejando **intactos los cobros que ya funcionan en producción**.

**Regla:** incluir el módulo en el release *candidato* no implica activar Stripe Live ni cambiar credenciales o procesar dinero ahora. Si los checks de pagos siguen pendientes al cierre, esos cambios permanecen protegidos y el lanzamiento único no los anunciará como operativos.

## Puertas restantes del producto

- [ ] QA de permisos con sesiones reales owner/staff/manager/alumno, dos organizaciones, revocación y JWT actualizado en entorno aislado.
- [ ] Migraciones RLS/centro interno y rollback probadas fuera de la BD productiva.
- [ ] Integración de las evaluaciones con progreso real, revisión humana de nueve rúbricas, traducciones ES/EN/PT/FR y contenido especializado GRC.
- [ ] Finanza SAT: régimen fiscal aplicable, CFDI, IVA, ISR/retenciones y fecha de cumplimiento revisados por contador.
- [ ] Android en teléfono real: login, avisos y preferencias, idiomas, accesibilidad/TalkBack, compatibilidad y APK release firmado.
- [ ] Restauración integral de datos, Auth y Storage, flags/variables y plan de reversión.
- [ ] Correo SMTP/Resend: todavía no validado; FreeDNS sigue en borrador. Sin envíos reales ni promesas de invitación hasta verificar remitente y recepción.
- [ ] CI, Security, navegadores, revisión del diff y pruebas integradas en **SHA final**; acta de aprobación antes del único despliegue.

## Seguridad de la preparación

1. **Mantener PR #49 DRAFT.** Ningún merge/deploy, cambio a Supabase producción, Stripe Live, precios ni DNS durante la preparación de este documento.
2. Las funciones que aún no pasan su puerta permanecen detrás de feature flags, Coming soon u On Hold. No habilitar el centro interno ni cursos inéditos por un merge.
3. No eliminar o alterar automáticamente la capacidad de cobro existente en producción.
4. Registrar evidencia del candidato exacto en [issue #50](https://github.com/Garciloga/codezero/issues/50) y [Notion](https://app.notion.com/p/3f652732bf94814e8243c9c992d7b1d0). Actualizar misión, visión, ayuda y marketing únicamente después de publicar cambios verificables.

**Producción actual sin cambios:** `main` `354e25f77764e0d5ca9ada5aa006de19096370ca`; Vercel READY `dpl_3MQPyv4gRz4n7z3XDxZ7F3H7tdCL`. **Pagos aprobados como alcance: SÍ. Validación de pagos: PENDIENTE. Despliegue: NO.**
