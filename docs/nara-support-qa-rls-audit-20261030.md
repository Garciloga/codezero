# Nara · Auditoría de permisos de soporte, QA vs producción
**Fecha:** 2026-10-30. **Alcance:** consultas de metadatos SQL, sin modificación de registros.

## Resultado confirmado de solo lectura
- Proyecto de pruebas \`garciloga-qa\`: **5/5 comprobaciones de permisos PASS**.
- Proyecto \`codezero\` (producción): **5/5 comprobaciones de permisos PASS**.
- Recurso reproducible: \`supabase/qa/tests/nara-support-readonly-contract.sql\`.
- Las tablas \`support_tickets\`, \`support_ticket_messages\` y \`support_faqs\` tienen RLS activo.
- Las políticas SELECT de tickets/mensajes limitan lectura mediante \`auth.uid()\` y propietario; FAQs visibles solo si \`published\`.
- Los roles \`anon\` y \`authenticated\` no tienen permisos directos de escritura a tickets/mensajes; \`mutate_support_ticket\` y \`stage_private_ticket_evidence\` no están expuestos a esos roles y solo están habilitados para \`service_role\`.
- Se verificó explícitamente la existencia de las funciones y que no sean \`SECURITY DEFINER\`.
- El proyecto QA tiene **0 tickets y 0 mensajes** al momento de la revisión. Por tanto, **no** fue posible demostrar aislamiento de dos clientes mediante la API real y dos sesiones distintas.

## Interpretación correcta
Esta evidencia acredita **configuración de políticas y permisos**, no demuestra autorización correcta del backend, funcionamiento completo del formulario, ni que un ticket recién creado sea visible a su propietario. Tampoco prueba que el servicio use exclusivamente cuentas QA al ejecutar E2E.

## Casos aún requeridos para certificar Nara 1.0
1. Dos usuarios QA de empresas distintas, ambos con sesión autenticada real; generar exclusivamente tickets sintéticos y sin PII.
2. Comprobar creación con el formulario (web y Android), clasificación, estado, reintento con request ID e historial; documentar URL, hora y SHA probado.
3. A puede leer, responder y ver solo sus tickets; B no puede acceder al ticket de A, ni adivinando su número. Comprobar también mensajes y adjuntos.
4. Verificar que las llamadas directas no autorizadas a las RPC o al Data API son rechazadas.
5. Confirmar que el aprendizaje de Nara **no** consume datos de tickets ni publica respuestas por sí solo.
6. Eliminar datos ficticios después de pruebas, sin borrar registros reales ni modificar producción.

**Estado:** permiso/RLS verificados por metadatos; E2E multiempresa y build bloqueados. No promocionar a producción desde este diagnóstico.
