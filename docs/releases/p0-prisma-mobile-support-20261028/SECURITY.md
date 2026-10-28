# Seguridad y aislamiento

Implementado: autenticación existente, perfil activo, política personal con relectura de sesión y plan, owner_id y organizationId:null en persistencia personal, catálogo exacto del servidor, RLS/RPC canónicos para laboratorio, separación de funciones, revocación y auditoría de operaciones sensibles corporativas, evidencias privadas y guards por puesto de #274.

El snapshot `detroid_laboratory_access_snapshot(p_actor,p_org)` es security invoker/service_role-only. El servidor fija p_actor desde getUser; clientes JWT/anon no tienen EXECUTE. Consulta perfil/empresa/membresía vigentes y grants explícitos; no usa user_metadata ni permisos can_brand/can_invite como autorización de laboratorio. La lectura de cohortes vuelve a comprobar autorización; no retorna listas de empleados o decisiones individuales.

Privilegios de lectura mínimos explícitos para el RPC sobre tablas existentes y laboratory_grants. Tablas del laboratorio mantienen RLS; intento personal y enlaces académicos no se exponen directamente a anon/authenticated.

No se activan públicamente flags. Se conservaron CODEZERO_ENVIRONMENT=sandbox y guardas existentes; no se conectó Supabase remoto ni se aplicó SQL.

Validación local de SQL del laboratorio y evidencias está descrita en PENDING-QA.md. No equivale a seguridad multiempresa formalmente verificada. Pendiente: JWT/sesiones y revocación real, esquemas completos instalados, conexiones independientes y revisión DBA, pruebas de bypass desde navegador y de todas las interfaces corporativas futuras.

No se alteraron Stripe Live, secretos, clientes reales ni producción.

## Actualización de la continuación

El nuevo GET academy rechaza cualquier parámetro de identidad/contexto y limita frecuencia por usuario verificado antes de las lecturas. La composición usa el cliente JWT existente, comprueba sesión/plan/rol antes y después y detecta nueva asignación organizacional durante la lectura. El DTO elimina respuestas, notas e identificadores privados de evidencia/submission. No se modificó la autorización de tokens de widget.
