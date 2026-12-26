# Recuperación del inicio personalizado · 21 octubre 2026

Estado: candidato local, pendiente de integración y validación autenticada. No es un despliegue ni una certificación de lanzamiento.

## Fuentes comprobadas

- Repositorio Garciloga/codezero: main `0ae01f07aaf14ce82db10125c996e32986a2ae65`.
- Vercel: producción READY en ese mismo SHA, alias codezero-nine.vercel.app. El árbol publicado no contiene /inicio.
- PR #58: abierto, draft, no integrado, head `798a49559d6f791012a04cbbe36d75db4d018250`, con conflictos respecto a main.
- Ficha existente: https://app.notion.com/p/3f852732bf94819fbfa3c5fbdc330007. Su desarrollo histórico 100% se refiere a un subcontrol, no al dashboard completo.
- Política actual QA_E2E_POLICY.md: pruebas de navegador asesoras; unitarios, TypeScript, build, comprobaciones SQL y auditorías siguen siendo exigibles.

## Recuperado y ampliado

Se recuperaron los nueve archivos de /inicio, su helper compartido y pruebas desde PR #58 sobre el código actual, conservando el panel administrativo. Se reutilizan los tokens Vivo, las fuentes, LocalizedContent, availableHomeViews, assignedProgressSummary, lessonProgress, competencyProfile, goalProgress, accountNavigation, organizationView y readWorkspacePages.

/inicio es la entrada de login, logo y pestaña móvil. /dashboard conduce a /inicio y mantiene la ruta técnica en ?view=learning. El retorno de checkout conserva su parámetro y la experiencia anterior. El registro de retorno de activación sigue ejecutándose tras verificar usuario activo.

Mi avance incorpora prioridades, actividades, fechas, objetivos aceptados y evolución por cortes. Mi equipo conserva directorio, matriz y guía 1:1, y añade filtros de equipo, periodo, programa/puesto y competencia. Empresa conserva licencias, reportes y avance por puesto, y añade equipos, participación y brechas medidas. Los enlaces de detalle pasan por los permisos existentes.

El periodo selecciona asignaciones y planes por creación y cortes históricos por fecha. Las competencias son acumuladas al momento de consulta con el perfil/rúbrica vigentes. El promedio de equipo declara personas medidas/asignadas. La falta de asignaciones, ausencia de inicio, cero registrado, evidencia insuficiente y errores se representan por separado. Las brechas requieren tres evidencias válidas y comparación con el nivel esperado; se excluyen autoevaluaciones. No se clasifica como riesgo a alguien por un porcentaje bajo de finalización. No hay decisiones laborales automáticas.

Las lecturas nuevas usan el cliente de sesión y RLS, filtran empresa/persona y además intersectan el conjunto autorizado. No se añaden tablas, servicios, rutas de demo productivas ni credenciales. Las fuentes fallidas tienen estados explícitos. Las traducciones del dashboard tienen catálogo separado para conservar el presupuesto del catálogo UI compartido.

## Vista previa reproducible

Con dependencias instaladas: `node scripts/home-preview.cjs`; abrir http://127.0.0.1:3107/inicio. Permite revisar tres roles, seis estados, cuatro idiomas y dos temas. Usa los componentes TSX reales renderizados con datos sintéticos. Sustituye los adaptadores de Link y localización únicamente en ese proceso de revisión, sin ejecutar el cargador de sesión Next.js. No es E2E de la aplicación ni demuestra persistencia. Las acciones hacia el resto de la plataforma indican que requieren sesión real.

## Android

mobile/android es Kotlin + WebView del mismo origen HTTPS. Los enlaces internos /inicio y /dashboard conservan el origen permitido. No requiere otra capa de datos ni un dashboard nativo paralelo. No se modificó Kotlin ni se generó APK; tampoco se probó WebView, TalkBack o dispositivo físico. La compatibilidad efectiva debe verificarse después de publicar el candidato web en QA.

## Dependencias y límites

QA garciloga-qa tiene las cuentas y dos empresas existentes, y las columnas necesarias de asignaciones, evidencia, historial, perfiles y equipos. Falta learning_development_plans, correspondiente a la migración ya existente 20261008212753_learning_growth_and_notices.sql; no se aplicó automáticamente ese lote amplio. El indicador de objetivos muestra fuente no disponible.

Las pruebas SQL ejecutan SET LOCAL ROLE authenticated con sujetos de las cuentas QA. Se verificaron membresías visibles y, con fixtures dentro de una transacción revertida, asignaciones/evidencias propias y ajenas. Los dos participantes vieron 1 registro propio y los dos responsables 2 registros de su empresa; todos vieron 0 de la otra empresa. Lectura posterior: cero fixtures restantes. Son pruebas de políticas reales con contexto de identidad establecido en SQL, no login Auth real, E2E de navegador ni prueba de persistencia UI.

Compilación bloqueada en este Windows por EPERM al crear directorios dentro de .next. También se intentó compilación sin worker de webpack y se restauró la configuración después. No se certifica build ni CI. La suite general conserva ocho errores de su harness de soporte por rutas file URL de Windows; no se cambiaron ni se ocultaron esas pruebas. La auditoría de marca conserva hallazgos en fuentes preexistentes. La evidencia detallada y los recuentos finales se entregan junto al candidato.

Pendientes: compilar en un entorno compatible; conciliar el candidato con la rama actual del PR #58 sin sustituir otros cambios; reconciliar la migración de planes de QA; obtener sesiones reales y validar usuario, líder, responsable y revocación en ambas empresas; probar guardar/recargar planes y progreso; verificar lector de pantalla y revisión editorial de idiomas; QA en Android físico; revisión y despliegue según el flujo vigente. No se ha realizado push, merge ni despliegue de este lote.
