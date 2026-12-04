-- Cron dos lembretes. Pré-requisito, fora de migration (valor secreto): no Vault existem
-- project_url (público) e cron_secret (igual ao secret CRON_SECRET da Edge Function).

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- A cada minuto: grava o heartbeat (escrita barata, mostra que o cron roda) e chama a função.
-- O job roda como postgres, que escreve em private.heartbeat; a função não precisa de acesso ao schema private.
select cron.schedule(
  'send-reminders',
  '* * * * *',
  $job$
  insert into private.heartbeat (id, at) values (1, now())
    on conflict (id) do update set at = excluded.at;

  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
      || '/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
  $job$
);

-- cron.job_run_details não se limpa sozinha: apaga o que tiver mais de 7 dias, todo dia às 03:00 UTC.
select cron.schedule(
  'purge-cron-run-details',
  '0 3 * * *',
  $job$ delete from cron.job_run_details where end_time < now() - interval '7 days'; $job$
);
