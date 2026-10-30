# Nara · QA transaccional real (30 de octubre de 2026)

## Pruebas completadas sobre Supabase QA
Se utilizó exclusivamente el proyecto \`garciloga-qa\`. Estas son pruebas SQL en la base QA real, **no** un navegador ni sesiones HTTP reales.

1. **RLS con dos identidades QA:** las consultas bajo \`SET LOCAL ROLE authenticated\` y dos identidades distintas solo devolvieron los tickets y mensajes propios. \`anon\` no pudo consultar tickets, un FAQ no publicado permaneció oculto y las escrituras directas fueron denegadas.
2. **RPC real \`mutate_support_ticket\`:** crear dos tickets, creación de mensajes iniciales, reintento idempotente (sin duplicado), rechazo de respuesta del otro dueño, conflicto para \`request_id\` reutilizado con un fingerprint distinto y respuestas válidas de ambos titulares.
3. **Limpieza demostrada:** cada secuencia usó \`BEGIN\` / \`ROLLBACK\`. Después, QA registró **0 tickets, 0 mensajes y 0 FAQs ficticias persistentes**.

## Reproducibilidad y salvaguardas
- \`supabase/qa/tests/nara-support-transactional-rls.sql\`
- \`supabase/qa/tests/nara-support-rpc-lifecycle.sql\`
- \`tests/nara-qa-sql-regression.test.mjs\` revisa el alcance, la salvaguarda QA y el rollback.
- Ambos SQL incluyen una guardia que exige la política exclusivamente QA \`qa_support_tickets_own\`; en producción actual esa política no existe, por lo que fallan antes de crear casos.
- Ejecutar **solo en QA**, desde una conexión administrativa autorizada; no reutilizar en producción. Si una instrucción falla, verificar que la transacción completa se revirtió antes de reintentar.

## Límites y pendientes
No se verificó sesión de navegador, cookies, CSRF/origen, carga de adjuntos, notificaciones, ticket mostrado en interfaz ni separación de organizaciones por membresía; las pruebas utilizaron dos usuarios distintos como criterio de propietario. La compilación GitHub Actions sigue fallando con cero pasos; no se acredita un build PASS. Falta una certificación E2E PC y Android de la misma revisión de código.

**No se desplegó, no se cambió esquema, no se enviaron correos ni se conservaron tickets ficticios.**
