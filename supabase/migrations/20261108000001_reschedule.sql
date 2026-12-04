-- Remarcar é a única forma de mudar tasks.date: grava o movimento e a data nova numa transação só.
-- from_date é a data atual da tarefa (a origem real, lida com for update), nunca o dia aberto na tela:
-- tarefa de 3 nov, aberta em 6 nov e remarcada, ganha from_date = 3 nov, e os dias 3 a 5 seguem
-- mostrando "remarcada". moved_on é p_today, o dia do aparelho: current_date no Supabase é UTC e vira
-- o dia às 21:00 de São Paulo. Tarefa concluída não muda de dia. Mesma data: nada a gravar.
-- Roda como quem chama (security invoker), então as políticas por chave valem em cada linha que a
-- função toca; a conferência explícita da chave devolve 403 em vez de "tarefa não encontrada".

create function public.reschedule_task(p_task uuid, p_to date, p_today date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_from date;
  v_done_on date;
begin
  if not (select private.has_valid_key()) then
    raise exception 'chave de acesso ausente ou inválida' using errcode = 'insufficient_privilege';
  end if;

  select date, done_on into v_from, v_done_on
  from public.tasks
  where id = p_task
  for update;

  if not found then
    raise exception 'tarefa não encontrada' using errcode = 'PT404';
  end if;
  if v_done_on is not null then
    raise exception 'tarefa concluída não muda de dia' using errcode = 'check_violation';
  end if;
  if v_from = p_to then
    return;
  end if;

  insert into public.task_moves (task_id, from_date, to_date, moved_on)
  values (p_task, v_from, p_to, p_today);

  update public.tasks set date = p_to where id = p_task;
end;
$$;

-- Postgres dá EXECUTE a PUBLIC por padrão e o Supabase também a anon/authenticated: tirar de todos
-- e devolver só a anon, como check_key.
revoke execute on function public.reschedule_task(uuid, date, date) from public, anon, authenticated;
grant execute on function public.reschedule_task(uuid, date, date) to anon;
