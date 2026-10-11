-- DRAFT: additive grants to one primary staff role, never changes owner or customer membership.
CREATE TABLE IF NOT EXISTS public.platform_staff_role_grants(
 user_id uuid NOT NULL REFERENCES public.platform_staff(user_id) ON DELETE CASCADE,
 role_key text NOT NULL CHECK(role_key IN('general_admin','finance','support','customer_success','sales','marketing','academic','engineering','security')),
 granted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,role_key)
);
ALTER TABLE public.platform_staff_role_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_staff_role_grants FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON public.platform_staff_role_grants TO service_role;
