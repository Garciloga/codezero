# Portada y actualización de producto · candidato de entrega

Instrucción del propietario: crear, planear e integrar; **no desplegar hasta «despliega todo»**.

Base: PR #212, `7f9af207`. No fusionar a main ni hacer push que active previews automáticamente durante esta preparación. Los cambios se conservan en el checkout de esta conversación.

## Alcance

Nueva portada; cuatro pilares; recorrido ilustrativo accesible con detalles nativos; uso individual/equipo; página pública de búsqueda de trabajo; FAQ ampliada; navegación; resumen RV-1…RV-6; traducciones EN/PT/FR y materiales de Marketing. Se preservan endpoints y controles de acceso.

## Validación del candidato

Rama local: `codex/public-product-marketing-20261022`. Checkout: `C:/Users/isocr/Documents/Codex/2026-10-22/necesito-por-favor-que-del-repertorio`.

- Regresión ejecutada en esta sesión: **998/998 PASS**. No es el resultado heredado de #211.
- Tras los ajustes finales: **23/23** pruebas focales de traducción/diseño/navegación y **7/7** de catálogos/avisos PASS (solapadas con la regresión; no sumarlas como casos nuevos).
- `npm run build`: **PASS**, compilación, TypeScript y generación de páginas. Windows requirió ejecutar la compilación fuera del sandbox para permitir un junction local de sharp; no se modificó la configuración de despliegue.
- Auditoría: **0 traducciones faltantes activas**. Se añadieron 101 textos EN/PT/FR. Los 3261 pendientes de módulos inactivos permanecen fuera del alcance y no se presentan como traducidos.
- Presupuesto de catálogo: francés/admin **229091 bytes**, dentro del límite existente de 230000; se excluyeron del escaneo admin componentes públicos que no renderiza.
- Navegador: **27 comprobaciones** iniciales sobre nueve rutas en 320/390/1440 px, sin overflow; acordeón y enlace Buscar trabajo funcionando. Tras corregir contraste, repetición focal de portada, Buscar trabajo y Novedades en 390/1440: **6/6**, una cabecera pública y sin shell privado.
- Panel ilustrativo del hero: contraste mínimo de texto **6.09:1 claro / 10.06:1 oscuro**. Esto no equivale a certificar accesibilidad global del sitio.
- Revisión visual de capturas de escritorio y móvil. QA con configuración ficticia local, sin sesión, base de datos ni claves productivas. No se certificaron datos reales, E2E multiempresa, pagos o Android físico.
- Notion: **12 páginas actualizadas y leídas de nuevo**, con separación entre producción documentada y candidato sin desplegar. Índice en `docs/marketing/notion-sync-20261022.md`.

Evidencia local en `reports/content-release/` (excluida de Git): `tests.log`, `final-focused-tests.log`, `release-note-tests.log`, `build-final.log`, `localization-final.log`, `browser-baseline.json`, `browser.json` y capturas PNG. El ejecutor visual es `scripts/verify-public-copy-20261022.cjs`: requiere Playwright y Chrome, usa el módulo bundled de Codex o `PLAYWRIGHT_MODULE`; URL configurable con `GARCILOGA_PREVIEW_URL`. `VERIFY_PUBLIC_QUICK=1` limita la repetición focal. La regeneración editorial reutiliza `scripts/public-copy-source-20261022.json` y `scripts/update-public-copy-20261022.mjs`.

## Secuencia cuando el propietario ordene desplegar

1. Obtener main actual y revisar cambios preparados por otras conversaciones, especialmente QA, finanzas y expansión; resolver conflictos antes de integrar.
2. Regenerar catálogos, repetir pruebas afectadas y build sobre el árbol combinado. Revisar que `/buscar-trabajo` conserva shell público y está en sitemap.
3. Crear commit/PR y publicar únicamente conforme a la instrucción de despliegue. Esta preparación no ha fusionado ni publicado código.
4. Verificar SHA y disponibilidad en Vercel, portada, programas, ruta, empresas, buscar trabajo, FAQ y roadmap; las rutas privadas deben conservar autenticación y suscripciones.
5. Actualizar Notion con la revisión efectivamente publicada. Solo después se pueden usar los nuevos enlaces en publicaciones de Marketing.

## Reversión

Revertir el commit de esta entrega y reconstruir catálogos. Sin cambios de esquema, migraciones, flags, precios, cargos ni datos de usuarios que revertir.
