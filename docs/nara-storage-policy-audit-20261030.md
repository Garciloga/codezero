# Nara — auditoría de Storage privado (30 de octubre de 2026)

## Corrección de diagnóstico
La sospecha inicial de acceso cruzado a capturas fue **descartada tras verificar el tipo de políticas**: `company_brand_departure_cutoff` y `profile_photos_active_account` son políticas PostgreSQL **RESTRICTIVE** y no conceden acceso por sí solas. Las políticas **PERMISSIVE** de producción leídas en la revisión están delimitadas expresamente a sus propios buckets de marca empresarial y avatar.

El bucket `support-ticket-evidence` es privado en QA y PROD, con RLS habilitada sobre `storage.objects`. La inspección de políticas SELECT en ambos entornos devolvió **0 políticas permisivas no incluidas en la lista verificada**. En QA, una cuenta autenticada ajena no pudo consultar siquiera el metadato de un objeto ficticio de otro usuario.

## Pruebas reproducibles
- `supabase/qa/tests/nara-storage-policy-readonly.sql`: consulta segura de metadatos en QA o producción; comprueba el carácter privado, RLS y distingue entre políticas PERMISSIVE y RESTRICTIVE.
- `supabase/qa/tests/nara-evidence-storage-denial.sql`: **QA exclusivamente**, crea un registro temporal en `storage.objects` sin cargar bytes, verifica invisibilidad ante otro usuario y finaliza con ROLLBACK.
- `tests/nara-storage-isolation.test.mjs`: contrato estático de protección y alcance.

## Límites
No hubo archivo real almacenado en Storage durante la prueba. Esta evidencia no sustituye la comprobación HTTP de descargas autenticadas ni de las rutas de acceso de soporte. No se alteraron políticas ni objetos de producción.

## Estado
La alarma anterior sobre permisividad se corrigió expresamente: **no hay acceso cruzado demostrado**. La revisión de QA y producción fue de solo lectura excepto la prueba transaccional reversible de metadata en QA.
