# Garciloga · Frente 6 · Portal público y experiencia visual
Fecha: 2026-10-16
Rama exclusiva: `workstream/public-experience`
Repositorio: `Garciloga/codezero`

## Estado verificable de la rama

Última rama base observada: `main` = `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`.
Commits de este frente antes de este checkpoint:
- `2440266d911a97baa50841c81a2d05d5fddd4e03`: landing, módulos, demo, planes y contacto.
- `3c217ef8b8508f15abc5dc27ff97c656f32912a0`: importación de precios y enlaces de demo.
- `1500729ad2031ecd33c9015fb9c805272e127281`: checkpoint inicial.
- `610ce61d9be9f12cc2eb9314127c1b46dde42408`: fichas de cada módulo, decisiones ficticias guiadas, navegación accesible y estados propios de carga/error/404.
- `0320e1236bb7f2606ba485a6253771f397a040a3`: pruebas estructurales ampliadas.
- `1b00570eac1b9c77bd701d90d9d50748ab1265d3`: protección SEO sin indexación por defecto y estado de deep links.

## Implementado dentro de `app/(public)/garciloga/**`

- Landing empresarial autónoma: `/garciloga`.
- Catálogo de módulos: `/garciloga/modulos`.
- 4 fichas con URL, metadatos y generación estática: `/garciloga/modulos/[id]` para personas, relaciones, formación y soporte.
- Demo `/garciloga/demo` con 4 escenarios, pestañas con navegación por teclado, filtros, decisiones ilustrativas, retroalimentación y recorrido sincronizado. Datos completamente ficticios; no hay operaciones de API ni persistencia.
- Planes `/garciloga/planes` que sólo leen el catálogo comercial existente mediante `getPublicPlans()`; si falla, no muestran importes inventados.
- Contacto `/garciloga/contacto` mediante mailto, sin formulario que transmita ni almacene datos.
- Navegación de rutas con enlace activo y estilos propios en CSS Module.
- `loading.tsx`, `error.tsx` y `not-found.tsx` sin cambiar componentes compartidos.
- Metadatos SEO propios y noindex por defecto. Variable `GARCILOGA_PUBLIC_EXPERIENCE_INDEX=1` permite habilitar indexación de páginas de marketing solo en publicación autorizada; la demo conserva noindex.
- Pruebas de estructura dentro de `tests/public-experience.test.mjs`.

## Verificaciones efectuadas

1. Comprobación de GitHub `main...workstream/public-experience`: todos los archivos modificados pertenecen a este frente; no hay merges.
2. 8 pruebas estructurales ejecutadas sobre el contenido exacto de la rama, mediante un ejecutor JavaScript aislado que reproduce los assertions de `tests/public-experience.test.mjs`: 8/8 pasan. NO equivale a haber ejecutado `node --test` en una copia completa.
3. 14 controles complementarios de rutas, roles ARIA, metadatos, no checkout, privacidad, responsive y aislamiento: 14/14 satisfactorios.
4. Resolución estática de dependencias: 25 importaciones relativas comprobadas contra el árbol real de GitHub, 0 rutas faltantes en 14 archivos TS/TSX públicos.
5. GitHub Actions: sin ejecuciones CI reportadas para esta rama; tampoco se han efectuado compilación o pruebas de navegador.

## Pendientes técnicos — no declarar 100%

1. Obtener checkout completo en worktree independiente y ejecutar `node --test tests/public-experience.test.mjs`, `npm run typecheck`, `npm run build`. Entorno actual sin acceso de red al repositorio privado; por ello no se ha podido clonar ni compilar.
2. Pruebas reales de interfaz en Chromium, Firefox y WebKit; teclado/lector de pantalla, 200% zoom y viewport 320/375/768/1024/1440.
3. Auditoría WCAG/axe y medición Lighthouse/Core Web Vitals con aplicación ejecutándose.
4. Revisar los recorridos contra el backend real sólo en modo lectura y corregir las discrepancias de marketing con el estado productivo, sin invadir otros frentes.
5. Comprobar experiencia de usuarios autenticados: el `VivoShell` compartido no incluye aún `/garciloga` en sus rutas públicas. **Requiere coordinación con el dueño del shell compartido**; no cambiarlo desde este frente.
6. Preparar previsualización de Vercel solo con autorización explícita; nunca hacer despliegue, merge ni alteración de producción sin permiso.

## Continuidad

Si el usuario escribe «Continúa», releer este archivo y las versiones actuales de `main` y `workstream/public-experience`; no asumir que permanecen iguales. Trabajar exclusivamente sobre `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`. No tocar módulos internos de identidad, RRHH, CRM, soporte o facturación ni estilos/configuración comunes.

Los tableros de muestra no constituyen datos reales ni disponibilidad comercial. Priorizar la experiencia visual navegable, pero **no publicar ni indexar por defecto**.

Estado: **funcionalidades incrementales implementadas, validaciones integrales pendientes. No terminado.**
