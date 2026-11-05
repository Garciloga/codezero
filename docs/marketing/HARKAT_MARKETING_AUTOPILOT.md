# Harkat Marketing Autopilot — versión 1, 2026-11-04

## Alcance verificado
- Marca Metricool Garciloga: brand ID `7325810` (zona America/Mexico_City).
- Facebook y TikTok aparecen vinculados en los datos de marca; Instagram y LinkedIn no.
- Cuatro publicaciones orgánicas **programadas**, con `autoPublish:true`, en Facebook, para 5, 7, 10 y 12 de noviembre 2026. En el planificador deben verificarse los estados definitivos.
- Se ha creado automatización de ChatGPT "Autopiloto marketing Garciloga", recurrente los lunes, hora de mañana CDMX. Se encarga de revisar y preparar hasta 3 publicaciones por semana; no presupone éxito futuro ni evita las restricciones del proveedor.

## Reglas editoriales y de costos
1. Solo orgánico, costo objetivo adicional MXN $0. Ningún anuncio promocionado; no activar pagos.
2. Contenido original ES/EN sobre habilidades, desarrollo de talento, Prisma, mapa de decisiones, Talent y Harkat, con afirmaciones verificables.
3. Hasta 20 publicaciones al mes en Metricool Free, contemplando las existentes; no duplicar día/tema.
4. `autoPublish=true` requiere un proveedor y un medio admitido. Facebook texto sí; TikTok requiere imagen/video válido. LinkedIn requiere conexión/plan compatible.
5. Nunca enviar mensajes no solicitados, ni simular conversaciones o conversiones. Habilitar mensajería solo tras OAuth oficial, permisos aprobados, reglas anti-spam y consentimiento.
6. No guardar tokens ni secretos en el repositorio o navegador; credenciales solo en secret stores.
7. La programación no equivale a publicación: revisar estado posterior y registrar errores.

## Siguientes fases técnicas (no implementadas aquí)
- OAuth oficial Meta + webhooks de mensajes, rate limits, idempotencia y envío de prospectos a CRM Harkat.
- Gestor real de campañas, almacenamiento en Supabase con RLS de propietario, cola y auditoría de resultados.
- Instagram, LinkedIn y TikTok tras verificar capacidades/medio/API y el costo real.
- Servicio de generación programada y supervisión; los límites gratuitos pueden impedir ejecución continua.

## Operación
Abrir `/admin/marketing/autopilot` como propietario y revisar el estado real de los posts en Metricool. Este panel es un registro operativo inicial, no un tablero sincronizado ni un publicador propio.
