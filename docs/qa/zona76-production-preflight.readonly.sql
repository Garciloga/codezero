-- Garciloga Zona #76 production readiness, READ-ONLY
-- Run ONLY against production metadata BEFORE any migration.
-- Does not inspect personal rows, alter schemas, or authorize release.
-- F5 is a hard blocker; F6/F8/F9 can remain disabled (not evidence of QA).
WITH checks AS (
 SELECT 'Base support_tickets' gate,'BASE' class, to_regclass('public.support_tickets') IS NOT NULL passed
 UNION ALL SELECT 'Base support_ticket_messages','BASE',to_regclass('public.support_ticket_messages') IS NOT NULL
 UNION ALL SELECT 'Base profiles','BASE',to_regclass('public.profiles') IS NOT NULL
 UNION ALL SELECT 'Base admin audit log','BASE',to_regclass('public.admin_audit_log') IS NOT NULL
 UNION ALL SELECT 'Storage buckets table','BASE',to_regclass('storage.buckets') IS NOT NULL
 UNION ALL SELECT 'PostgreSQL version >= 15','BASE',current_setting('server_version_num')::integer >= 150000
 UNION ALL SELECT 'F5 affected_module column','RELEASE_BLOCKER',(SELECT count(*)>0 FROM information_schema.columns WHERE table_schema='public' AND table_name='support_tickets' AND column_name='affected_module')
 UNION ALL SELECT 'F5 evidence_path column','RELEASE_BLOCKER',(SELECT count(*)>0 FROM information_schema.columns WHERE table_schema='public' AND table_name='support_tickets' AND column_name='evidence_path')
 UNION ALL SELECT 'F5 request_id column','RELEASE_BLOCKER',(SELECT count(*)>0 FROM information_schema.columns WHERE table_schema='public' AND table_name='support_tickets' AND column_name='client_request_id')
 UNION ALL SELECT 'F5 request fingerprint column','RELEASE_BLOCKER',(SELECT count(*)>0 FROM information_schema.columns WHERE table_schema='public' AND table_name='support_tickets' AND column_name='request_fingerprint')
 UNION ALL SELECT 'F5 private evidence bucket','RELEASE_BLOCKER',(SELECT count(*)>0 FROM storage.buckets WHERE id='support-ticket-evidence' AND public=false)
 UNION ALL SELECT 'F8 email outbox','FEATURE_OFF',to_regclass('public.notification_email_outbox') IS NOT NULL
 UNION ALL SELECT 'F9 BI read model','FEATURE_OFF',to_regclass('public.bi_daily_metrics_v1') IS NOT NULL
 UNION ALL SELECT 'F6 staff invitation RPC','FEATURE_OFF',(SELECT count(*)>0 FROM pg_proc WHERE proname='platform_complete_staff_invitation')
 UNION ALL SELECT 'F6 staff change RPC','FEATURE_OFF',(SELECT count(*)>0 FROM pg_proc WHERE proname='platform_apply_staff_change')
)
SELECT gate,class,CASE WHEN coalesce(passed,false) THEN 'PRESENT' ELSE 'MISSING' END as state,
 count(*) FILTER(WHERE class='RELEASE_BLOCKER' AND NOT coalesce(passed,false)) OVER() missing_hard_blockers,
 count(*) FILTER(WHERE class='BASE' AND NOT coalesce(passed,false)) OVER() missing_base_dependencies
FROM checks ORDER BY class, gate;