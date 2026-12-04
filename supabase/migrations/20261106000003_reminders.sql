-- Lembretes: notify_at calculado por trigger e a fila de avisos reivindicada pela Edge Function.
-- O job de cron entra na tarefa 6, depois destas funções.

create function private.set_notify_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.start_time is null or new.notify_minutes is null then
    new.notify_at := null;
  else
    new.notify_at := ((new.date + new.start_time) at time zone 'America/Sao_Paulo')
      - make_interval(mins => new.notify_minutes);
  end if;
  new.notified_at := null;
  return new;
end;
$$;

-- "update of" só dispara quando uma dessas colunas aparece no SET; mudar notified_at ou title não dispara.
create trigger tasks_set_notify_at
  before insert or update of date, start_time, notify_minutes on public.tasks
  for each row execute function private.set_notify_at();

-- Reivindica as tarefas a avisar agora (janela de 15 min) e marca notified_at numa só instrução.
create function public.claim_due_tasks()
returns setof public.tasks
language sql
security invoker
set search_path = ''
as $$
  update public.tasks
  set notified_at = now()
  where notify_at <= now()
    and notify_at > now() - interval '15 minutes'
    and notified_at is null
    and done_on is null
  returning *;
$$;

-- Devolve a tarefa à fila quando todos os envios falharam por erro transitório.
create function public.release_task(id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.tasks set notified_at = null where tasks.id = release_task.id;
$$;

-- Postgres dá EXECUTE a PUBLIC por padrão e o Supabase também a anon/authenticated: tirar de todos.
revoke execute on function private.set_notify_at() from public, anon, authenticated;
revoke execute on function public.claim_due_tasks() from public, anon, authenticated;
revoke execute on function public.release_task(uuid) from public, anon, authenticated;
grant execute on function public.claim_due_tasks() to service_role;
grant execute on function public.release_task(uuid) to service_role;
