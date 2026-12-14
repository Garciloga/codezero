# Emerald Premium 2.0: registro de avance

Rama: `claude/emerald-premium-2-global-redesign` (desde `main` en `ef9fa2b`).
Referencias: dashboard web (imagen 1) y app móvil (imagen 2) aprobadas por el propietario.

## Auditoría (bloque 1)
- `app/layout.tsx` importa unas 85 hojas globales apiladas por fecha (`orbit-*`, `garciloga-*`, `premium-*`, `visual-2-*`, `design-system/*`). Muchas redefinen lo mismo (sidebar, tarjetas, fondo) con selectores cada vez más específicos y `!important`. Esa es la principal inconsistencia.
- Los colores vienen de `lib/vivo-design.ts` (`--vivo-*`), que se comparten con Android (`mobile/shared/executive-tokens.json`) y que fijan varios tests. **No se tocaron**: la nueva capa reasigna las variables de tiempo de ejecución `--vivo-theme-*`.
- Las paletas personalizadas de empresa y de usuario (`data-custom-palette="true"`) siguen ganando: todas las reglas de color las excluyen.
- El tema claro/oscuro/por horario lo controla `appearance-provider` mediante `data-appearance`, y no cambió.

## Hecho
| Bloque | Estado | Detalle |
|---|---|---|
| 1 Auditoría | Hecho | Arriba |
| 2 Design system | Hecho (base) | `app/design-system/emerald-premium-2.css`: tokens `--ep2-*` (paleta, radios, espaciados, sombras multicapa, tipografía), roles claro/oscuro |
| 3 Tipografía | Hecho (global) | Inter/Outfit existentes, títulos 650–750, métricas grandes, `tabular-nums` |
| 4 Fondos/profundidad | Hecho | Iluminación ambiental, marca de agua G oficial en el hero, superficies por nivel |
| 5 Dashboard web | Parcial | Hero «Tu hub de talento» y tarjeta Nara IA en `/inicio`. Barra lateral translúcida con activo verde eléctrico. Barra superior translúcida. Tarjetas y reloj «Mi jornada» en Emerald. Los widgets existentes siguen con sus datos reales; no se agregaron tarjetas de asistencia, equipo ni inventario con cifras nuevas |
| 6 Gráficas | Hecho (librería) + parcial (uso) | `app/components/emerald/charts.tsx`: Donut, AreaChart, BarChart, ProgressList, Heatmap, Sparkline, Delta, ChartEmpty. Nunca dibujan valores inválidos. En uso: donut de saldos reales en Time Off y área con degradado en `OrbitChart` |
| 7 Módulos web | Parcial (CSS global) | Paneles de CSS modules, tablas, píldoras, botones, pestañas y formularios heredan el sistema. No hubo rediseño de JSX módulo por módulo |
| 8 Móvil | Hecho (shell) | Encabezado esmeralda, tarjetas claras, barra inferior translucida con áreas seguras y objetivos ≥ 48 px |
| 9 Mi jornada | Hecho (visual) | Tarjeta Emerald con reloj grande; lógica de checada intacta |
| 10 Time Off | Parcial | Donut y leyenda con saldos reales (solo políticas en días) y conteo de pendientes |
| 11 Performance | Parcial | `desempeno.module.css`: hero Emerald oscuro, paneles/listas con profundidad, botones y chips Emerald, 1 columna y objetivos ≥ 48 px en móvil. Las barras de competencias (`SkillBars`) heredan las barras globales. Lógica y confidencialidad sin cambios |
| 12 Inventory 360 | Parcial | `inventory.module.css`: variables Emerald claro/oscuro, hero, navegación, tarjetas KPI, tablas, botón primario y filtros activos. Licencias y restricciones sin cambios |
| 13 Pocket/Clásico | Parcial | Encabezado y navegación de Pocket en Emerald. Clásico usa el shell móvil común |
| 14 Nara | Parcial | Tarjeta de entrada en el dashboard; chat de Nara Conocimiento con buscador en píldora, avatar circular, burbujas Emerald y extractos con borde verde |
| 15 Transversales | Hecho (base) | Tablas, formularios, foco, modales, estados vacíos, skeleton |
| 16 Claro/oscuro | Hecho | Ambos con la misma calidad; reducción de movimiento y transparencia respetadas |
| 17 Responsividad | Verificado en el arnés | 320, 390 y 1440 px sin desbordamiento horizontal |
| 18 Fidelidad | Parcial | Capturas del arnés en `docs/design/screenshots/` |
| 19 Cierre técnico | Hecho | `next build` (tras `scripts/localization-sections.mjs`) compila sin errores. | `tsc --noEmit` sin errores. `node --test tests/*.test.mjs`: 8008 pasan y 67 fallan, **el mismo conjunto exacto que en `main` sin cambios** (anclas de Git blob en clon superficial, catálogos de i18n y otros) |
| 20 Informe | Este documento + PR |

## Capturas
`docs/design/screenshots/*.png` salen de un **arnés estático**: las hojas reales de esta capa y los componentes de gráficas reales sobre un marcado que imita el shell, con valores de muestra marcados como tales. No son capturas de la app autenticada, porque este entorno no tiene credenciales de Supabase.

## Pendiente
- Tarjetas «Mi asistencia», «Mi equipo» e «Inventory 360» en `/inicio` con agregados reales (requieren consultas por rol y permiso).
- Rediseño de JSX en Performance, Inventory 360, Harkat CRM y el panel del propietario.
- Capturas de la app real con una sesión de staging.
- Retirar progresivamente las hojas antiguas que la capa ya cubre.

## Diferencias justificadas respecto a las referencias
- El buscador, las notificaciones y el perfil usan los componentes que ya existen (no se duplicaron).
- No se muestran cifras como «97.4 %», «24 personas» o «128 equipos»: solo aparecen datos reales disponibles para el rol.
- La tarjeta Nara solo aparece si sus banderas de entorno están activas.

## Sesión 2 (sin GitHub)
- GitHub Actions no ejecuta jobs por facturación de la cuenta (también en `main`). La verificación se hizo en local.
- `next build`: compila. `tsc --noEmit`: sin errores.
- Se intentaron capturas de la app compilada. Sin Supabase real, las páginas caen en la pantalla de error de cliente; esas capturas se descartaron porque no prueban la fidelidad visual.

## Sesión 3
- Inicio, vistas de equipo y empresa: la superficie Orbit (`orbit-surface.module.css`) ahora tiene hero Emerald y un indicador destacado de cristal. Ese indicador es el «Avance de mi equipo» que ya existía, con datos reales. No se duplicó una tarjeta «Mi equipo».
- Harkat CRM: cabecera Emerald, tarjetas y KPIs con profundidad, iconos menta y números tabulares (`emerald-premium-2.css` §13).
- Panel del propietario (`/admin/direccion`): paneles Emerald en claro y oscuro.
- Verificación: `tsc` sin errores y `next build` compila. En las pruebas `orbit-x-*`, `vision-3-*`, `premium-visual-*` e `inicio-*` pasan 318 y falla 1, la misma que ya falla en `main`.

## Avance estimado: ~60 %
Pendiente:
- Rediseño de JSX módulo por módulo, más allá de la capa CSS: Onboarding, Offboarding, Screening, Prisma, Documentos y Ajustes solo heredan la capa global.
- Pantallas Clásico y Pocket propias para Performance e Inventory.
- Capturas con una sesión real.
- Retirar hojas antiguas.

## Sesión 4
- Documentos, Firmas y Offboarding (comparten `documentos.module.css`): cabecera Emerald oscura. Los botones `ghostOnDark` ya estaban diseñados para fondo oscuro. Paneles con profundidad en claro y oscuro.
- `offboarding.module.css`: el mismo tratamiento para los componentes que lo usan.
- Screening usa `desempeno.module.css`, así que ya quedó en Emerald desde la sesión 2.
- Onboarding y Prisma no tienen hoja propia de cabecera y heredan la capa global (§5 y §12).
- Verificación: `next build` compila. Pruebas de documentos, firmas y offboarding: 40 de 40.
- Avance estimado: ~65 %.

## Sesión 5
- Ajustes (`/ajustes`): cabecera Emerald oscura; entradas, contexto y selector de empresa con radio 20 px; empresa seleccionada en verde eléctrico (§14 de la capa).
- Pocket/Clásico (`mobile-workday.module.css`): secciones de asistencia, accesos rápidos, módulos y ausencias como tarjetas claras con profundidad; mosaicos de módulos táctiles con icono menta, como en la referencia.
- Verificación: `next build` compila; `test:pocket` 44/44; centro de ajustes 5/5.
- Avance estimado: ~70 %. Pendiente: Onboarding y Prisma específicos, capturas con sesión real, retiro de hojas antiguas.

## Sesión 6
- Secciones de equipo (`/teams/[org]/[section]`): Onboarding, Prisma, personas, avance y demás. Usan `sections.module.css`: cabecera Emerald oscura, métricas con profundidad y números tabulares, acciones en píldora y tarjetas de 24 px.
- `prisma-evolution/qa` es un laboratorio de QA y queda fuera del alcance público.
- Verificación: `next build` compila; pruebas de navegación de la suite y del chrome: 4 de 4.
- Avance estimado: ~75 %. Con esto, todos los módulos web listados en el bloque 7 tienen tratamiento Emerald. Pendiente: capturas con sesión real (necesitan credenciales de staging) y retiro progresivo de hojas antiguas.
