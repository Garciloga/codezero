# Privacidad operativa · Fase 2 (iniciada 2026-11-05)
Esta fase complementa la matriz de 20 controles: `docs/legal/COMPLIANCE_TRUST_20_PUNTOS_20261105.md`.

## Cambios implementados en la rama
1. **Solicitudes ARCO de usuarios autenticados:** `/privacy-requests` emplea el flujo existente `/api/support/tickets`, categoría `privacidad`, actor obtenido de sesión, límite de peticiones y antifalsificación de origen. El registro genera un ticket para seguimiento y **no elimina ni exporta datos por sí solo**.
2. **Privacidad por defecto para telemetría opcional de visitas públicas:** `SiteVisit` no despacha visitas ni escribe marcas de sesión sin `accepted`. La preferencia se guarda solo en el navegador; el rechazo tiene el mismo nivel visual de acceso que la aceptación.
3. **Preferencias reversibles:** página `/cookies`, selector visible cuando no hay elección y enlace en pie público.
4. **Transparencia de usuarios con cuenta:** la telemetría opcional de visitas no reemplaza los registros operativos de seguridad, asistencia, actividad o facturación.

## Limitaciones explícitas
- Los tickets de privacidad se alojan en la infraestructura general de soporte; no se deben cargar identificaciones, documentos médicos ni otros datos sensibles. **Auditar roles que pueden leer la categoría de privacidad y segregar la cola antes de tratar anexos o documentación confidencial.**
- No hay eliminación automática; ninguna solicitud debe resolverse suprimiendo inmediatamente datos laborales, de terceros, fiscales o de auditoría. La eliminación/anonimización requiere un proceso verificado, retención obligatoria y autorización adecuada.
- No se agregó migración SQL ni se hicieron escrituras en Supabase de producción.
- Consentimiento de visitantes públicos: se controla `SiteVisit`; no debe describirse como una CMP o auditoría integral de todas las tecnologías.
- Los procesos de seguimiento de uso autenticado y presencia no se han modificado. Su finalidad y fundamento deben revisarse con asesoría legal antes de incluirlos como estrictamente necesarios.
- La elección del navegador no se sincroniza entre dispositivos; ante ausencia de preferencia se mantiene el bloqueo de la telemetría opcional.

## Inventario técnico inicial, por comprobar contra tráfico real
| Tecnología | Evidencia de código | Categoría candidata | Pendiente |
| --- | --- | --- | --- |
| Datos de sesión / autenticación | `lib/supabase-server.ts` y componentes de sesión | Necesaria | Listar claves/cookies y duración |
| Preferencia de aceptación pública | `lib/analytics-consent.ts` | Necesaria para recordar la preferencia | Verificar persistencia/borrado |
| Marca de visita en sesión | `app/components/site-visit.tsx` | Medición opcional | Confirmar que no se escribe sin aceptación |
| Eventos `/api/metrics/visit` | `app/api/metrics/visit/route.ts` | Medición opcional | Verificar solo origen consentido, otros clientes |
| Uso autenticado / presencia | `app/components/platform-usage.tsx`, `app/components/user-presence.tsx` | Operativa, fundamento pendiente | Minimización, duración, informe a empleados |
| Stripe y proveedores terceros | `app/api/stripe`, aviso de privacidad | Necesaria al contratar, según el flujo | Inspeccionar almacenamiento externo y contratos |

## P0 próximos
- Verificar permisos de acceso a tickets de privacidad (solo personal autorizado).
- Establecer workflow segregado con estados de verificación de identidad y dictamen; registro de auditoría sin documentos sensibles.
- Auditar formularios Talent (postulantes/empresas) y consentimientos versionados; comprobar bases y avisos laborales.
- Revisar plazos reales de retención, relaciones de datos y obligaciones fiscales.
- Tests funcionales de consentimiento, rechazo, cambio posterior, navegación SPA y estado al cerrar sesión.
- Revisión jurídica antes de publicar nuevo texto legal.

## Estado de pruebas
Regresiones estáticas en `tests/privacy-operations-20261105.test.mjs`. La implementación no garantiza por sí sola cumplimiento legal ni que todas las pruebas E2E hayan sido ejecutadas.
