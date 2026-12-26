# Integración de Garciloga 360° en Zona #76

24 de octubre de 2026. Instrucción del propietario: «manda todo a zona de abordaje». Autoriza enviar el trabajo existente a la rama de integración; no fusionar main, aplicar migraciones remotas ni desplegar producción. No se da por terminado el alcance funcional aún pendiente de los ciclos 9–11.

## Combinación

- Destino existente: `release/zona-de-abordaje-20261013`, PR #76, base de integración `c88bb9eae10de97f305686fafb8069895510ca9a`.
- Origen completo: `work/garciloga-360-support-20261024`, `d561e96d00965dc9c9f8909b0fed03e0b7b9aa53` (véase SHA exacta en Git). Incluye los ocho incrementos y las correcciones de colores originales.
- Main incorporado: `2532f81de166ca77e2c76b127e8f33e1a4cfd623`, incluidos #220/#231 ya fusionados. La Zona conserva su historial; no se reemplaza ni se fuerza la rama.
- Se resolvieron los **44 archivos en conflicto**, con revisión explícita por archivo en `conflict-resolutions.json`. Ficheros adicionales automáticos se verificaron con la suite combinada. No se crearon PR duplicados.

## Resoluciones relevantes

1. Soporte: registro privado obligatorio antes de Storage, comprobación de perfil activo al descargar evidencia y observabilidad. Se conserva por separado el diario diagnóstico opcional de Zona bajo sus banderas sandbox. Si falla cualquiera de los registros requerido/activado, no se sube el archivo ni se crea el ticket. Guard de mesa del operador, idempotencia/reconciliación y acciones de tickets conservados. Tres pruebas nuevas cubren la combinación y sus denegaciones.
2. Notificaciones: centro de tareas actual, errores parciales, orden por instante numérico y accesos de correo sujetos a sus banderas. Sin activar envíos o proveedores. La campana sigue ausente sin sesión; su prueba admite el control FocusMode añadido en main sin quitar la comprobación autenticada.
3. Permisos internos: navegación por autorizaciones y separación disponible/planeado conservadas; ahora enumera los módulos realmente integrados por main. Administración de personal sigue reservada al propietario; editor académico requiere permiso más bandera. Centro de mando del propietario conservado. No cambia ninguna autorización del servidor.
4. Datos: las ocho tablas F8 se clasifican expresamente en el contrato local, con datos personales y roles/retención adecuados. No se inventa una foto de producción ni se abre un comodín que oculte tablas futuras. Se declara pendiente el calendario de retención de las colas/recibos cuando la migración no lo aprueba. Prueba nueva mantiene una tabla futura desconocida como no clasificada.
5. Público: buscador multilingüe y enlaces accesibles a niveles de Zona, contenidos/avisos de disponibilidad actuales, descargas y navegación por teclado/hash de Experience Center. Se conservan los estilos móviles/contraste y la paleta original. Prueba de enlace de precios actualizada al texto vigente y mismo destino `/roadmap`.
6. BI: precisión financiera y pruebas más estrictas conservadas, con filtros y gráficas accesibles/móviles de main; consultas reales terminan en el último día UTC completo. Sin cambios de Stripe/CFDI ni transacciones remotas.
7. Migración de evidencia: conserva el mismo constraint, con guard idempotente. No se aplica remotamente ni se añaden migraciones para resolver la integración.
8. Catálogos: unión de claves/traducciones, regeneración por secciones y cuatro textos de retención traducidos. Se mantiene el presupuesto de transferencia; sin omitir pruebas o excepciones nuevas de traducción.
9. Scripts: se conservan las pruebas de portal/visual y se incorporan las comprobaciones ampliadas de base de datos y release. Lockfile y dependencias coinciden.
10. Vercel: `git.deploymentEnabled: false` de Zona se mantiene, junto con CSP restrictiva de demos estáticas. Definiciones cron existentes conservadas; no activadas en producción. No se cambian variables remotas ni configuración de proveedores.

## Verificación

**Resultado final: 1.667/1.667 pruebas PASS; 0 FAIL; 0 SKIP. TypeScript y build PASS, 220 páginas.** Navegador: 6 gestos, 5 grupos soporte/Skills, 8 Command, 9 simuladores, 8 móvil y 9 portal con axe, todos aprobados. Los once scripts DB y veinte grupos de compañías terminaron con código 0.

Resultados y logs locales en `evidence/`. Se conservan los fallos iniciales para trazabilidad; la entrega requiere la repetición final sin fallos. Compilaciones y navegador usan configuración fija y datos sintéticos locales, sin credenciales/servicios de producción.

- Suite combinada, TypeScript y build de producción.
- Once scripts de base de datos de `npm run test:database`, más veinte grupos PostgreSQL de capacidad/licencias de compañías.
- Portal: 23 pruebas de contrato/sintaxis y nueve comprobaciones Chromium, incluida axe 2.0/2.1/2.2 AA sobre catálogo/detalle/precios en claro/oscuro y varios tamaños. Cero violaciones detectadas en ese alcance, no certificación global WCAG.
- Regresiones de Skills/rutas, soporte, Command, simuladores y móvil compartido.
- Auditoría de traducciones: cero traducciones faltantes y cero advertencias tras completar las etiquetas nuevas.

Problemas detectados y corregidos: tipos del catálogo interno al combinar su firma; clasificación F8 ausente; diagnóstico opcional de evidencias que debía conservarse además del registro privado; cuatro etiquetas de retención; expectativas antiguas de la campana/enlace de precios. Primer build falló porque un enlace simbólico de node_modules salía del directorio del worktree: se sustituyó por dependencias locales, sin cambiar Next para acomodar el entorno.

El diff completo hereda avisos de espacios/CRLF en código y evidencias históricas de main. No se reescriben evidencias anteriores para ocultarlos; los cambios de resolución se revisan sin errores de espacios propios.

## Estado de salida

**Integrado/validado localmente; PR en borrador. No listo para producción.** Permanecen: QA con Auth/RLS remotos sobre preview autorizado, pagos Stripe Test/proveedor fiscal cuando corresponda, Android/iOS compilados y dispositivos/asistencia, rendimiento representativo y aprobación posterior de merge/despliegue. No se activan escenarios, laboratorios, programas o banderas por el mero envío a Zona. Los porcentajes funcionales no aumentan por fusionar ramas.

Reversión: revertir el merge de integración sobre su primer padre retira este envío y recupera `c88bb9ea`, sin force push ni cambios de datos. No ejecutar la reversión sin revisar cambios posteriores de colaboradores.
