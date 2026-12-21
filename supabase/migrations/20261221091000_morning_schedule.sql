-- Every 15 minutes, ask the morning-briefs function to write the briefs for anyone whose
-- morning has come (Apple Health 7:00 local, WHOOP 10:00 fallback). Needs two secrets in the
-- dashboard's Vault, added by hand (never in code): stoke_project_url and stoke_service_role_key.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('stoke-morning-briefs')
where exists (select 1 from cron.job where jobname = 'stoke-morning-briefs');

select cron.schedule(
  'stoke-morning-briefs',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'stoke_project_url')
           || '/functions/v1/morning-briefs',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'stoke_service_role_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);
