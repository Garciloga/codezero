# Nara Copilot 0.2 · Meta first-party OAuth (draft integration)

## Scope
- LinkedIn and TikTok remain future official integrations. This phase adds a Meta OAuth owner connection flow for Facebook Pages and Instagram professional accounts; it deliberately does NOT create or publish any post.
- Based on PR #567 preflight. This branch is a stacked PR against #567's branch, not a production release.
- No application secrets, OAuth grants or database migrations have been installed. Existing Buffer and Metricool scheduling must remain untouched.

## OAuth implementation
1. Only Garciloga owner starts POST /api/admin/marketing/copilot/meta/start from the origin itself. Session, owner role, support-session gate, and 4 requests/hour rate limit enforced before redirect.
2. Server generates cryptographically random, opaque 256-bit state; persists only its SHA256 with actor ID, status and 10-minute expiry. If persistence is missing, fail 503 without redirecting.
3. Browser goes to Facebook Login /dialog/oauth with permissions pages_show_list, pages_read_engagement, pages_manage_posts, instagram_basic and instagram_content_publish.
4. GET /api/admin/marketing/copilot/meta/callback requires same owner and configured canonical redirect origin; claims the pending challenge by one conditional update, rejects expired/replayed/wrong-actor states. Error/denial is marked declined.
5. Authorization code exchanged server-side for a token. Token encrypted with AES-256-GCM using dedicated NARA_META_TOKEN_KEY and owner-bound AAD before saving. No raw token, code or secret is sent to browser. Connection status is pending_page_selection until pages and granted scopes are verified.
6. Until explicit verified page selection, scope introspection, user consent and a separate publish job protocol exist, Nara Copilot cannot publish direct. PR #567 preflight remains canPublish:false.

## Server-only environment variables (not currently configured)
- NARA_META_OAUTH_ENABLED=1, only after full QA.
- NARA_META_APP_ID: decimal Meta app ID.
- NARA_META_APP_SECRET: Meta App Secret, protected Vercel env; never commit or paste in chat.
- NARA_META_GRAPH_VERSION: officially supported version, e.g., v25.0 if verified at setup.
- NARA_META_REDIRECT_URI: exactly https://garciloga.com/api/admin/marketing/copilot/meta/callback for prod, or https://qa.garciloga.com/api/admin/marketing/copilot/meta/callback for QA.
- NARA_META_TOKEN_KEY: independent cryptographically random 32-byte encryption key base64 encoded, held in Vercel secrets. Rotation plan mandatory before rollout.

## Database requirements
- docs/nara-copilot/META_OAUTH_SCHEMA_CANDIDATE.sql is a design proposal, NOT a versioned migration and NOT applied.
- Generate a proper Supabase CLI migration from the validated QA schema and inspect RLS/security advisors. Do not turn on NARA_META_OAUTH_ENABLED before applying it.
- Only the service role can read encrypted data. No GRANT for users, teams, admin, anon or authenticated roles. Ensure nightly retention and expiry cleanup for challenges.
- Protect against partial exchange: if persistence fails, callback reports a generic error and marks the challenge failed. No token is logged.

## Before declaring Meta connected
- Register the first-party Meta app under the business owner and configure the exact callback URI; acquire required permissions and App Review when necessary.
- Validate Page role, linked professional IG account, granted scopes and permissions, account and asset mapping, token lifetimes/refresh, revocation.
- QA with two identities (one owner, one outsider), replay, expired state, altered host, no tables, deny/allow errors, wrong provider, interrupted database and external API, and accessibility/mobile browser.
- Audit encryption secret and changes in Vercel. Do not request private credentials via chat.
- No claims that OAuth authorization alone proves publishability.

## Links
- Official Meta collection: https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api
- Supabase server-side auth: https://supabase.com/docs/guides/auth/server-side
