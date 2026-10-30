# Slack events — staging only

- POST /api/integrations/slack/events: disabled until GARCILOGA_SLACK_EVENTS_ENABLED=1.
- Server-only SLACK_SIGNING_SECRET; optionally SLACK_APP_ID to pin a single Slack app.
- Verify exact raw body, signature and 5-minute timestamp before parsing JSON.
- Only URL verification and app_uninstalled are implemented. All other event types are acknowledged and ignored. No bot reading of messages, no Nara in Slack yet.
- An uninstall matches the Slack workspace ID and removes stored bot tokens and channel preferences.
- A failed DB update returns 503 so Slack may retry. Replays of uninstall are idempotent.
- Implement event_id deduplication and async jobs before supporting business event types.
