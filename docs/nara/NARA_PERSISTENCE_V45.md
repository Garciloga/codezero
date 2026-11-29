# V45 — persistencia contextual experimental

22/22 pruebas nativas Node 22.16.0 con SQLite temporal y criptografía real. Guarda hipótesis booleanas V25 con AES-256-GCM, ámbito HMAC, caducidad, control transaccional de revisión y eliminación lógica. Las pruebas usaron tokens, ámbitos y clave sintéticos. Los blobs V45 coinciden con los ejecutados.

No es autenticación de producción ni persistencia de toda la arquitectura. SQLite local no es apropiado como almacenamiento duradero de instancias efímeras de Vercel. Falta resolver ámbito a partir de sesión y membresía verificadas, almacenamiento duradero y concurrencia distribuida, gestión y rotación de claves, revisión de privacidad y eliminación de backups. La restauración de toda la base o manipulación de tombstones no queda protegida; la eliminación es lógica, no física. No almacenar datos reales hasta revisar estos requisitos. No exponer la purga global al cliente.

Reproducir: `node --test tests/nara-persistence-v45.test.mjs`. No se ejecutó toda la arquitectura en Node nativo. La cobertura V43 sigue en 102/1000 candidatas, sin certificación independiente. Puerta neuronal desactivada. Producción intacta. Conciencia no demostrada. V46: investigar recuperación semántica documental fuera del banco conocido.
