# Decisiones
- 2026-12-09: Auditar antes de construir. Bloques 1–3, 9 (preferencia org) y 12 ya tienen implementación sustancial; no se reescriben.
- 2026-12-09: Favoritos móviles: servidor es la fuente de verdad, localStorage solo caché. RLS por `auth.uid()`; máximo 4 rutas internas; el cliente sigue filtrando contra los accesos permitidos, así un favorito guardado nunca concede acceso.
- 2026-12-09: Sin agentes secundarios ni worktrees en esta pasada: el trabajo se hizo inline para evitar conflictos en archivos compartidos.
- 2026-12-09: Reanudación de temporadas: la lista sale del servidor (`listOwned`, ya filtrado por propietario vía RPC) y se reprocesa con `view()`; un intento que no se puede reproducir se omite en lugar de romper la lista. `/detroid/*` está excluido del manifiesto de guías de Nara, por eso no se agregó guía pública.
