-- GARCILOGA / LOCAL QA ONLY / ACCOUNT FOUNDATION v1
-- NOT a production migration. DO NOT ADD THIS FILE TO supabase/migrations.
-- Only the Windows Docker local runner may set the one-shot session guard.
-- This file runs inside a transaction begun by the local runner.
DO $guard$
BEGIN
  IF current_setting('garciloga.local_qa_explicit', true)
      IS DISTINCT FROM 'garciloga-codezero-workspace-sandbox' THEN
    RAISE EXCEPTION 'LOCAL_QA_EXPLICIT_GUARD_REQUIRED';
  END IF;
  IF current_database() <> 'postgres'
     OR to_regclass('auth.users') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'LOCAL_SUPABASE_AUTH_PREREQUISITES_MISSING';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users LIMIT 1) THEN
    RAISE EXCEPTION 'LOCAL_AUTH_USERS_NOT_EMPTY';
  END IF;
  IF to_regclass('public.profiles') IS NOT NULL OR
     to_regclass('public.plans') IS NOT NULL OR
     to_regclass('public.usage_monthly') IS NOT NULL OR
     to_regclass('public.progress') IS NOT NULL OR
     to_regclass('public.account_entitlements') IS NOT NULL THEN
    RAISE EXCEPTION 'LOCAL_ACCOUNT_BASELINE_NOT_EMPTY';
  END IF;
END
$guard$;

CREATE TYPE public.user_role AS ENUM ('user','admin','owner');
CREATE TYPE public.account_status AS ENUM ('active','suspended','cancelled');

CREATE TABLE public.plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL UNIQUE,
 price_monthly_cents integer NOT NULL DEFAULT 0 CHECK (price_monthly_cents >= 0),
 exercise_limit integer NOT NULL DEFAULT 0,
 exam_limit integer NOT NULL DEFAULT 0,
 ai_query_limit integer NOT NULL DEFAULT 0,
 project_limit integer NOT NULL DEFAULT 0,
 sort_order integer NOT NULL DEFAULT 0,
 stripe_price_id text,
 active boolean NOT NULL DEFAULT true
);

CREATE TABLE public.profiles (
 id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 email text NOT NULL,
 full_name text,
 role public.user_role NOT NULL DEFAULT 'user',
 status public.account_status NOT NULL DEFAULT 'active',
 plan_name text NOT NULL DEFAULT 'free',
 stripe_customer_id text,
 stripe_subscription_id text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.usage_monthly (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 period_start date NOT NULL,
 exercises integer NOT NULL DEFAULT 0 CHECK(exercises >= 0),
 exams integer NOT NULL DEFAULT 0 CHECK(exams >= 0),
 ai_queries integer NOT NULL DEFAULT 0 CHECK(ai_queries >= 0),
 projects integer NOT NULL DEFAULT 0 CHECK(projects >= 0),
 PRIMARY KEY (user_id, period_start)
);

CREATE TABLE public.progress (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 level integer NOT NULL CHECK (level > 0),
 mastery numeric(5,2) NOT NULL DEFAULT 0 CHECK(mastery BETWEEN 0 AND 100),
 xp integer NOT NULL DEFAULT 0 CHECK(xp >= 0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id, level)
);

-- The only local seed is a non-billable Free plan. Payment integrations disabled.
INSERT INTO public.plans(name,price_monthly_cents,exercise_limit,exam_limit,ai_query_limit,project_limit,sort_order)
VALUES ('free',0,20,1,0,1,1);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE v_full_name text;
BEGIN
  IF jsonb_typeof(NEW.raw_user_meta_data->'full_name') = 'string' THEN
    v_full_name := btrim(NEW.raw_user_meta_data->>'full_name');
    IF length(v_full_name) NOT BETWEEN 2 AND 100 THEN
      v_full_name := NULL;
    END IF;
  END IF;
  INSERT INTO public.profiles(id,email,full_name)
  VALUES (NEW.id,NEW.email,v_full_name);
  INSERT INTO public.usage_monthly(user_id,period_start)
  VALUES(NEW.id,date_trunc('month',now())::date);
  RETURN NEW;
END
$fn$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_monthly ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY plans_read_active ON public.plans
 FOR SELECT TO authenticated USING(active);
CREATE POLICY profiles_select_own ON public.profiles
 FOR SELECT TO authenticated USING(id=(SELECT auth.uid()));
CREATE POLICY profiles_update_own_name ON public.profiles
 FOR UPDATE TO authenticated
 USING(id=(SELECT auth.uid())) WITH CHECK(id=(SELECT auth.uid()));
CREATE POLICY usage_select_own ON public.usage_monthly
 FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
CREATE POLICY progress_select_own ON public.progress
 FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));

REVOKE ALL ON public.plans,public.profiles,public.usage_monthly,public.progress FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.plans,public.profiles,public.usage_monthly,public.progress TO authenticated;
-- Column-level UPDATE only; owner/plan/status/Stripe identifiers are immutable for clients.
GRANT UPDATE (full_name) ON public.profiles TO authenticated;
GRANT ALL ON public.plans,public.profiles,public.usage_monthly,public.progress TO service_role;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC,anon,authenticated;

CREATE VIEW public.account_entitlements
WITH (security_invoker = true) AS
 SELECT p.id AS user_id,p.plan_name,
 COALESCE(pl.exercise_limit,0) AS exercise_limit,
 COALESCE(pl.exam_limit,0) AS exam_limit,
 COALESCE(pl.ai_query_limit,0) AS ai_query_limit,
 COALESCE(pl.project_limit,0) AS project_limit,
 jsonb_build_object('exercises',coalesce(u.exercises,0),'exams',coalesce(u.exams,0),
 'ai_queries',coalesce(u.ai_queries,0),'projects',coalesce(u.projects,0)) AS usage
 FROM public.profiles p
 LEFT JOIN public.plans pl ON pl.name=p.plan_name
 LEFT JOIN public.usage_monthly u ON u.user_id=p.id
 AND u.period_start=date_trunc('month',now())::date;
REVOKE ALL ON public.account_entitlements FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.account_entitlements TO authenticated;
GRANT ALL ON public.account_entitlements TO service_role;

-- FINAL: local runner COMMITs only after the SQL and postflight gates pass.
