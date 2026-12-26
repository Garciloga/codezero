# Enterprise Modular — revisión read-only de divergencia con main (fase 29)

**Repositorio:** `Garciloga/codezero`. **PR #595 DRAFT**.
**Fecha de lectura:** 5–6 noviembre de 2026.
**Acción aplicada:** solo lectura GitHub de comparación, sin rebase/merge ni despliegue a producción.

## Resultados consultados

- La comparación `main` → `integration/enterprise-modular-main-20261105` devolvió **387 commits ahead, 345 behind** (las cifras cambian según avanzan otras ramas).
- En las listas de archivos reportados por ambos sentidos de comparación se observaron **172 rutas Enterprise y 291 rutas de main**, con **una ruta textual coincidente: `package.json`**. Esto no demuestra ausencia de conflictos de importación, navegación, SQL o comportamiento. Las listas también pueden estar sujetas a límites del proveedor; repetir antes de reconciliar.
- En `package.json`, `dependencies` y `devDependencies` coincidían; las diferencias relevantes eran **scripts**.
- Main incorporó `test:vision3:mobile`, `qa:vision3:mobile`, `test:jornada:pulse`, `test:nara:publishing`, más pruebas visuales, Nara y ausencias en `prebuild`.
- Enterprise incorporó `test:enterprise-modular:offline` y lo ejecuta al final de su `prebuild`, pero todavía NO contiene todos los scripts nuevos de main. Una sustitución ciega de `package.json` borraría validaciones del proyecto.

## Procedimiento de reconciliación propuesto (no ejecutado)

1. Crear una **rama de integración nueva a partir del main más reciente**; no usar el PR antiguo como estado final ni forzar su merge.
2. Incorporar los cambios funcionales Enterprise Modular selectivamente, conservando las rutas y módulos recientes de main.
3. Partir del `package.json` de main y **añadir** (no reemplazar) el script:
   `"test:enterprise-modular:offline": "node scripts/enterprise-modular-offline-check.mjs"`.
4. Añadir al final del `prebuild` de main `&& npm run test:enterprise-modular:offline`, preservando literalmente las pruebas visuales, Jornada, Nara, Talent, Ausencias y otros frentes recién integrados.
5. Comprobar `package-lock.json` y versiones fijadas. En esta lectura, no se detectó diferencia en dependencias `package.json`, pero eso no demuestra equivalencia del lockfile.
6. Correr `npm ci`, pruebas unitarias específicas, `tsc --noEmit` y build Next en una vista previa del nuevo commit. Mantener los flags QA, Live y descuentos apagados.
7. Verificar permisos multiempresa, decisiones comerciales por propietario y separación de cobros TEST/Live. No habilitar producción hasta reconciliar migraciones y prueba autenticada de roles.
8. No usar E2E ni GitHub Actions como bloqueo automático del desarrollo/vista previa; tampoco presentarlos como realizados si no existen.

**Riesgo residual:** incluso sin coincidencia directa de rutas, un `import` añadido por Enterprise puede referirse a un módulo de main que cambió de firma o puede duplicar funcionalidad. Requiere compilación real de la rama reconciliada, comparación por SHA y revisión de navegación.
