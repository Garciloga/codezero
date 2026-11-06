# Nara · Marketing autónomo (alineación del objetivo, 2026-11-05)

## Objetivo del propietario
**Nara dirige el marketing orgánico de Garciloga sin pedir aprobación individual por publicación.** Debe idear campañas, crear textos ES/EN, programar, publicar a través de conectores autorizados, verificar estados reales, analizar resultados y optimizar. El propietario supervisa, puede pausar o cambiar límites; no opera cada publicación.

## Automatización ya existente en ChatGPT
La tarea **Autopiloto marketing Garciloga** (ID `6aebd8374f4c8191a1a8a5a1ec79bc7f`) aparece habilitada con frecuencia semanal, lunes 08:00 hora `America/Mexico_City`, a partir del 9 de noviembre de 2026. Su prompt ya dice explícitamente: "No crees otra tarea ni dependas de aprobar cada post orgánico dentro de estas reglas."
- Buffer: organización `6aebe46b95256ef5ab1d9eba`, LinkedIn corporativo conectado.
- Metricool: marca `7325810`; Facebook, Instagram y TikTok.
- Límite existente **3 piezas orgánicas nuevas por semana entre todas las redes**, respetar límites gratuitos y no más de una pieza al día por canal.
- **Cero gasto**, anuncios, spam, mensajes privados automáticos, afirmaciones no verificadas o información sensible.
- No hay ejecución registrada al revisar la tarea. Esto no acredita publicaciones realizadas.

### Regla de coordinación
**No desplegar dos motores de publicación independientes**: la tarea actual de ChatGPT es el ejecutor operativo autorizado hasta que se decida una migración expresa a un solo motor dentro de Garciloga. Una futura activación del worker interno debe exigir desactivar/traspasar el antiguo ejecutor, consultar posts externos, conciliar IDs y verificar que ninguna publicación se duplique.

## Cambios de rumbo en PR #591
- El flujo `submit → approve → schedule` anterior deja de ser obligatorio cuando el propietario delega la política permanente de autonomía.
- `nara.marketing_autonomy_policy`: delegación revocable del propietario, canales y límite diario; sin autorización de gasto publicitario.
- `public.nara_queue_autonomous_schedule`: programa automáticamente **en la cola interna** si la política está habilitada y el trabajo cumple las reglas. Registra `authorization_source='standing_policy'`; `approved_by` referencia al titular que delegó la política, **no** implica revisión humana de ese post.
- `nara.claim_approved_publication` actualizado: si el propietario pausa o cambia versión de la política, esos trabajos ya no se reclaman para envío.
- `/admin/nara-publications`: panel de autonomía, pausa y supervisión; **sin aprobación por pieza en modo autónomo**.
- **Actualización de desarrollo:** ahora existen en la rama el motor editorial bilingüe, creatividades estáticas, exportación local de video, planificación semanal, lectura de Buffer y adaptador HTTP de programación con comprobante remoto. **Siguen apagados en el backend** hasta un traspaso comprobado y credenciales válidas. La conexión de ChatGPT no transfiere credenciales a Vercel y la API directa de Metricool requiere un plan de pago.
- `GARCILOGA_NARA_QUEUE_ENABLED` y `GARCILOGA_NARA_AUTONOMOUS_SCHEDULING_ENABLED` permanecen apagados por defecto; nunca se activaron en producción.

## QA
Migraciones `20261105121500`, `20261105123000` y `20261105124500` aplicadas solo a `garciloga-qa`. Pruebas con `BEGIN/ROLLBACK`: programación autónoma bajo política, límite diario, pausa y denegación de claim, edición sin doble contabilizar cuota. Tablas sin registros persistidos tras rollback. Falta validación autenticada de la interfaz y runner CI completo.

## Próximo trabajo correcto
Priorizar visibilidad, conciliación, calidad, medición y coordinación con el **único autopiloto existente**; luego considerar mover su ejecución al backend, solo si aporta valor tangible sin duplicar publicaciones o aumentar costo.


## Actualización técnica posterior — contenidos automáticos
El PR #591 incorpora `nara.editorial_weekly_ideas`, un registro de hasta tres ideas originales por semana CDMX, y `/api/cron/nara-editorial-plan` para generarlas usando la política delegada y métricas verificadas cuando existan. No hay aprobación individual en ese proceso, ni publicación automática del nuevo backend. La ruta cron usa un secreto de servidor, está OFF por defecto y no está programada en `vercel.json` todavía. Las pruebas operativas de credenciales, transferencias y medios siguen pendientes.
