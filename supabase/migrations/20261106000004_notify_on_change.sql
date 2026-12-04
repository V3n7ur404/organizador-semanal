-- Rearmar o aviso só quando o agendamento muda de verdade, e impedir que anon escreva colunas do banco.

-- Regravar date, start_time e notify_minutes com o mesmo valor (formulário que reenvia a linha)
-- mantém notify_at e notified_at como estavam, em vez de zerar notified_at e duplicar o aviso.
create or replace function private.set_notify_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and (new.date, new.start_time, new.notify_minutes) is not distinct from (old.date, old.start_time, old.notify_minutes)
  then
    new.notify_at := old.notify_at;
    new.notified_at := old.notified_at;
    return new;
  end if;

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

revoke execute on function private.set_notify_at() from public, anon, authenticated;

-- anon escreve só as colunas que o app grava. id e created_at vêm dos defaults; notify_at e notified_at
-- são do trigger e das funções do service_role. SELECT e DELETE seguem no nível da tabela.
revoke insert, update on public.tasks from anon;
grant insert (title, color, date, start_time, end_time, notify_minutes, done_on),
      update (title, color, date, start_time, end_time, notify_minutes, done_on)
  on public.tasks to anon;
