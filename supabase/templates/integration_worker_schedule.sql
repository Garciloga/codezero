-- F7 · Planificador autónomo del worker de integraciones (ejecutar UNA vez; no es migración).
-- Vercel Hobby solo permite cron diario; pg_cron + pg_net llaman al worker cada minuto.
-- Requisitos: extensiones pg_cron y pg_net; secretos en Vault (nunca en el repositorio):
--   select vault.create_secret('https://<dominio>/api/integrations/worker','integrations_worker_url');
--   select vault.create_secret('<INTEGRATIONS_WORKER_SECRET>','integrations_worker_token');
select cron.schedule('garciloga-integrations-worker','* * * * *',$$
 select net.http_post(
  url:=(select decrypted_secret from vault.decrypted_secrets where name='integrations_worker_url'),
  headers:=jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='integrations_worker_token'),'Content-Type','application/json'),
  body:='{}'::jsonb, timeout_milliseconds:=55000);
$$);
-- Verificar: select status,return_message,start_time from cron.job_run_details where jobid=(select jobid from cron.job where jobname='garciloga-integrations-worker') order by start_time desc limit 5;
-- Pausar:    select cron.unschedule('garciloga-integrations-worker');
