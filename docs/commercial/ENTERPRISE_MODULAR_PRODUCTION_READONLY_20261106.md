# Activación parcial segura: cotizador informativo de Enterprise Modular

Fecha: 2026-11-06. Alcance: organización empresarial autenticada y su administrador.

- La bandera **GARCILOGA_ENTERPRISE_MODULAR_READONLY=1** habilita únicamente la visualización y la simulación de importes. Requiere **CODEZERO_WORKSPACE_PRODUCTION=1**, **CODEZERO_ENVIRONMENT=production**, **VERCEL_ENV=production** y URL exacta de Supabase productivo.
- No habilita ninguna ruta de cobro, persistencia de cotizaciones, activación de derechos, cambios de contrato ni escritura de Stripe.
- El motor de propuestas sigue identificado como no aprobado. Los importes son estimados, anuales, en MXN antes de IVA y no constituyen una oferta vinculante.
- Los administradores entran desde *Mi plan*; la empresa interna conserva su exención.
- El preview Sandbox continúa gobernado por GARCILOGA_ENTERPRISE_MODULAR_PREVIEW y separado del nuevo visor.
- El checkout empresarial comercial **NO** está implementado; requiere Stripe Live prices, webhook firmado, contrato fiscal y reconciliación de licencias, después de validar seguridad.
- Las pruebas E2E generales son asesoras según política del repositorio; nunca se desactiva aislamiento entre empresas ni validación del importe pagado.

El env flag de visor debe configurarse únicamente tras completar el build del PR, sin habilitar ningún flag de pagos.
