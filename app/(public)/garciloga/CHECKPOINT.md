# Garciloga — Frente 6 · Experiencia pública y visual
Fecha del checkpoint: 2026-10-16
Repositorio: `Garciloga/codezero`
Rama exclusiva: `workstream/public-experience`
Último commit funcional antes de actualizar este checkpoint: `15fd774967e07a00bdb393ecdd28731e668b6401`

## Alcance y estado existente

Conservar las páginas y los componentes propios del frente:
- Landing `/garciloga`, catálogo `/garciloga/modulos`, 4 páginas de detalle `/garciloga/modulos/[id]`.
- Demo ficticia `/garciloga/demo` y recorrido narrativo `/garciloga/recorrido`.
- Comparación de planes aprobados `/garciloga/planes`, preguntas `/garciloga/preguntas`, contacto `/garciloga/contacto`.
- Estados propios de carga, error y 404, CSS Module, controles accesibles y metadatos `noindex` por defecto.
- Sin formularios de pago, autenticación, persistencia de datos de demo ni APIs que ejecuten operaciones en los módulos empresariales.

## Trabajo verificado en esta continuación

1. `8d1258bb339c99fbbae6585501093c7af8ad5fda`: corrección de dos pares de contraste bajo 4.5:1 (aviso legal e icono de actividad), altura táctil de filtros de 44 px y bloqueo de todo HTTP POST/PUT/PATCH/DELETE en la herramienta QA antes de la primera navegación. Dos pruebas estructurales nuevas.
2. `caa87f245df0d943c78794e479f3d576e752d70f`: estilo independiente para `forced-colors: active`, con señales de foco y selección visibles y prueba regresiva.
3. `15fd774967e07a00bdb393ecdd28731e668b6401`: QA optativo ampliado a 11 rutas, incluidos los 4 detalles, 3 motores de navegador, 5 anchuras, verificación de H1 y meta noindex, deep links `?etapa=solucion`/`?area=soporte`, teclas End/Escape y filtros. Prueba de contrato añadida.

## Evidencia y sus límites

- GitHub comparado con `main` (SHA de referencia `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`): 24 commits ahead, 0 behind y 23 archivos cambiados. Ninguno fuera de `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`.
- Batería de 24 casos: 21 casos estructurales síncronos evaluados sobre el contenido literal recuperado de GitHub (en dos grupos), sin fallos. Tres casos asíncronos (parser TypeScript, dependencias relativas, clases CSS en checkout) **no** ejecutados. No equivalen al comando completo `node --test`.
- Test de contraste de pares explícitos en la hoja CSS conforme a 4.5:1, sin fallos. No equivale a auditoría WCAG integral.
- Sintaxis JS básica del script de QA examinada mediante parser aislado. El propio script Playwright no se ha ejecutado.
- Ninguna ejecución GitHub Actions ni estado CI reportado para la rama.
- No se creó worktree independiente; sin autenticación de clonación del repositorio privado desde el entorno local.
- No se realizó merge ni despliegue; producción sin cambios.

## Pendientes P0 y P1

1. En checkout/worktree independiente, ejecutar `node --test tests/public-experience.test.mjs`, `npm run typecheck` y `npm run build`. Corregir errores reales que aparezcan.
2. Ejecutar en entorno local (o preview autorizado) el script `app/(public)/garciloga/qa/browser-smoke.mjs` de solo lectura; revisar capturas reales de 11 rutas × 5 tamaños × 3 navegadores. El script evita llamadas HTTP de escritura, pero no se ha ejecutado aquí.
3. Probar accesibilidad real con axe, lector de pantalla y navegación por teclado, zoom 200/400%, modo de alto contraste y movimiento reducido.
4. Medir LCP, INP, CLS, Lighthouse sin inventar puntuaciones.
5. Dependencia externa del frente: `app/components/vivo-shell.tsx` del shell global no reconoce estas rutas como públicas para usuarios autenticados. Requiere coordinación con propietario; **no editar desde Frente 6**.
6. Revisar copy comercial y permisos de uso reales con los propietarios antes de cualquier publicación o indexación.
7. Vista previa de Vercel sólo con autorización expresa. No merges ni despliegues comerciales por defecto.

## Continúa

Cuando el usuario escriba «Continúa»: recuperar los HEAD y el checkpoint reales, no repetir tareas completadas; trabajar solo en `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`. Guardar commits y actualizar este archivo. Declarar `terminado` exclusivamente después de ejecutar y verificar las pruebas pendientes y completar el alcance.

**Estado actual: implementación incremental guardada, QA integral pendiente. No terminado.**
