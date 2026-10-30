drop function if exists public.retire_prisma_template(uuid,text,integer);
drop function if exists public.promote_prisma_template(uuid,uuid,text,integer);
drop function if exists public.prisma_template_may_publish(uuid,uuid);
drop table if exists public.prisma_organization_templates;
