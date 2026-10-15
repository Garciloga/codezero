# Diccionario QA · captura de solo lectura

Capturado: `2026-10-15T21:11:37.078183+00:00`. Proyecto: `lfbviwinvgcydgcpfezp`. Metadatos observados; no prueba de permisos efectivos ni declaración de esquema productivo.

No se leyeron filas de clientes. Las políticas se inventarían por nombre/comando/roles; se omiten expresiones, cuerpos de funciones y valores por defecto. Tipos y nulabilidad proceden de pg_attribute; restricciones de dominio, CHECK, índices y triggers están fuera del alcance.

## auth.audit_log_entries

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| instance_id | uuid | True |
| id | uuid | False |
| payload | json | True |
| created_at | timestamp with time zone | True |
| ip_address | character varying(64) | False |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.


## auth.custom_oauth_providers

Tipo `r`; RLS `False`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| provider_type | text | False |
| identifier | text | False |
| name | text | False |
| client_id | text | False |
| client_secret | text | False |
| acceptable_client_ids | text[] | False |
| scopes | text[] | False |
| pkce_enabled | boolean | False |
| attribute_mapping | jsonb | False |
| authorization_params | jsonb | False |
| enabled | boolean | False |
| email_optional | boolean | False |
| issuer | text | True |
| discovery_url | text | True |
| skip_nonce_check | boolean | False |
| cached_discovery | jsonb | True |
| discovery_cached_at | timestamp with time zone | True |
| authorization_url | text | True |
| token_url | text | True |
| userinfo_url | text | True |
| jwks_uri | text | True |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |
| custom_claims_allowlist | text[] | False |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.


## auth.flow_state

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| user_id | uuid | True |
| auth_code | text | True |
| code_challenge_method | auth.code_challenge_method | True |
| code_challenge | text | True |
| provider_type | text | False |
| provider_access_token | text | True |
| provider_refresh_token | text | True |
| created_at | timestamp with time zone | True |
| updated_at | timestamp with time zone | True |
| authentication_method | text | False |
| auth_code_issued_at | timestamp with time zone | True |
| invite_token | text | True |
| referrer | text | True |
| oauth_client_state_id | uuid | True |
| linking_target_id | uuid | True |
| email_optional | boolean | False |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.


## auth.identities

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| provider_id | text | False |
| user_id | uuid | False |
| identity_data | jsonb | False |
| provider | text | False |
| last_sign_in_at | timestamp with time zone | True |
| created_at | timestamp with time zone | True |
| updated_at | timestamp with time zone | True |
| email | text | True |
| id | uuid | False |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `identities_user_id_fkey`: (user_id) → `auth.users` (id).

## auth.instances

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| uuid | uuid | True |
| raw_base_config | text | True |
| created_at | timestamp with time zone | True |
| updated_at | timestamp with time zone | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.


## auth.mfa_amr_claims

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| session_id | uuid | False |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |
| authentication_method | text | False |
| id | uuid | False |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `mfa_amr_claims_session_id_fkey`: (session_id) → `auth.sessions` (id).

## auth.mfa_challenges

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| factor_id | uuid | False |
| created_at | timestamp with time zone | False |
| verified_at | timestamp with time zone | True |
| ip_address | inet | False |
| otp_code | text | True |
| web_authn_session_data | jsonb | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `mfa_challenges_auth_factor_id_fkey`: (factor_id) → `auth.mfa_factors` (id).

## auth.mfa_factors

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| user_id | uuid | False |
| friendly_name | text | True |
| factor_type | auth.factor_type | False |
| status | auth.factor_status | False |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |
| secret | text | True |
| phone | text | True |
| last_challenged_at | timestamp with time zone | True |
| web_authn_credential | jsonb | True |
| web_authn_aaguid | uuid | True |
| last_webauthn_challenge_data | jsonb | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `mfa_factors_user_id_fkey`: (user_id) → `auth.users` (id).

## auth.mfa_recovery_code_sets

Tipo `r`; RLS `False`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| user_id | uuid | False |
| mfa_factor_id | uuid | False |
| failed_verification_count | integer | False |
| verification_locked_until | timestamp with time zone | True |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `mfa_recovery_code_sets_mfa_factor_id_fkey`: (mfa_factor_id) → `auth.mfa_factors` (id).
- FK `mfa_recovery_code_sets_user_id_fkey`: (user_id) → `auth.users` (id).

## auth.mfa_recovery_codes

Tipo `r`; RLS `False`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| mfa_recovery_code_set_id | uuid | False |
| code_hash | text | False |
| consumed_at | timestamp with time zone | True |
| created_at | timestamp with time zone | False |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `mfa_recovery_codes_mfa_recovery_code_set_id_fkey`: (mfa_recovery_code_set_id) → `auth.mfa_recovery_code_sets` (id).

## auth.oauth_authorizations

Tipo `r`; RLS `False`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| authorization_id | text | False |
| client_id | uuid | False |
| user_id | uuid | True |
| redirect_uri | text | False |
| scope | text | False |
| state | text | True |
| resource | text | True |
| code_challenge | text | True |
| code_challenge_method | auth.code_challenge_method | True |
| response_type | auth.oauth_response_type | False |
| status | auth.oauth_authorization_status | False |
| authorization_code | text | True |
| created_at | timestamp with time zone | False |
| expires_at | timestamp with time zone | False |
| approved_at | timestamp with time zone | True |
| nonce | text | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `oauth_authorizations_client_id_fkey`: (client_id) → `auth.oauth_clients` (id).
- FK `oauth_authorizations_user_id_fkey`: (user_id) → `auth.users` (id).

## auth.oauth_client_states

Tipo `r`; RLS `False`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| provider_type | text | False |
| code_verifier | text | True |
| created_at | timestamp with time zone | False |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.


## auth.oauth_clients

Tipo `r`; RLS `False`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| client_secret_hash | text | True |
| registration_type | auth.oauth_registration_type | False |
| redirect_uris | text | False |
| grant_types | text | False |
| client_name | text | True |
| client_uri | text | True |
| logo_uri | text | True |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |
| deleted_at | timestamp with time zone | True |
| client_type | auth.oauth_client_type | False |
| token_endpoint_auth_method | text | False |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.


## auth.oauth_consents

Tipo `r`; RLS `False`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| user_id | uuid | False |
| client_id | uuid | False |
| scopes | text | False |
| granted_at | timestamp with time zone | False |
| revoked_at | timestamp with time zone | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `oauth_consents_client_id_fkey`: (client_id) → `auth.oauth_clients` (id).
- FK `oauth_consents_user_id_fkey`: (user_id) → `auth.users` (id).

## auth.one_time_tokens

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| user_id | uuid | False |
| token_type | auth.one_time_token_type | False |
| token_hash | text | False |
| relates_to | text | False |
| created_at | timestamp without time zone | False |
| updated_at | timestamp without time zone | False |
| expires_at | timestamp with time zone | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `one_time_tokens_user_id_fkey`: (user_id) → `auth.users` (id).

## auth.refresh_tokens

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| instance_id | uuid | True |
| id | bigint | False |
| token | character varying(255) | True |
| user_id | character varying(255) | True |
| revoked | boolean | True |
| created_at | timestamp with time zone | True |
| updated_at | timestamp with time zone | True |
| parent | character varying(255) | True |
| session_id | uuid | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `refresh_tokens_session_id_fkey`: (session_id) → `auth.sessions` (id).

## auth.saml_providers

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| sso_provider_id | uuid | False |
| entity_id | text | False |
| metadata_xml | text | False |
| metadata_url | text | True |
| attribute_mapping | jsonb | True |
| created_at | timestamp with time zone | True |
| updated_at | timestamp with time zone | True |
| name_id_format | text | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `saml_providers_sso_provider_id_fkey`: (sso_provider_id) → `auth.sso_providers` (id).

## auth.saml_relay_states

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| sso_provider_id | uuid | False |
| request_id | text | False |
| for_email | text | True |
| redirect_to | text | True |
| created_at | timestamp with time zone | True |
| updated_at | timestamp with time zone | True |
| flow_state_id | uuid | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `saml_relay_states_flow_state_id_fkey`: (flow_state_id) → `auth.flow_state` (id).
- FK `saml_relay_states_sso_provider_id_fkey`: (sso_provider_id) → `auth.sso_providers` (id).

## auth.schema_migrations

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| version | character varying(255) | False |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.


## auth.scim_tokens

Tipo `r`; RLS `False`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| sso_provider_id | uuid | False |
| token_hash | text | False |
| prefix | text | False |
| created_at | timestamp with time zone | False |
| expires_at | timestamp with time zone | True |
| revoked_at | timestamp with time zone | True |
| last_used_at | timestamp with time zone | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `scim_tokens_sso_provider_id_fkey`: (sso_provider_id) → `auth.sso_providers` (id).

## auth.scim_users

Tipo `r`; RLS `False`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| sso_provider_id | uuid | False |
| user_id | uuid | True |
| resource | jsonb | False |
| user_name | text | False |
| external_id | text | True |
| active | boolean | False |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |
| deleted_at | timestamp with time zone | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `scim_users_sso_provider_id_fkey`: (sso_provider_id) → `auth.sso_providers` (id).
- FK `scim_users_user_id_fkey`: (user_id) → `auth.users` (id).

## auth.sessions

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| user_id | uuid | False |
| created_at | timestamp with time zone | True |
| updated_at | timestamp with time zone | True |
| factor_id | uuid | True |
| aal | auth.aal_level | True |
| not_after | timestamp with time zone | True |
| refreshed_at | timestamp without time zone | True |
| user_agent | text | True |
| ip | inet | True |
| tag | text | True |
| oauth_client_id | uuid | True |
| refresh_token_hmac_key | text | True |
| refresh_token_counter | bigint | True |
| scopes | text | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `sessions_oauth_client_id_fkey`: (oauth_client_id) → `auth.oauth_clients` (id).
- FK `sessions_user_id_fkey`: (user_id) → `auth.users` (id).

## auth.sso_domains

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| sso_provider_id | uuid | False |
| domain | text | False |
| created_at | timestamp with time zone | True |
| updated_at | timestamp with time zone | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `sso_domains_sso_provider_id_fkey`: (sso_provider_id) → `auth.sso_providers` (id).

## auth.sso_providers

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| resource_id | text | True |
| created_at | timestamp with time zone | True |
| updated_at | timestamp with time zone | True |
| disabled | boolean | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.


## auth.users

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| instance_id | uuid | True |
| id | uuid | False |
| aud | character varying(255) | True |
| role | character varying(255) | True |
| email | character varying(255) | True |
| encrypted_password | character varying(255) | True |
| email_confirmed_at | timestamp with time zone | True |
| invited_at | timestamp with time zone | True |
| confirmation_token | character varying(255) | True |
| confirmation_sent_at | timestamp with time zone | True |
| recovery_token | character varying(255) | True |
| recovery_sent_at | timestamp with time zone | True |
| email_change_token_new | character varying(255) | True |
| email_change | character varying(255) | True |
| email_change_sent_at | timestamp with time zone | True |
| last_sign_in_at | timestamp with time zone | True |
| raw_app_meta_data | jsonb | True |
| raw_user_meta_data | jsonb | True |
| is_super_admin | boolean | True |
| created_at | timestamp with time zone | True |
| updated_at | timestamp with time zone | True |
| phone | text | True |
| phone_confirmed_at | timestamp with time zone | True |
| phone_change | text | True |
| phone_change_token | character varying(255) | True |
| phone_change_sent_at | timestamp with time zone | True |
| confirmed_at | timestamp with time zone | True |
| email_change_token_current | character varying(255) | True |
| email_change_confirm_status | smallint | True |
| banned_until | timestamp with time zone | True |
| reauthentication_token | character varying(255) | True |
| reauthentication_sent_at | timestamp with time zone | True |
| is_sso_user | boolean | False |
| deleted_at | timestamp with time zone | True |
| is_anonymous | boolean | False |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.


## auth.webauthn_challenges

Tipo `r`; RLS `False`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| user_id | uuid | True |
| challenge_type | text | False |
| session_data | jsonb | False |
| created_at | timestamp with time zone | False |
| expires_at | timestamp with time zone | False |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `webauthn_challenges_user_id_fkey`: (user_id) → `auth.users` (id).

## auth.webauthn_credentials

Tipo `r`; RLS `False`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| user_id | uuid | False |
| credential_id | bytea | False |
| public_key | bytea | False |
| attestation_type | text | False |
| aaguid | uuid | True |
| sign_count | bigint | False |
| transports | jsonb | False |
| backup_eligible | boolean | False |
| backed_up | boolean | False |
| friendly_name | text | False |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |
| last_used_at | timestamp with time zone | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.

- FK `webauthn_credentials_user_id_fkey`: (user_id) → `auth.users` (id).

## codezero_private.organization_access

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| organization_id | uuid | False |
| viewer_id | uuid | False |
| target_id | uuid | False |
| can_manage | boolean | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_org_access_own [SELECT / authenticated / PERMISSIVE].

- FK `organization_access_organization_id_target_id_fkey`: (organization_id, target_id) → `public.organization_memberships` (organization_id, user_id).
- FK `organization_access_organization_id_viewer_id_fkey`: (organization_id, viewer_id) → `public.organization_memberships` (organization_id, user_id).

## codezero_private.qa_organization_seat_limits

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| organization_id | uuid | False |
| max_seats | integer | False |
| updated_at | timestamp with time zone | False |

Grants observados: service_role:SELECT.

Políticas: qa_only_server_reads_seat_limits [SELECT / service_role / PERMISSIVE].

- FK `qa_organization_seat_limits_organization_id_fkey`: (organization_id) → `public.organizations` (id).

## public.account_entitlements

Tipo `v`; RLS `False`; FORCE RLS `False`; security_invoker `True`.

| Columna | Tipo | Nullable |
|---|---|---|
| user_id | uuid | True |
| plan_name | text | True |
| exercise_limit | integer | True |
| exam_limit | integer | True |
| ai_query_limit | integer | True |
| project_limit | integer | True |
| usage | jsonb | True |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: ninguna.


## public.addon_waitlist

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| user_id | uuid | False |
| addon_key | text | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:DELETE; authenticated:INSERT; authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: waitlist_own_delete [DELETE / authenticated / PERMISSIVE]; waitlist_own_insert [INSERT / authenticated / PERMISSIVE]; waitlist_own_read [SELECT / authenticated / PERMISSIVE].

- FK `addon_waitlist_addon_key_fkey`: (addon_key) → `public.addons` (key).
- FK `addon_waitlist_user_id_fkey`: (user_id) → `auth.users` (id).

## public.addons

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| key | text | False |
| label | text | False |
| billing_type | text | False |
| entitlement_key | text | False |
| monthly_limit | integer | True |
| status | text | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: addon_catalog_active_account [SELECT / authenticated / PERMISSIVE].


## public.api_rate_limits

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| bucket_key | text | False |
| bucket_start | timestamp with time zone | False |
| request_count | integer | False |

Grants observados: service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_no_client_rate_limits [ALL / anon,authenticated / PERMISSIVE].


## public.certificates

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| user_id | uuid | False |
| certificate_type | text | False |
| title | text | False |
| issued_at | timestamp with time zone | False |
| metadata | jsonb | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_certificates_own [SELECT / authenticated / PERMISSIVE].

- FK `certificates_user_id_fkey`: (user_id) → `auth.users` (id).

## public.course_level_progress_qa

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| user_id | uuid | False |
| course_id | bigint | False |
| level_id | bigint | False |
| mastery | numeric | False |
| xp | integer | False |
| verification_state | text | False |
| recorded_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_scoped_progress_own [SELECT / authenticated / PERMISSIVE].

- FK `course_level_progress_qa_course_id_fkey`: (course_id) → `public.courses` (id).
- FK `course_level_progress_qa_level_id_course_id_fkey`: (level_id, course_id) → `public.levels` (id, course_id).
- FK `course_level_progress_qa_user_id_fkey`: (user_id) → `public.profiles` (id).

## public.courses

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| slug | text | False |
| title | text | False |
| description | text | True |
| status | text | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_courses_published [SELECT / authenticated / PERMISSIVE]; qa_security_active_account_select [SELECT / authenticated / RESTRICTIVE].


## public.exam_attempts

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| user_id | uuid | False |
| exam_id | bigint | False |
| score | integer | False |
| passed | boolean | False |
| answers | jsonb | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_exam_attempt_own [SELECT / authenticated / PERMISSIVE].

- FK `exam_attempts_exam_id_fkey`: (exam_id) → `public.level_exams` (id).
- FK `exam_attempts_user_id_fkey`: (user_id) → `auth.users` (id).

## public.exam_questions

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| exam_id | bigint | False |
| slug | text | False |
| prompt | text | False |
| options | jsonb | False |
| sort_order | integer | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_exam_questions [SELECT / authenticated / PERMISSIVE]; qa_security_active_account_select [SELECT / authenticated / RESTRICTIVE].

- FK `exam_questions_exam_id_fkey`: (exam_id) → `public.level_exams` (id).

## public.exam_solutions

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| question_id | bigint | False |
| correct_answer | text | False |

Grants observados: service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_no_client_exam_solutions [ALL / anon,authenticated / PERMISSIVE].

- FK `exam_solutions_question_id_fkey`: (question_id) → `public.exam_questions` (id).

## public.exercise_attempts

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| user_id | uuid | False |
| exercise_id | bigint | False |
| answer | text | False |
| is_correct | boolean | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_exercise_attempt_own [SELECT / authenticated / PERMISSIVE].

- FK `exercise_attempts_exercise_id_fkey`: (exercise_id) → `public.exercises` (id).
- FK `exercise_attempts_user_id_fkey`: (user_id) → `auth.users` (id).

## public.exercise_solutions

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| exercise_id | bigint | False |
| correct_answer | text | False |

Grants observados: service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_no_client_exercise_solutions [ALL / anon,authenticated / PERMISSIVE].

- FK `exercise_solutions_exercise_id_fkey`: (exercise_id) → `public.exercises` (id).

## public.exercises

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| lesson_id | bigint | False |
| slug | text | False |
| prompt | text | False |
| kind | text | False |
| options | jsonb | False |
| explanation | text | True |
| sort_order | integer | False |
| status | text | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_exercises_published [SELECT / authenticated / PERMISSIVE]; qa_security_active_account_select [SELECT / authenticated / RESTRICTIVE].

- FK `exercises_lesson_id_fkey`: (lesson_id) → `public.lessons` (id).

## public.issued_block_diplomas

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| user_id | uuid | False |
| level_id | bigint | False |
| level_number | integer | False |
| learner_name | text | False |
| block_title | text | False |
| requirements | jsonb | False |
| issued_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_diploma_read [SELECT / authenticated / PERMISSIVE].

- FK `issued_block_diplomas_level_id_fkey`: (level_id) → `public.levels` (id).
- FK `issued_block_diplomas_user_id_fkey`: (user_id) → `auth.users` (id).

## public.learning_assignments

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| organization_id | uuid | False |
| user_id | uuid | False |
| activity_key | text | False |
| activity_type | text | False |
| activity_id | bigint | False |
| title | text | False |
| competency | text | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_assignment_read [SELECT / authenticated / PERMISSIVE].

- FK `learning_assignments_organization_id_user_id_fkey`: (organization_id, user_id) → `public.organization_memberships` (organization_id, user_id).

## public.learning_errors

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| organization_id | uuid | False |
| user_id | uuid | False |
| activity_key | text | False |
| event_key | text | False |
| category | text | False |
| occurred_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_error_read [SELECT / authenticated / PERMISSIVE].

- FK `learning_errors_organization_id_user_id_activity_key_fkey`: (organization_id, user_id, activity_key) → `public.learning_assignments` (organization_id, user_id, activity_key).

## public.learning_evidence

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| organization_id | uuid | False |
| user_id | uuid | False |
| activity_key | text | False |
| completed | boolean | False |
| score | integer | True |
| observed_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_evidence_read [SELECT / authenticated / PERMISSIVE].

- FK `learning_evidence_organization_id_user_id_activity_key_fkey`: (organization_id, user_id, activity_key) → `public.learning_assignments` (organization_id, user_id, activity_key).

## public.lesson_progress

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| user_id | uuid | False |
| lesson_id | bigint | False |
| status | text | False |
| progress_percent | integer | False |
| started_at | timestamp with time zone | True |
| completed_at | timestamp with time zone | True |
| updated_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_lesson_progress_own [SELECT / authenticated / PERMISSIVE].

- FK `lesson_progress_lesson_id_fkey`: (lesson_id) → `public.lessons` (id).
- FK `lesson_progress_user_id_fkey`: (user_id) → `auth.users` (id).

## public.lessons

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| level_id | bigint | False |
| slug | text | False |
| title | text | False |
| description | text | True |
| content | text | True |
| estimated_minutes | integer | False |
| sort_order | integer | False |
| status | text | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_lessons_published [SELECT / authenticated / PERMISSIVE]; qa_security_active_account_select [SELECT / authenticated / RESTRICTIVE].

- FK `lessons_level_id_fkey`: (level_id) → `public.levels` (id).

## public.level_exams

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| level_id | bigint | False |
| slug | text | False |
| title | text | False |
| description | text | True |
| passing_score | integer | False |
| question_count | integer | False |
| status | text | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_exams_published [SELECT / authenticated / PERMISSIVE]; qa_security_active_account_select [SELECT / authenticated / RESTRICTIVE].

- FK `level_exams_level_id_fkey`: (level_id) → `public.levels` (id).

## public.level_projects

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| level_id | bigint | False |
| slug | text | False |
| title | text | False |
| brief | text | False |
| requirements | jsonb | False |
| status | text | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_projects_published [SELECT / authenticated / PERMISSIVE]; qa_security_active_account_select [SELECT / authenticated / RESTRICTIVE].

- FK `level_projects_level_id_fkey`: (level_id) → `public.levels` (id).

## public.levels

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| course_id | bigint | False |
| level_number | integer | False |
| slug | text | False |
| title | text | False |
| description | text | True |
| estimated_hours | integer | False |
| sort_order | integer | False |
| status | text | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_levels_free [SELECT / authenticated / PERMISSIVE].

- FK `levels_course_id_fkey`: (course_id) → `public.courses` (id).

## public.organization_audit_log

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| organization_id | uuid | False |
| actor_id | uuid | False |
| target_id | uuid | True |
| action | text | False |
| metadata | jsonb | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_audit_read [SELECT / authenticated / PERMISSIVE].

- FK `organization_audit_log_actor_id_fkey`: (actor_id) → `auth.users` (id).
- FK `organization_audit_log_organization_id_fkey`: (organization_id) → `public.organizations` (id).
- FK `organization_audit_log_target_id_fkey`: (target_id) → `auth.users` (id).

## public.organization_invitations

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| organization_id | uuid | False |
| email | text | False |
| role | text | False |
| reports_to | uuid | True |
| created_by | uuid | False |
| expires_at | timestamp with time zone | False |
| accepted_user_id | uuid | True |
| accepted_at | timestamp with time zone | True |
| revoked_at | timestamp with time zone | True |
| revoked_by | uuid | True |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_invitation_read [SELECT / authenticated / PERMISSIVE].

- FK `organization_invitations_accepted_user_id_fkey`: (accepted_user_id) → `auth.users` (id).
- FK `organization_invitations_created_by_fkey`: (created_by) → `auth.users` (id).
- FK `organization_invitations_organization_id_fkey`: (organization_id) → `public.organizations` (id).
- FK `organization_invitations_organization_id_reports_to_fkey`: (organization_id, reports_to) → `public.organization_memberships` (organization_id, user_id).
- FK `organization_invitations_revoked_by_fkey`: (revoked_by) → `auth.users` (id).

## public.organization_memberships

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| organization_id | uuid | False |
| user_id | uuid | False |
| display_name | text | False |
| role | text | False |
| reports_to | uuid | True |
| active | boolean | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_org_membership_read [SELECT / authenticated / PERMISSIVE].

- FK `organization_memberships_organization_id_fkey`: (organization_id) → `public.organizations` (id).
- FK `organization_memberships_organization_id_reports_to_fkey`: (organization_id, reports_to) → `public.organization_memberships` (organization_id, user_id).
- FK `organization_memberships_user_id_fkey`: (user_id) → `auth.users` (id).

## public.organizations

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| name | text | False |
| active | boolean | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_org_read [SELECT / authenticated / PERMISSIVE].


## public.plans

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| name | text | False |
| price_monthly_cents | integer | False |
| exercise_limit | integer | False |
| exam_limit | integer | False |
| ai_query_limit | integer | False |
| project_limit | integer | False |
| sort_order | integer | False |
| stripe_price_id | text | True |
| active | boolean | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_plans_active_read [SELECT / authenticated / PERMISSIVE].


## public.private_practice_progress

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| user_id | uuid | False |
| progress | jsonb | False |
| revision | integer | False |
| updated_at | timestamp with time zone | False |

Grants observados: authenticated:INSERT; authenticated:SELECT; authenticated:UPDATE; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: private_practice_insert [INSERT / authenticated / PERMISSIVE]; private_practice_read [SELECT / authenticated / PERMISSIVE]; private_practice_update [UPDATE / authenticated / PERMISSIVE].

- FK `private_practice_progress_user_id_fkey`: (user_id) → `auth.users` (id).

## public.profiles

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| email | text | False |
| full_name | text | True |
| role | user_role | False |
| status | account_status | False |
| plan_name | text | False |
| stripe_customer_id | text | True |
| stripe_subscription_id | text | True |
| avatar_version | uuid | True |
| billing_status | text | True |
| learning_position_key | text | True |
| stripe_cancel_at_period_end | boolean | False |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_profile_read_self [SELECT / authenticated / PERMISSIVE]; qa_profile_update_name_self [UPDATE / authenticated / PERMISSIVE].

- FK `profiles_id_fkey`: (id) → `auth.users` (id).

## public.progress

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| user_id | uuid | False |
| level | integer | False |
| mastery | numeric(5,2) | False |
| xp | integer | False |
| updated_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_progress_read_self [SELECT / authenticated / PERMISSIVE].

- FK `progress_user_id_fkey`: (user_id) → `public.profiles` (id).

## public.project_submissions

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| user_id | uuid | False |
| project_id | bigint | False |
| submission_text | text | False |
| status | text | False |
| score | integer | True |
| feedback | text | True |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_project_submission_own [SELECT / authenticated / PERMISSIVE].

- FK `project_submissions_project_id_fkey`: (project_id) → `public.level_projects` (id).
- FK `project_submissions_user_id_fkey`: (user_id) → `auth.users` (id).

## public.qa_course_lesson_observations

Tipo `v`; RLS `False`; FORCE RLS `False`; security_invoker `True`.

| Columna | Tipo | Nullable |
|---|---|---|
| user_id | uuid | True |
| course_id | bigint | True |
| level_id | bigint | True |
| level_number | integer | True |
| legacy_completed_lessons | bigint | True |
| latest_observed_at | timestamp with time zone | True |
| verified_for_unlock | boolean | True |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: ninguna.


## public.support_faq_feedback

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| faq_id | bigint | False |
| user_id | uuid | False |
| helpful | boolean | False |
| query_text | text | True |
| created_at | timestamp with time zone | False |

Grants observados: service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_no_client_faq_feedback [ALL / anon,authenticated / PERMISSIVE].

- FK `support_faq_feedback_faq_id_fkey`: (faq_id) → `public.support_faqs` (id).
- FK `support_faq_feedback_user_id_fkey`: (user_id) → `auth.users` (id).

## public.support_faqs

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| slug | text | False |
| question | text | False |
| answer | text | False |
| category | text | False |
| keywords | text[] | False |
| status | text | False |
| notion_url | text | True |
| sort_order | integer | False |
| search_vector | tsvector | True |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |

Grants observados: anon:SELECT; authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_support_faq_published [SELECT / anon,authenticated / PERMISSIVE].


## public.support_suggestions

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| user_id | uuid | False |
| title | text | False |
| detail | text | False |
| category | text | False |
| status | text | False |
| admin_notes | text | True |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_support_suggestions_own [SELECT / authenticated / PERMISSIVE].

- FK `support_suggestions_user_id_fkey`: (user_id) → `auth.users` (id).

## public.support_ticket_messages

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| ticket_id | bigint | False |
| sender_user_id | uuid | True |
| sender_role | text | False |
| body | text | False |
| created_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_support_messages_own [SELECT / authenticated / PERMISSIVE].

- FK `support_ticket_messages_sender_user_id_fkey`: (sender_user_id) → `auth.users` (id).
- FK `support_ticket_messages_ticket_id_fkey`: (ticket_id) → `public.support_tickets` (id).

## public.support_tickets

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | bigint | False |
| user_id | uuid | False |
| subject | text | False |
| description | text | False |
| category | text | False |
| priority | text | False |
| status | text | False |
| original_query | text | True |
| viewed_faq_ids | bigint[] | False |
| assigned_to | uuid | True |
| resolved_at | timestamp with time zone | True |
| closed_at | timestamp with time zone | True |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_support_tickets_own [SELECT / authenticated / PERMISSIVE].

- FK `support_tickets_assigned_to_fkey`: (assigned_to) → `auth.users` (id).
- FK `support_tickets_user_id_fkey`: (user_id) → `auth.users` (id).

## public.usage_monthly

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| user_id | uuid | False |
| period_start | date | False |
| exercises | integer | False |
| exams | integer | False |
| ai_queries | integer | False |
| projects | integer | False |

Grants observados: authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_usage_read_self [SELECT / authenticated / PERMISSIVE].

- FK `usage_monthly_user_id_fkey`: (user_id) → `public.profiles` (id).

## public.user_preferences

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| user_id | uuid | False |
| mode | text | False |
| accent | text | False |
| updated_at | timestamp with time zone | False |

Grants observados: authenticated:INSERT; authenticated:SELECT; authenticated:UPDATE; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: qa_pref_insert [INSERT / authenticated / PERMISSIVE]; qa_pref_read [SELECT / authenticated / PERMISSIVE]; qa_pref_update [UPDATE / authenticated / PERMISSIVE].

- FK `user_preferences_user_id_fkey`: (user_id) → `auth.users` (id).

## storage.buckets

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | text | False |
| name | text | False |
| owner | uuid | True |
| created_at | timestamp with time zone | True |
| updated_at | timestamp with time zone | True |
| public | boolean | True |
| avif_autodetection | boolean | True |
| file_size_limit | bigint | True |
| allowed_mime_types | text[] | True |
| owner_id | text | True |
| type | storage.buckettype | False |
| versioning_status | text | False |
| lifecycle_configuration | jsonb | True |
| lifecycle_configuration_generation | uuid | True |

Grants observados: anon:DELETE; anon:INSERT; anon:SELECT; anon:UPDATE; authenticated:DELETE; authenticated:INSERT; authenticated:SELECT; authenticated:UPDATE; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: ninguna.


## storage.buckets_analytics

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| name | text | False |
| type | storage.buckettype | False |
| format | text | False |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |
| id | uuid | False |
| deleted_at | timestamp with time zone | True |

Grants observados: anon:DELETE; anon:INSERT; anon:SELECT; anon:UPDATE; authenticated:DELETE; authenticated:INSERT; authenticated:SELECT; authenticated:UPDATE; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: ninguna.


## storage.buckets_vectors

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | text | False |
| type | storage.buckettype | False |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |

Grants observados: anon:SELECT; authenticated:SELECT; service_role:SELECT.

Políticas: ninguna.


## storage.migrations

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | integer | False |
| name | character varying(100) | False |
| hash | character varying(40) | False |
| executed_at | timestamp without time zone | True |

Grants observados: ninguno en roles inventariados.

Políticas: ninguna.


## storage.objects

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| bucket_id | text | True |
| name | text | True |
| owner | uuid | True |
| created_at | timestamp with time zone | True |
| updated_at | timestamp with time zone | True |
| last_accessed_at | timestamp with time zone | True |
| metadata | jsonb | True |
| path_tokens | text[] | True |
| version | text | True |
| owner_id | text | True |
| user_metadata | jsonb | True |
| archived_at | timestamp with time zone | True |
| is_delete_marker | boolean | False |
| is_versioned | boolean | False |

Grants observados: anon:DELETE; anon:INSERT; anon:SELECT; anon:UPDATE; authenticated:DELETE; authenticated:INSERT; authenticated:SELECT; authenticated:UPDATE; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: ninguna.

- FK `objects_bucketId_fkey`: (bucket_id) → `storage.buckets` (id).

## storage.s3_multipart_uploads

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | text | False |
| in_progress_size | bigint | False |
| upload_signature | text | False |
| bucket_id | text | False |
| key | text | False |
| version | text | False |
| owner_id | text | True |
| created_at | timestamp with time zone | False |
| user_metadata | jsonb | True |
| metadata | jsonb | True |

Grants observados: anon:SELECT; authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: ninguna.

- FK `s3_multipart_uploads_bucket_id_fkey`: (bucket_id) → `storage.buckets` (id).

## storage.s3_multipart_uploads_parts

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | False |
| upload_id | text | False |
| size | bigint | False |
| part_number | integer | False |
| bucket_id | text | False |
| key | text | False |
| etag | text | False |
| owner_id | text | True |
| version | text | False |
| created_at | timestamp with time zone | False |

Grants observados: anon:SELECT; authenticated:SELECT; service_role:DELETE; service_role:INSERT; service_role:REFERENCES; service_role:SELECT; service_role:TRIGGER; service_role:TRUNCATE; service_role:UPDATE.

Políticas: ninguna.

- FK `s3_multipart_uploads_parts_bucket_id_fkey`: (bucket_id) → `storage.buckets` (id).
- FK `s3_multipart_uploads_parts_upload_id_fkey`: (upload_id) → `storage.s3_multipart_uploads` (id).

## storage.vector_indexes

Tipo `r`; RLS `True`; FORCE RLS `False`; security_invoker `False`.

| Columna | Tipo | Nullable |
|---|---|---|
| id | text | False |
| name | text | False |
| bucket_id | text | False |
| data_type | text | False |
| dimension | integer | False |
| distance_metric | text | False |
| metadata_configuration | jsonb | True |
| created_at | timestamp with time zone | False |
| updated_at | timestamp with time zone | False |

Grants observados: anon:SELECT; authenticated:SELECT; service_role:SELECT.

Políticas: ninguna.

- FK `vector_indexes_bucket_id_fkey`: (bucket_id) → `storage.buckets_vectors` (id).

## Funciones observadas en public/codezero_private

- `codezero_private.qa_assert_seat_capacity(p_org uuid, p_require_limit boolean)` → `void`; requeridos 1; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `codezero_private.qa_invitation_accept_guard()` → `trigger`; requeridos 0; SECURITY DEFINER `False`; EXECUTE efectivo observado: anon, authenticated, service_role.
- `codezero_private.qa_invitation_before_insert()` → `trigger`; requeridos 0; SECURITY DEFINER `False`; EXECUTE efectivo observado: anon, authenticated, service_role.
- `codezero_private.qa_invite_count_guard()` → `trigger`; requeridos 0; SECURITY DEFINER `False`; EXECUTE efectivo observado: anon, authenticated, service_role.
- `codezero_private.qa_limit_change_guard()` → `trigger`; requeridos 0; SECURITY DEFINER `False`; EXECUTE efectivo observado: anon, authenticated, service_role.
- `codezero_private.qa_member_seat_guard()` → `trigger`; requeridos 0; SECURITY DEFINER `False`; EXECUTE efectivo observado: anon, authenticated, service_role.
- `codezero_private.qa_profile_status_rebuild()` → `trigger`; requeridos 0; SECURITY DEFINER `False`; EXECUTE efectivo observado: anon, authenticated, service_role.
- `public.accept_workspace_invitation(p_invite uuid, p_actor uuid, p_verified_email text, p_name text)` → `uuid`; requeridos 4; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `public.assign_workspace_activity(p_org uuid, p_actor uuid, p_user uuid, p_type text, p_id bigint, p_competency text)` → `void`; requeridos 6; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `public.consume_api_rate_limit(p_bucket_key text, p_limit integer, p_window_seconds integer)` → `jsonb`; requeridos 3; SECURITY DEFINER `True`; EXECUTE efectivo observado: service_role.
- `public.create_workspace_invitation(p_org uuid, p_actor uuid, p_email text, p_role text, p_reports uuid)` → `uuid`; requeridos 5; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `public.create_workspace_organization(p_actor uuid, p_name text)` → `uuid`; requeridos 2; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `public.issue_workspace_diploma(p_user uuid, p_level_id bigint)` → `SETOF issued_block_diplomas`; requeridos 2; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `public.qa_academic_level_readiness(p_user uuid, p_level_id bigint)` → `jsonb`; requeridos 2; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `public.qa_audit_legacy_progress(p_user uuid)` → `TABLE(legacy_level integer, legacy_mastery numeric, legacy_xp integer, published_candidate_count integer, candidate_course_ids bigint[], candidate_level_ids bigint[], reconciliation_status text)`; requeridos 1; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `public.qa_organization_seat_snapshot(p_org uuid, p_actor uuid)` → `jsonb`; requeridos 2; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `public.qa_probe_lesson_prerequisites(p_user uuid, p_lesson_id bigint)` → `boolean`; requeridos 2; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `public.qa_resolve_course_level(p_course_id bigint, p_level_number integer)` → `bigint`; requeridos 2; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `public.qa_revoke_workspace_invitation(p_invite uuid, p_actor uuid)` → `boolean`; requeridos 2; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `public.rebuild_organization_access(p_org uuid)` → `void`; requeridos 1; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `public.refresh_workspace_evidence(p_org uuid, p_actor uuid)` → `void`; requeridos 2; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
- `public.save_private_practice_progress(p_progress jsonb, p_revision integer)` → `integer`; requeridos 2; SECURITY DEFINER `False`; EXECUTE efectivo observado: authenticated, service_role.
- `public.update_workspace_member(p_org uuid, p_actor uuid, p_target uuid, p_role text, p_reports uuid, p_active boolean)` → `void`; requeridos 6; SECURITY DEFINER `False`; EXECUTE efectivo observado: service_role.
