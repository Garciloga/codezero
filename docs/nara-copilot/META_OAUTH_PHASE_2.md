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

## Meta business configuration set by owner — 2026-11-04
- App: **Garciloga Nara Copilot**, Meta App ID (public identifier from URL): `1865787727744685`.
- Facebook Login for Business Configuration ID (public, not a secret): `2686936171777314`.
- Stored as `META_BUSINESS_CONFIG_ID` in `lib/nara-copilot/meta-connection.mjs`; `NARA_META_CONFIG_ID` permits an explicit tested override per environment. No access tokens or app secrets were inserted into Git.
- OAuth authorization URL now sends `config_id`, `response_type=code`, `override_default_response_type=true` and random one-use `state`. The six permissions come from Meta's saved configuration, **not** an independent `scope` query parameter. This avoids accidentally requesting a different permission set.
- Permissions selected in Meta by owner: `business_management`, `instagram_basic`, `instagram_content_publish`, `pages_manage_posts`, `pages_read_engagement`, `pages_show_list`. All permissions marked ready for *testing* by Meta, not app-reviewed for broader production use.
- Owner registered the QA callback URL on the Meta developer UI: `https://qa.garciloga.com/api/admin/marketing/copilot/meta/callback`.
- Owner must enter `NARA_META_APP_SECRET`, `NARA_META_TOKEN_KEY` into Vercel's protected QA environment directly, never in chat, commit history, or browser console. Ensure `NARA_META_APP_ID` agrees with the public app ID above. The Graph API version must be currently supported before enabling; keep `NARA_META_OAUTH_ENABLED=0` until QA authenticates and tests complete.
- This branch change only prepares code; it **does not** prove login, token exchange, renewal, connection or publishability. Preview host is intentionally refused by `requireMetaConfig` when the configured callback uses the QA domain; deploy reviewed code to QA before any real login.

## QA host isolation · 2026-11-05
- `nara-qa.garciloga.com` was added and verified in Vercel for Git branch `feat/nara-copilot-meta-page-selection-20261104` only.
- Do NOT redirect OAuth to the general `qa.garciloga.com`, currently bound to the separate mail-branding branch.
- Configure a new Valid OAuth Redirect URI in Meta: `https://nara-qa.garciloga.com/api/admin/marketing/copilot/meta/callback`.
- Set branch-scoped Vercel `NARA_META_REDIRECT_URI` to the new URI. Old earlier QA callback may remain registered until clean-up; the runtime now rejects it.
- Do NOT enable `NARA_META_OAUTH_ENABLED` until owner-verified auth and flow QA. Public domain verification does not prove a working OAuth flow.

## QA database guard · 2026-11-05
- Before any Meta OAuth token exchange on `nara-qa.garciloga.com`, the server validates `NEXT_PUBLIC_SUPABASE_URL` points to the dedicated QA project `lfbviwinvgcydgcpfezp.supabase.co`.
- Misconfigured, absent or production Supabase URL blocks OAuth and disables the authorization button; the page shows a safe diagnostic without exposing secrets. User must verify the preview environment's public Supabase URL and matching publishable/server keys before logging in.
- The branch-scoped `NARA_META_OAUTH_ENABLED=1` only enables the *potential* OAuth flow, not publishing, and cannot bypass this guard.
