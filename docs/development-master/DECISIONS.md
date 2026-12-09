# Decisiones
- 2026-12-09: Auditar antes de construir. Bloques 1–3, 9 (preferencia org) y 12 ya tienen implementación sustancial; no se reescriben.
- 2026-12-09: Favoritos móviles: servidor es la fuente de verdad, localStorage solo caché. RLS por `auth.uid()`; máximo 4 rutas internas; el cliente sigue filtrando contra los accesos permitidos, así un favorito guardado nunca concede acceso.
- 2026-12-09: Sin agentes secundarios ni worktrees en esta pasada: el trabajo se hizo inline para evitar conflictos en archivos compartidos.
