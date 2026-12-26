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

## Auditoría de hojas globales (sesión 7)

Inventario generado desde `app/layout.tsx`. Las columnas cuentan cuántas reglas de cada tipo hay en cada hoja: son candidatas a retirarse cuando la capa Emerald ya cubra esa superficie. **No se retiró ninguna**: hacerlo exige comparar capturas reales antes y después en sesión autenticada (ver bloqueo).

| Hoja | Líneas | !important | sidebar | tarjetas | fondo | tabs móviles | botones | tablas |
|---|---|---|---|---|---|---|---|---|
| `globals.css` | 113 | 2 | 0 | 5 | 2 | 0 | 5 | 1 |
| `motion-quality.css` | 36 | 2 | 0 | 2 | 2 | 0 | 1 | 2 |
| `workspace-layout.css` | 101 | 0 | 0 | 1 | 0 | 0 | 3 | 12 |
| `roadmap-visual-quality.css` | 186 | 3 | 2 | 9 | 1 | 3 | 5 | 1 |
| `orbit-garciloga-20261021.css` | 195 | 3 | 8 | 8 | 0 | 3 | 1 | 0 |
| `orbit-visible-mobile-20261021.css` | 245 | 4 | 4 | 3 | 0 | 0 | 8 | 0 |
| `orbit-premium-dashboard-20261021.css` | 274 | 7 | 3 | 4 | 2 | 0 | 0 | 0 |
| `mobile-vertical-safearea-20261022.css` | 48 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| `enfoque-experience.css` | 137 | 4 | 2 | 0 | 0 | 5 | 0 | 0 |
| `mobile-nav-breathing-20261022.css` | 139 | 0 | 1 | 0 | 0 | 6 | 0 | 0 |
| `f6-mobile-shell-20261022.css` | 339 | 1 | 5 | 1 | 0 | 6 | 0 | 0 |
| `theme-schedule-android-20261022.css` | 70 | 0 | 0 | 0 | 1 | 1 | 0 | 0 |
| `navigation-search.css` | 95 | 1 | 7 | 0 | 0 | 0 | 0 | 0 |
| `home-personalizer.css` | 55 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| `first-visit-guide.css` | 22 | 3 | 0 | 0 | 4 | 0 | 0 | 0 |
| `enterprise-home-personalizer.css` | 54 | 1 | 0 | 1 | 0 | 0 | 1 | 0 |
| `ux-accessibility-mobile.css` | 59 | 3 | 0 | 5 | 0 | 0 | 0 | 2 |
| `focus-mode-20261022.css` | 21 | 6 | 2 | 0 | 0 | 2 | 1 | 0 |
| `design-system-20261022.css` | 137 | 0 | 4 | 2 | 2 | 1 | 13 | 7 |
| `executive-design-20261022.css` | 52 | 2 | 1 | 0 | 1 | 0 | 2 | 0 |
| `executive-structure-20261022.css` | 60 | 0 | 3 | 3 | 1 | 0 | 0 | 0 |
| `executive-refinement.css` | 40 | 1 | 0 | 0 | 0 | 0 | 3 | 0 |
| `visual-regressions-20261022.css` | 97 | 3 | 1 | 1 | 0 | 0 | 1 | 0 |
| `adaptive-workspace-mobile-20261023.css` | 207 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| `pr666-design.css` | 143 | 1 | 0 | 9 | 4 | 0 | 3 | 8 |
| `mobile-layout-finance.css` | 60 | 2 | 0 | 1 | 0 | 0 | 4 | 5 |
| `subtle-glass.css` | 51 | 0 | 2 | 0 | 0 | 3 | 0 | 0 |
| `skills-universe.css` | 29 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `learning-route-map.css` | 31 | 0 | 0 | 0 | 0 | 0 | 3 | 0 |
| `dashboard-360.css` | 18 | 0 | 0 | 1 | 1 | 0 | 0 | 0 |
| `organization-command.css` | 197 | 5 | 0 | 0 | 0 | 0 | 0 | 13 |
| `orbit-x-mobile-finish-20261028.css` | 29 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| `glass-enterprise.css` | 148 | 6 | 13 | 16 | 10 | 12 | 5 | 1 |
| `mobile-viewport.css` | 32 | 1 | 2 | 0 | 1 | 4 | 0 | 0 |
| `desktop-readability-fix-20261024.css` | 238 | 0 | 5 | 0 | 0 | 0 | 0 | 0 |
| `garciloga-unified-experience-20261024.css` | 348 | 2 | 6 | 9 | 0 | 4 | 3 | 0 |
| `garciloga-proposal-f-brand.css` | 145 | 0 | 2 | 0 | 0 | 0 | 0 | 0 |
| `garciloga-living-experience-20261024.css` | 356 | 5 | 2 | 22 | 1 | 1 | 5 | 0 |
| `garciloga-animation-contrast-hotfix-20261024.css` | 155 | 15 | 0 | 6 | 0 | 0 | 0 | 0 |
| `garciloga-visible-motion-20261024.css` | 100 | 3 | 0 | 0 | 0 | 0 | 0 | 0 |
| `inicio-legibility-20261024.css` | 192 | 23 | 2 | 0 | 0 | 5 | 0 | 0 |
| `support-launcher.css` | 271 | 12 | 0 | 0 | 0 | 0 | 0 | 0 |
| `inicio-android-stability-20261024.css` | 27 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| `eco-360.css` | 42 | 2 | 0 | 0 | 3 | 0 | 2 | 1 |
| `sala-espera-menu-legibility-20261024.css` | 141 | 0 | 4 | 0 | 0 | 0 | 0 | 0 |
| `orbit-x-design-system.css` | 126 | 0 | 0 | 11 | 2 | 0 | 0 | 0 |
| `orbit-x-mobile-navigation-polish-20261028.css` | 62 | 1 | 0 | 0 | 0 | 6 | 0 | 0 |
| `orbit-x-premium-all-modules-20261028.css` | 145 | 0 | 0 | 12 | 0 | 3 | 6 | 1 |
| `orbit-x-21-experience.css` | 58 | 0 | 7 | 0 | 0 | 0 | 0 | 0 |
| `orbit-x-22-desktop-parity.css` | 420 | 0 | 3 | 6 | 0 | 0 | 2 | 16 |
| `orbit-x-desktop-navigation-20261029.css` | 132 | 3 | 13 | 0 | 0 | 0 | 0 | 0 |
| `garciloga-global-aurora-20261029.css` | 86 | 0 | 0 | 0 | 16 | 0 | 0 | 0 |
| `orbit-x-mobile-contrast-stability-20261029.css` | 188 | 9 | 6 | 0 | 3 | 11 | 2 | 0 |
| `orbit-x-scroll-glass-header-20261029.css` | 68 | 10 | 7 | 0 | 0 | 0 | 0 | 0 |
| `android-header-shell-rescue-20261030.css` | 185 | 237 | 5 | 0 | 0 | 6 | 0 | 0 |
| `android-visual-stability-20261101.css` | 16 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `mobile-orientation-fix-20261102.css` | 107 | 50 | 0 | 0 | 0 | 0 | 5 | 0 |
| `public-premium-asymmetric-menu-20261102.css` | 132 | 3 | 0 | 0 | 0 | 0 | 0 | 0 |
| `mobile-typography-fit-20261102.css` | 187 | 0 | 0 | 8 | 0 | 0 | 2 | 0 |
| `visual-quality-20261103.css` | 53 | 0 | 0 | 0 | 0 | 0 | 4 | 0 |
| `presence.css` | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `announcements.css` | 16 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `workspace-public-surface.css` | 72 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `suite-navigation-20261103.css` | 186 | 3 | 14 | 0 | 0 | 0 | 0 | 0 |
| `garciloga-step1-experience-20261103.css` | 131 | 0 | 4 | 4 | 0 | 3 | 0 | 4 |
| `launch-premium-polish-20261104.css` | 334 | 0 | 3 | 13 | 0 | 1 | 2 | 8 |
| `premium-foundation-desktop-20261104.css` | 211 | 0 | 1 | 25 | 0 | 0 | 21 | 10 |
| `premium-workspace-shell-20261104.css` | 76 | 0 | 13 | 0 | 0 | 0 | 0 | 0 |
| `premium-home-settings-20261104.css` | 121 | 0 | 0 | 3 | 2 | 0 | 0 | 1 |
| `premium-enterprise-20261104.css` | 135 | 0 | 0 | 3 | 0 | 0 | 0 | 11 |
| `visual-2-1-fluid-quality-20261104.css` | 301 | 0 | 0 | 13 | 2 | 0 | 7 | 4 |
| `visual-2-2-enterprise-wide.css` | 331 | 0 | 1 | 19 | 0 | 0 | 17 | 17 |
| `visual-2-2-public-experience.css` | 221 | 0 | 0 | 11 | 0 | 0 | 21 | 0 |
| `visual-2-2-mobile-parity.css` | 224 | 0 | 0 | 11 | 0 | 7 | 5 | 15 |
| `design-system/tokens.css` | 72 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| `design-system/app-shell.css` | 366 | 25 | 0 | 7 | 8 | 0 | 17 | 11 |
| `design-system/emerald-premium-2.css` | 467 | 126 | 10 | 17 | 4 | 5 | 6 | 3 |
| `pocket-employee-shell.css` | 22 | 0 | 0 | 0 | 0 | 4 | 0 | 0 |
| `mobile-readable-spacing-20261111.css` | 48 | 0 | 0 | 2 | 0 | 0 | 0 | 7 |
| `mobile-redesign-a-20261118.css` | 147 | 158 | 0 | 4 | 81 | 16 | 8 | 1 |
| `mobile-layout-stability-20261120.css` | 338 | 206 | 21 | 2 | 84 | 9 | 2 | 1 |
| `crystal-clean-navigation-20261122.css` | 156 | 6 | 12 | 0 | 0 | 0 | 0 | 0 |
| `stable-cards-visual-polish-20261122.css` | 217 | 6 | 2 | 10 | 3 | 0 | 1 | 0 |
| `design-system/refresh-2026.css` | 745 | 58 | 45 | 16 | 2 | 11 | 28 | 15 |
| `ui/ui.css` | 405 | 3 | 0 | 0 | 7 | 0 | 0 | 1 |
| `app-mercury.css` | 283 | 23 | 1 | 5 | 51 | 2 | 28 | 6 |
| `ui/native-skin.css` | 149 | 5 | 4 | 0 | 33 | 0 | 0 | 0 |

Total: 87 hojas, 13283 líneas.

### Contraste WCAG (sesión 7)
Se midieron 22 pares de colores de la paleta Emerald. Tres no llegaban a AA para texto normal y se corrigieron:
- Acento claro `#0B8F63` → `#077A55`: 5.35:1 sobre blanco, 4.98:1 sobre el lienzo y 4.67:1 sobre las píldoras menta.
- Parte superior del degradado de los botones `#0E8E64` → `#0B7D58`: 5.14:1 con texto blanco.
- Indicador de tendencia: usa el nuevo acento, con 4.72:1.

En modo oscuro, todos los pares están entre 8:1 y 15:1.

## Avance estimado: ~78 %
Bloqueos reales:
1. Sin credenciales de staging no hay sesión autenticada, así que no puede haber capturas de la app real ni retiro seguro de hojas antiguas.
2. GitHub Actions no ejecuta jobs por la facturación de la cuenta.

## Sesión 8
- Asistencia, `/asistencia/historial`: nueva sección «Horas trabajadas por día» con datos reales del historial.
  - Barras de hasta los últimos 14 días con turno o jornada registrada.
  - Dona de horas trabajadas frente a las previstas, que solo aparece si hay turnos programados.
  - Los días sin marcas se muestran como «—» y no como cero.
- Guía de Nara actualizada, según la regla de AGENTS.md: nueva FAQ en `firmar-horas-periodo` y pregunta real en `usage-guide-questions.json`.
- Verificación:
  - `tsc` sin errores y `next build` compila.
  - Guías de Nara: 17 de 17. `test:time-tracking`: 105 de 105.
  - Suite completa: 8008 pasan y 67 fallan, el mismo conjunto que en `main`.
- Avance estimado: ~80 %.

## Sesión 9
- Desempeño, `/desempeno/historial/[userId]`: gráfica de barras «Resultado global por ciclo».
  - Usa el mismo dato de la tabla (`perf_subject_overall`). Los ciclos no publicados se muestran como «—», así que la confidencialidad se mantiene.
  - Solo aparece si al menos un ciclo ya está publicado.
- Guía de Nara: FAQ nueva en `analitica-y-carrera-de-desempeno` y pregunta real registrada.
- Verificación:
  - `tsc` sin errores y `next build` compila.
  - Guías de Nara: 17 de 17. `test:performance`: 5 de 5.
  - Suite completa: el mismo conjunto de 67 fallos que en `main`.
- Avance estimado: ~82 %.

## Sesión 10
- Inventory 360, pestaña «Resumen» del inventario de oficina: gráfica de dona con los totales reales por estado (asignados o prestados, en resguardo, requieren atención) y su leyenda.
  - Solo aparece si hay activos registrados y al menos uno en alguno de esos estados.
  - El inventario comercial no cambia.
- Guía de Nara `inventario-360`: ya tenía 6 FAQ, el máximo, así que se amplió la respuesta de «Resumen» y se registró una pregunta real.
- Verificación:
  - `tsc` sin errores y `next build` compila.
  - Guías de Nara: 17 de 17.
  - Suite completa: el mismo conjunto de 67 fallos que en `main`.
- Avance estimado: ~84 %.
