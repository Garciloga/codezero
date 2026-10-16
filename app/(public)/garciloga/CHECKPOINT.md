# Frente 6 — Portal web y experiencia visual
Fecha: 2026-10-16
Rama exclusiva: `workstream/public-experience`
Repositorio: `Garciloga/codezero`

## Último checkpoint comprobado

- Base de trabajo: `main` en `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`.
- Commit inicial: `2440266d911a97baa50841c81a2d05d5fddd4e03`.
- Correcciones de importación y deep links: `3c217ef8b8508f15abc5dc27ff97c656f32912a0`.
- 5 rutas nuevas dentro de `app/(public)/garciloga`: landing, módulos, demo, planes y contacto.
- `showcase.module.css` mantiene el diseño aislado; ninguna hoja global alterada.
- Demo sin API, auth, Stripe ni persistencia, con datos explícitamente ficticios.
- Precios existentes recuperados desde `getPublicPlans()`; fallo del origen => no se muestran precios ficticios.
- Demo marcada `noindex`; resto de páginas tienen metadatos y canonical propios.
- Prueba estructural añadida: `tests/public-experience.test.mjs`.

## Evidencia de inspección y comprobaciones

- Confirmado el proyecto Next.js 16 y las rutas públicas preexistentes.
- Comparación GitHub `main...workstream/public-experience`: únicamente archivos nuevos del dominio público y una prueba aislada.
- 10 comprobaciones estáticas en el código recuperado de la rama, todas satisfactorias: rutas, definiciones de módulos, tabs accesibles, deep links, ausencia de escritura remota en demo, catálogo aprobado, ausencia de checkout, CSS responsive, metadata y aislamiento de rutas.
- GitHub no reportó estados de CI para el commit comprobado.

## Pendiente — no declarar terminado

1. Preparar un checkout completo y un `git worktree` local independiente, porque el entorno de esta sesión no dispone de acceso de red al repositorio privado.
2. Ejecutar `node --test tests/public-experience.test.mjs`, `npm run typecheck` y `npm run build` con dependencias instaladas.
3. Inspeccionar visualmente las 5 rutas, incluido modo móvil (320/375/768/1024/1440), 200% de zoom, teclado, lector de pantalla y preferencias de movimiento reducido.
4. Validar Core Web Vitals, Lighthouse, axe y compatibilidad Chromium/Firefox/WebKit; resolver problemas reales encontrados.
5. Completar páginas públicas SEO por funcionalidad, estados vacíos/error propios y recorridos de navegación antes de solicitar un preview.
6. Preparar una vista previa separada sólo cuando exista autorización para desplegar. No hacer merge ni modificar producción.

## Instrucciones de continuidad

Al recibir «Continúa», releer este checkpoint y comparar el HEAD actual de `workstream/public-experience` con `main`. Trabajar sólo en `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`; nunca tocar módulos internos ni CSS/configuración compartidos. No atribuir funcionamiento productivo a módulos ilustrados. Si otro frente movió `main`, no rebasar ni fusionar automáticamente. Guardar todos los avances en nuevos commits sobre la rama exclusiva.

## Estado

Primer bloque de implementación completado, validación de ejecución y preview visual todavía pendientes. **No está al 100%.**
