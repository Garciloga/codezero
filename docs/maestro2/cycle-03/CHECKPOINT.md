# Prompt Maestro 2 · checkpoint ciclo 03

Fecha: 23 octubre 2026, America/Mexico_City. PR #228 DRAFT, rama feat/maestro2-academy-validation; commit funcional c61ed4b7336465ef7cda811fea1f660556e1d0c5. Base main contrastada mediante git fetch: 5d32b5ff. Los cambios editoriales del ciclo 02 permanecen. #227 iOS continúa separado; no fusionado ni reprobado innecesariamente.

## Entrega funcional

Prerequisitos de lectura opcionales en CourseContent, inmutables con cada versión publicada. Sintaxis editorial: `1.2 <- 1.1`; solo se admiten referencias a lecciones anteriores de esa versión. Esa restricción elimina ciclos y no permite enlazar cursos/documentos privados de otra empresa. Los cursos editoriales publicados conservan su alcance global existente; no se afirma que este incremento los convierta en catálogos empresariales privados.

Pantalla SSR oculta el cuerpo/formulario de lectura de una lección bloqueada y enlaza ancestros pendientes. Progreso e índice excluyen lecturas dependientes inválidas. Desmarcar una lectura vuelve a bloquear dependientes, incluso si su lectura directa ya está registrada. El editor muestra las reglas al revisor y verifica disponibilidad del guard de PostgreSQL antes de guardar contenido que las use. Cursos sin reglas conservan el comportamiento anterior.

La migración agrega CHECK de contenido y reemplaza mark_course_lesson_read, SECURITY INVOKER, search_path vacío, ejecución solo service_role; no añade grants de escritura para clientes. Comprueba perfil activo, curso no archivado, estado publicado, versión, referencias y todos los ancestros antes de registrar de forma idempotente. RLS propia de progreso no cambia.

## Migración y herramientas

Archivo: supabase/migrations/20261025150001_academic_lesson_prerequisites.sql. Creado primero con `supabase migration new` usando CLI 2.81.3; timestamp original 20261024003336 ajustado después de la última migración del repositorio (20261025150000 + 1 segundo) para respetar dependencias. CLI npm más reciente falló por directorio de configuración de solo lectura; el paquete npm antiguo falló en postinstall. Se utilizó el binario oficial de CLI 2.81.3, sin cambiar HOME ni secretos. Lockfile intacto.

Consultas de prueba ejecutadas con la migración real en PGlite descartable. No se aplicó a Supabase remoto. No se ejecutó asesor remoto de seguridad ni carga concurrente. Revisar privilegios/asesor y restauración en QA antes de integrar. Se consultaron changelog y documentación vigente de triggers de Supabase; no hay nuevas extensiones ni funciones privilegiadas.

## QA

Evidencia en evidence/. Prerrequisitos de contrato: 3 pruebas; ruta real con dependencias simuladas: 4; PostgreSQL real descartable: 1 escenario con múltiples verificaciones. Suite académica de base de datos anterior: 7 controles PASS. Primer pase global: 1135 PASS y 4 FAIL (manifiesto/codificación de traducciones); corregido sin relajar controles. Auditoría activa conserva 3 pendientes previos de módulos inactivos.

Resultado final de suite global y build: ver VALIDATION.md, generado al finalizar los procesos. Los logs conservan el fallo inicial y el resultado final. No inferir QA autenticado ni certificación global de pruebas de contrato o PGlite.

## Publicación y rollback

No se hizo merge, despliegue ni activación. Aplicar y validar primero la migración en QA; luego probar Preview del SHA exacto con GARCILOGA_COURSE_EDITOR y GARCILOGA_PUBLISHED_COURSES configurados solo en QA. No hay E2E autenticado remoto aprobado.

Rollback controlado: antes de revertir código/SQL si existen cursos publicados con reglas, cerrar publicación/edición mediante las banderas existentes en el entorno autorizado y verificar ausencia de contenido accesible. Conservar versiones y lecturas. No restaurar el RPC antiguo ni quitar CHECK mientras haya contenido con reglas accesible. Después evaluar en QA restauración del RPC anterior y reversión del commit, conservando datos; no se ejecutó rollback remoto. Desactivar solo la UI no constituye rollback seguro.

## Medición y pendientes

REPORT.md contiene las 42 filas. INCOMPLETE.md conserva los 42 registros y actualiza M2-05. Pesos y criterios siguen en el ledger inicial de #227, SHA 0d6636d4. M2-05 sigue en desarrollo, M2-03 bloqueada por Mac, 40 pendientes de evaluación integral. Ningún módulo integral certificado/listo; porcentajes N/D por aceptación incompleta. No se duplica PM1: no tickets, checkout, altas/bajas ni BI operativo.

## Siguiente acción exacta

Leer este checkpoint, comprobar head de #228 y main. Ejecutar en QA autorizado: crear curso con tres lecciones y cadena 1.2 <- 1.1 / 1.3 <- 1.2; aprobar con otra identidad; intentar abrir/marcar tercera sin lecturas, completar primera/segunda, comprobar desbloqueo, desmarcar primera y comprobar nuevo bloqueo. Repetir con otra persona y nueva versión: no deben heredar progreso. Confirmar que un fallo de lectura de progreso no expone cuerpos bloqueados y que la ausencia de migración rechaza guardar reglas.

Desarrollo independiente posterior: inventariar mecanismo existente de almacenamiento y adjuntos de academia. Conectar materiales privados a curso/versión, validación de archivo, descarga autorizada y revisión editorial; no reutilizar evidencias de tickets. Prerrequisitos entre cursos, programas, adjuntos y consulta completa de historial siguen pendientes. Intervención del propietario solo para autorizaciones productivas, proveedores/costos y Apple según su alcance. Sin automatización en segundo plano.
