# Bloque B: progreso, persistencia e informes

Solicitud del propietario: completar código, desarrollar, desplegar y documentar el bloque B. Este lote parte de main 47d082b y conserva el menú móvil y el bloque A publicados.

## Cambios

- Progreso alumno/manager/empresa: conserva los paneles existentes y sus denominadores, RLS y estados desconocidos; agrega reanudación de lectura desde Inicio.
- Marcador de lectura: posición 0–99 por usuario/lección en servidor, carga al reingresar y en otro dispositivo; guardado monotónico e idempotente. La identidad viene de Auth, nunca del formulario. Solo una sesión activa con acceso al nivel y lección desbloqueada puede guardar. No completa lecciones ni cambia calificaciones o certificados.
- Informe final: recupera el candidato de PR #56 sin fusionar su rama antigua. Faro incluye decisiones observables, fortalezas provisionales y apoyos; nueve programas por puesto muestran explicaciones del intento guardado y pasos 7/30/90; exámenes técnicos presentan seguimiento sin inventar competencias ni analizar respuestas no registradas.
- Plan 7/30/90 e informe posterior: conserva el despliegue #150 y corrige objetivos que podían figurar cumplidos sin puntuación. Ahora se indica evidencia insuficiente y se evita anunciar que todo el grupo cumplió cuando no es así.
- Lecturas académicas: ante errores de evidencia el endpoint no guarda ni completa; diferencia indisponibilidad de una lección bloqueada.

## Verificación y límites

Suite focal de progreso/informes: 42 pruebas PASS. Regresiones de marcador, evidencia e informes existentes: 22 PASS. TypeScript tras integrar componentes: PASS. SQL en Supabase QA alojado: guardado 75→25 conserva 75; aislamiento entre dos cuentas; escritura y RPC del cliente denegadas; no altera lesson_progress; fixtures revertidas con ROLLBACK y conteo posterior cero. Scripts adicionales permiten repetir controles locales.

El marcador es global a la cuenta para el mismo catálogo de lecciones; no comparte posiciones con managers ni otras empresas. Los datos académicos y reportes de equipo siguen bajo sus políticas existentes. La migración es aditiva: reversión de aplicación no requiere borrar posiciones guardadas. No ejecutar DROP para hacer rollback.

Pendientes que no se certifican por estas pruebas: matriz completa de registro/correo/recuperación/caducidad con Auth real, recorrido autenticado de dos organizaciones en navegador, Android físico y lector de pantalla, revisión académica/editorial humana del lenguaje orientativo. Las pruebas SQL y unitarias no equivalen a esos recorridos. DAT-02 no debe marcarse Hecha por tener código desplegado.

## Android y despliegue

Cambio web compatible con la WebView actual: no cambia host, callback, permisos ni código Kotlin. No requiere APK nuevo. Confirmar los flujos en dispositivo físico sigue pendiente.

Verificar Preview compilado del commit exacto antes de merge y producción READY después. Registrar PR, SHA final, migración productiva y despliegue en Notion. El rollback de interfaz consiste en restaurar el despliegue previo; la tabla se conserva sin pérdida de datos.

## Cierre de integración

PR #158 publicada en main 3c5f957 con Vercel dpl_3nZBnXjaB5bVixkZhDFKs6dUduA4 READY, migración aplicada en producción. Suite completa 647/647 PASS en candidato 76e9a8a, TypeScript PASS, 11 controles SQL locales PASS y SQL alojado con rollback PASS.

La extensión conecta el comparador de PR #54 al historial real que ya carga /inicio con RLS. Dos ventanas de 30 días, separadas por al menos 90 días, únicamente casos independientes revisados por manager/admin y sin errores críticos. No incluye futuro, otras cuentas/empresas ni autoevaluación. Si falta evidencia se mantiene indisponible; no asigna nivel ni aptitud laboral. Evita mostrar dos informes Faro cuando la bandera antigua estuviera activa.
