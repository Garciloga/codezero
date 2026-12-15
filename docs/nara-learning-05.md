# Nara 0.5 — Aprendizaje supervisado de casos resueltos

**Implementación offline**, sin conectar aún tablas de tickets, sin exportar datos de clientes, sin IA externa y sin tocar producción.

La entrada requiere que un humano haya confirmado resolución, revisado eliminación de datos personales y autorizado uso interno. El motor vuelve a comprobar patrones de riesgo (contactos, identificadores, IP, enlaces y credenciales). Si la revisión falla, no se crea propuesta. La detección es preventiva y no constituye anonimización garantizada.

Las propuestas generadas conservan solo síntomas, pasos, solución y módulo, sin IDs de casos/usuarios/empresas. Un segundo revisor registra una decisión ligada al fingerprint; ese registro no autentica al revisor ni publica información. Para cualquier respuesta futura se exige además revisión editorial, código y despliegue independientes.

**Siguiente integración**: primero diseñar un pipeline seguro de revisión desde el backend con permisos, consentimiento/base legal y pruebas multiempresa. No enviar automáticamente tickets reales a este módulo. Ejecutar `node --test tests/nara-learning-cases.test.mjs`, typecheck y build en la rama.
