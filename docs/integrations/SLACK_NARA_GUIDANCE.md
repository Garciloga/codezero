# Nara /nara — fase inicial no personalizada

- La plantilla de Slack define /nara y solicita el scope bot commands.
- Endpoint POST /api/integrations/slack/nara, solo si GARCILOGA_SLACK_NARA_GUIDANCE_ENABLED=1, SLACK_SIGNING_SECRET y SLACK_APP_ID.
- Firma sobre cuerpo urlencoded exacto, tiempo <= 5 minutos, tamaño máximo 8KB, team_id asociado a una conexión activa.
- Respuesta ephemeral, sin lectura ni almacenamiento del texto libre, sin llamadas a IA, sin crear/modificar tickets.
- /nara, /nara cursos y /nara tickets muestran orientación y enlaces que requieren login a Garciloga.
- No se asume que el Slack user pertenezca a Garciloga. Consultas de estado y acciones de Nara **bloqueadas** hasta implementar y probar OAuth individual de vinculación con permisos de compañía.
- No habilitar en producción antes de QA OAuth real ni revisar distribución y permisos de Slack.
