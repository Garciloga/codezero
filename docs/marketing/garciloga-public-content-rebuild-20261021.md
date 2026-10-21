# Garciloga · Corrección real de contenido público · 21 octubre 2026

## Causa del reclamo
La actualización #160 solo ajustó textos introductorios y navegación móvil. **Cómo funciona** y **La ruta** seguían ancladas a bloques antiguos en la portada; **Novedades** seguía listando exclusivamente textos del 7–8/oct. El propietario no percibió cambios de fondo con razón.

## Solución implementada
- `/como-funciona`: nueva página de seis pasos, situación ilustrativa y distinción entre temario, plan, actividades, revisión y seguimiento autorizado.
- `/ruta`: ruta principal **por profesión** (nueve temarios en tres áreas), sin confundirla con los 15 niveles de programación opcional.
- `/programas`: catálogo con objetivo de cada puesto, tres áreas temáticas, contadores derivados del currículo y ejemplos de proyectos reales por ficha.
- `/programas/[position]`: objetivos de aprendizaje y dos proyectos identificados desde el currículo.
- `/news`: novedades reales del 21/oct, separadas de contenidos sin certificación. Enlaces públicos a Novedades visibles en menú.
- `/`: sustituye los bloques antiguos con enlaces y resumen de la nueva experiencia; mantiene id para bookmarks antiguos.
- `/roadmap`: enlaces a novedades y ruta nueva; Android descrito como APK QA privada, no publicación comercial.
- CSS responsive nuevo, sin modificar procesos empresariales, pagos, RLS, flags o PR #76.

## Verdad académica
`published.json` contiene nueve entradas de temario. Hay rutas con `editorialReview: pending` y archivos de rol con `status: editorial-draft` y `published: false`, aunque el índice público muestre el temario. Por ello usar **temario público consultable** en vez de prometer que todas sus actividades y certificados están disponibles. Los conteos de niveles, lecciones y proyectos vienen de `positionProgramTotals`.

## Novedades que sí se pueden comunicar
21/oct: #154 menú móvil, #155 soporte/archivos privados, #156 gráficos de aprendizaje, #157 ajuste dashboard, #158 puntos de lectura y reportes de evaluación, #160 renovación comercial anterior. #159 es desarrollo adicional con alcance dependiente de acceso; no anunciarlo universal.

## Publicación segura
Rama `codex/public-content-rebuild-20261021`; PR independiente. Confirmar TypeScript y build Vercel, smoke de las rutas principales y fuente HTML con encabezados distintos; después fusionar y publicar main solo SHA exacta. En Notion guardar PR, commit, deployment y pruebas; QA visual Android, autenticación y accesibilidad siguen pendientes hasta realizarlos de verdad.

## Marketing derivado
LinkedIn: «Garciloga reorganizó sus rutas de aprendizaje por puesto. Puedes explorar nueve temarios, comprender los pasos de aprendizaje y revisar ejemplos de proyectos antes de registrarte. Programación es un complemento opcional. Visita /ruta y /programas».
Facebook: «¿Qué te interesa aprender para tu trabajo? Revisa Customer Success, Onboarding, Soporte, Cuentas, Producto, Proyectos y Liderazgo. Ya contamos con temarios públicos para explorar y un recorrido más claro de cómo se aprende. /programas».
B2B: «Garciloga conecta formación por puesto, casos prácticos y evidencia de aprendizaje. El seguimiento de equipo respeta los permisos de organización. Algunas funciones avanzadas permanecen en validación. /companies».

**Estado de marketing: borrador, sin publicaciones externas ni programaciones automáticas.**
