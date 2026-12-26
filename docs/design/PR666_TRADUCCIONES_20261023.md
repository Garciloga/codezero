# PR 666 · Traducciones pendientes · 23 octubre 2026

Se completaron las 967 cadenas de origen que faltaban en los catálogos de inglés, portugués y francés: 2901 entradas nuevas. Las 3000 advertencias previas incluían cadenas repetidas entre archivos. Español sigue siendo el idioma de origen.

El alcance incluye formularios, mensajes, ayuda para empresas, CRM, licencias, importaciones, borradores educativos, escenarios y pantallas internas de finanzas, CFDI, FinOps, operación y centro de mando. Traducir contenido de un borrador no lo publica ni cambia sus permisos o estado editorial.

## Integración

- Los tres catálogos `*-complete.json` se incorporan al traductor de servidor y a la generación de catálogos por sección.
- El endpoint de navegación admite la sección `internal`. Las páginas internas de finanzas y operación ahora renderizan sus textos mediante el traductor; la navegación y los avisos de finanzas también se traducen al renderizarse por separado.
- Los datos de personas, empresas y documentos conservan su valor original. No se modificaron acciones, métodos, nombres de campos, permisos o contratos de formularios.
- Las secciones de administración y ayuda siguen sus imports para incluir los componentes que usan, evitando transferir todos los componentes de la aplicación. El mayor catálogo es aprendizaje en francés: 225502 bytes, bajo el límite de 230000.

## Revisión y mantenimiento

Se usó traducción local con los modelos oficiales Argos 1.9 y una capa editorial versionada para corregir terminología, negaciones, restricciones y textos de negocio. El script `scripts/localization-complete.py` permite regenerar sin llamadas a servicios de traducción. Las dependencias Python y los modelos solo son necesarios para esa operación; no se agregan al producto ni al despliegue. `--reviewed-english` conserva la base inglesa revisada como pivote.

Las pruebas comprueban todas las entradas, placeholders, cifras, identificadores de permisos, alternativas separadas por barras, listas de temarios y ejemplos CSV literales. La auditoría global ahora exige cero faltantes y cero advertencias, incluidos módulos inactivos.

## Validación

`npm test`: **1064/1064 PASS**. `npm run build`: **PASS**, incluido TypeScript.

La auditoría revisó 9486 apariciones de texto de autor: cero faltantes y cero advertencias. Pasaron los presupuestos de todos los catálogos y la comprobación de contratos de los 28 archivos TSX modificados desde la base de diseño. Experience Center conserva su contenido fuera del CSS; esta entrega corresponde a los catálogos de localización de la aplicación.

La validación con clientes y los tickets de QA continúan según la decisión del propietario. Esta entrega no implica merge ni publicación en producción.
