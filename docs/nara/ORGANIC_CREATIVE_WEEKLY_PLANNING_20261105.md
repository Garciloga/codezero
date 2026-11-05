# Nara Copilot · Creatividades y planificación semanal autónoma
**Fecha:** 5 de noviembre de 2026

## Desarrollo incorporado
1. **Imágenes de marca sin API generativa de pago.** `lib/marketing/nara-organic-assets.tsx` usa `next/og` y el vector G real de Garciloga para preparar piezas con la paleta verde corporativa. Temas: decisiones, equipos, crecimiento y talento. Idiomas: español e inglés. Formatos: LinkedIn/Facebook 1200×675, Instagram 1080×1350 y TikTok 1080×1920. Cada tema ofrece tres variantes: afirmación, pregunta y caminos.
2. **Ruta pública limitada** `GET /api/marketing/media/nara`, con valores `topic`, `locale`, `channel` y `variant` de listas fijas. No admite texto arbitrario ni tokens del usuario. Devuelve PNG público con caché controlada.
3. **Video vertical desde navegador** `app/components/nara-video-export.tsx`: tres escenas de marca, transiciones suaves y archivo descargable 1080×1920 creado mediante Canvas y MediaRecorder; salida WebM y, si lo admite el navegador, MP4. Clip silencioso, sin música ni narración y sin servicio externo de video. El exportador indica cuando el navegador no es compatible. No hay subida automática de videos a las redes.
4. **Integración al Centro Editorial de Nara:** las propuestas en `/api/admin/nara-editorial` incluyen las URL de las imágenes en tres variantes, además de escenas verticales; `nara-editorial-ideas.tsx` las previsualiza y ofrece exportar clips para Instagram y TikTok.
5. **Preparación semanal sin intervención por contenido:** `app/api/cron/nara-editorial-plan/route.ts` consulta la política delegada del propietario, cuentas permitidas, temas anteriores y métricas verificadas; genera hasta tres conceptos para la semana de Ciudad de México. La función persiste propuestas sin programarlas ni publicarlas.
6. **Registro SQL idempotente e inmutable:** `supabase/migrations/20261105144500_nara_autonomous_weekly_ideas.sql` crea `nara.editorial_weekly_ideas`, privada, limitada a tres ranuras globales por semana, bloqueada frente a reescrituras y repetición de cron. Exige propietario activo, política autónoma habilitada y `paid_spend_allowed=false`.
7. **Lectura semanal del propietario:** `public.nara_editorial_owner_week` suministra las ideas guardadas para su visualización en el Centro Editorial, con la etiqueta explícita `idea_only`.

## Seguridad y límites de operación
- Las ideas semanales son **solo conceptos**; no equivalen a programación en Buffer ni a publicación en Metricool.
- El cron nuevo usa `CRON_SECRET`, `GARCILOGA_NARA_OWNER_ID` y los flags `GARCILOGA_NARA_QUEUE_ENABLED=1`, `GARCILOGA_NARA_EDITORIAL_PLAN_ENABLED=1`. No existe ninguna ruta pública de escritura de planes. Los flags permanecen OFF por defecto.
- No se añadió un nuevo cron activo a `vercel.json`. Cuando termine la verificación operativa deberá programarse su ejecución y configurarse el propietario en el servidor sin exponer secretos.
- No se desarrolló un segundo publicador. La automatización de ChatGPT continúa como responsable única de Buffer/Metricool.
- La generación de clips usa las imágenes de Garciloga y no produce audio o video con voces humanas. La compatibilidad y la calidad final del archivo en Android/PC aún requieren validación con dispositivos reales.
- El render de imágenes consume recursos del Vercel contratado; no precisa contratar una API generativa adicional. No se autorizan anuncios ni gasto publicitario.

## Evidencia de esta fase
- Vista previa funcional `dpl_CFXFxPzYSQaiKMGNjkZZZDr7bHVC` para el commit `0ba6421f750e232845e41b0b6ff766f53abfb61d`: Vercel READY.
- Consultas HTTP reales a esa vista previa: imagen Instagram en español y TikTok en inglés devolvieron **200 image/png** con tamaños PNG 1080×1350 y 1080×1920; un tema no permitido devolvió **400 INVALID_CREATIVE**.
- Migración semanal aplicada exclusivamente a **garciloga-qa**. `BEGIN/ROLLBACK` confirmó inserción idempotente (2 propuestas iniciales, 0 en la segunda ejecución), lectura de dos ideas, inmutabilidad y ausencia de trabajos de publicación creados. Después de la transacción no permanecieron datos de prueba.
- Nuevas regresiones `tests/nara-organic-media.test.mjs` y `tests/nara-autonomous-weekly-plan.test.mjs` se incorporaron a `test:nara:publishing` y `prebuild`. La última compilación integral está pendiente de confirmar en este documento.

## Dependencias para cerrar el backend en producción
- Credencial oficial de Buffer instalada en el secret store de Vercel para conexión HTTP auténtica. ChatGPT y Vercel no comparten automáticamente la conexión.
- Vía autorizada, verificable y sin nuevo costo para leer y publicar mediante Metricool desde el backend; la API directa de Metricool requiere planes de pago y no se debe inventar cobertura.
- Reconciliación automática y válida de la agenda exterior; la constancia de traspaso solo puede emitirse cuando el autopiloto anterior esté realmente detenido.
- Pruebas autenticadas multirol y pruebas reales del exportador de video y de la integración con Buffer. Las E2E generales no se consideran bloqueo automático, pero la autorización multiempresa y la no duplicación sí son requisitos antes de habilitar escrituras externas.

**Estado:** desarrollado en el PR #591, no fusionado a `main`, sin migraciones a producción ni envío de publicaciones del backend.
