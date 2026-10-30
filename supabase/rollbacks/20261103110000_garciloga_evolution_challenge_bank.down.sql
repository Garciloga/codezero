drop function if exists public.respond_organization_challenge(uuid,uuid,uuid,text);
drop function if exists public.invite_organization_challenge(uuid,uuid,uuid,uuid[],text);
drop function if exists public.set_organization_challenge_status(uuid,uuid,uuid,integer,text);
drop function if exists public.save_organization_challenge(uuid,uuid,uuid,integer,text,text,text,text,text[],integer,boolean,timestamptz);
drop function if exists public.challenge_actor_role(uuid,uuid);
drop table if exists public.organization_challenge_audit;
drop table if exists public.organization_challenge_participants;
drop table if exists public.organization_challenges;
