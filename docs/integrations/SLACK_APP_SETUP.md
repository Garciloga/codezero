# Slack app (no secrets)

This YAML is a template for the Garciloga-owned Slack app installed independently
by each customer company. It is NOT an app in the user's personal Slack workspace.

1. In the Slack developer portal, create an app from manifest
   docs/integrations/slack-app-manifest.yaml in a non-production test workspace.
2. Before switching on events, deploy the Events API URL to a staging HTTPS host,
   configure SLACK_SIGNING_SECRET + SLACK_APP_ID on that host and enable
   GARCILOGA_SLACK_EVENTS_ENABLED=1 only in staging.
3. Configure the OAuth redirect URI to the exact staging callback URL. Do not
   use a production URL until stage E2E is signed off.
4. Set server-only SLACK_CLIENT_ID, SLACK_CLIENT_SECRET, SLACK_REDIRECT_URI,
   SLACK_ENCRYPTION_KEY (32 random bytes as 64 hex digits), and
   GARCILOGA_SLACK_INSTALLATIONS_ENABLED=1 in the QA deployment only.
5. Connect company A to workspace A, company B to workspace B, test rejection
   of connecting a single Slack team to two Garciloga companies, then
   test authorized channel selection, token rotation, disconnection, and
   uninstall events.
6. Enable app distribution for third-party Slack workspaces after security and
   privacy review. Slack workspace administrators may be asked to approve installs.
7. Token rotation is intentionally disabled in the template until it has a
   live refresh-token test. The server implements conditional rotation but does
   not replace a staging E2E.
8. Automatic notifications and Nara Slack bot are not yet enabled; the initial
   release is installation + channel setup + optional diagnostic test only.

The eventual production app must use https://garciloga.com as the canonical host
only after the domain is verified and routing works. Keep app credentials out of
the manifest, git, browser and Android clients.
