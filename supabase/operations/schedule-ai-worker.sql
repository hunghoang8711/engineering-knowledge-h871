-- Run once in the Supabase SQL Editor after migration 0015 and after deploying ai-worker.
-- Recovery only: the normal path is the immediate call from ai-gateway.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Store these once in Vault (skip the ones that already exist):
-- select vault.create_secret('https://hwynbpvorlusicgafuxs.supabase.co', 'h871_project_url');
-- select vault.create_secret('<same value as H871_QUEUE_WORKER_SECRET>', 'h871_worker_secret');
do $$
begin
  if (select count(*) from vault.decrypted_secrets
      where name in ('h871_project_url','h871_worker_secret')) <> 2 then
    raise exception 'Create Vault secrets h871_project_url and h871_worker_secret first';
  end if;
end $$;

-- Only calls the worker when a job is actually due, so idle minutes cost nothing.
select cron.schedule('h871-ai-worker', '* * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'h871_project_url')
           || '/functions/v1/ai-worker',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-h871-worker-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'h871_worker_secret')),
    body := '{}'::jsonb
  )
  where exists (select 1 from public.ai_jobs
    where (status = 'queued' and available_at <= now())
       or (status = 'processing' and lease_expires_at < now()));
$job$);

-- Disable: select cron.unschedule('h871-ai-worker');
