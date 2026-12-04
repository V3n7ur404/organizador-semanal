-- Teste da RPC reschedule_task.
-- Roda como postgres (execute_sql ou psql). Tudo dentro de uma transação que termina em rollback,
-- então não deixa linhas. Falha de assert aborta a transação e o rollback final nem é alcançado:
-- nesse caso a transação aberta é descartada pela conexão.
-- O banco é o real e pode ter tarefas e movimentos reais: o teste não exige tabelas vazias e só
-- conta as linhas que ele mesmo criou (ids guardadas em `ids`; títulos com o prefixo "teste reschedule:").
-- A chave de acesso usada aqui existe só nesta transação: o hash de uma chave descartável entra em
-- private.planner_key e o cabeçalho x-planner-key é definido com set_config(..., true), local à
-- transação, do mesmo jeito que o PostgREST o expõe. Nenhuma chave real aparece neste arquivo.
begin;

do $$
declare
  t_id uuid;
  ids uuid[] := '{}';
  m record;
begin
  insert into private.planner_key (hash)
  values (encode(extensions.digest('chave-descartavel-do-teste', 'sha256'), 'hex'));

  -- 1. sem chave: negada antes de tocar em qualquer linha
  insert into public.tasks (title, date) values ('teste reschedule: sem chave', date '2026-11-06') returning id into t_id;
  ids := array_append(ids, t_id);
  begin
    perform public.reschedule_task(t_id, date '2026-11-07', date '2026-11-06');
    raise exception 'sem chave deveria ser negada';
  exception
    when insufficient_privilege then null;
  end;
  assert (select date from public.tasks where id = t_id) = date '2026-11-06', 'sem chave nao pode mudar date';
  assert (select count(*) from public.task_moves where task_id = t_id) = 0, 'sem chave nao pode gravar movimento';

  perform set_config('request.headers', json_build_object('x-planner-key', 'chave-descartavel-do-teste')::text, true);
  assert (select private.has_valid_key()), 'a chave descartavel deveria valer dentro da transacao';

  -- 2. tarefa aberta: grava o movimento e muda date numa chamada so
  perform public.reschedule_task(t_id, date '2026-11-07', date '2026-11-06');
  assert (select date from public.tasks where id = t_id) = date '2026-11-07', 'date deveria virar 2026-11-07';
  assert (select count(*) from public.task_moves where task_id = t_id) = 1, 'deveria haver um movimento';
  select * into m from public.task_moves where task_id = t_id;
  assert m.from_date = date '2026-11-06' and m.to_date = date '2026-11-07' and m.moved_on = date '2026-11-06',
    format('movimento errado: %s -> %s em %s', m.from_date, m.to_date, m.moved_on);

  -- 3. mesma data: nada a gravar
  perform public.reschedule_task(t_id, date '2026-11-07', date '2026-11-06');
  assert (select count(*) from public.task_moves where task_id = t_id) = 1, 'mesma data nao grava movimento';
  assert (select date from public.tasks where id = t_id) = date '2026-11-07', 'mesma data nao mexe em date';

  -- 4. concluida: erro, e nada muda
  update public.tasks set done_on = date '2026-11-07' where id = t_id;
  begin
    perform public.reschedule_task(t_id, date '2026-11-09', date '2026-11-07');
    raise exception 'concluida deveria dar erro';
  exception
    when check_violation then null;
  end;
  assert (select date from public.tasks where id = t_id) = date '2026-11-07', 'concluida nao pode mudar date';
  assert (select count(*) from public.task_moves where task_id = t_id) = 1, 'concluida nao pode gravar movimento';

  -- 5. date anterior a p_today: from_date e a date antiga (3 nov), nao p_today (6 nov)
  insert into public.tasks (title, date) values ('teste reschedule: atrasada', date '2026-11-03') returning id into t_id;
  ids := array_append(ids, t_id);
  perform public.reschedule_task(t_id, date '2026-11-08', date '2026-11-06');
  select * into m from public.task_moves where task_id = t_id;
  assert m.from_date = date '2026-11-03', format('from_date deveria ser 2026-11-03, veio %s', m.from_date);
  assert m.to_date = date '2026-11-08' and m.moved_on = date '2026-11-06', 'to_date ou moved_on errados na atrasada';
  assert (select date from public.tasks where id = t_id) = date '2026-11-08', 'date da atrasada deveria virar 2026-11-08';

  -- 6. dia aberto diferente de p_today: moved_on e p_today (6 nov) e from_date e a date da tarefa (10 nov)
  insert into public.tasks (title, date) values ('teste reschedule: futura', date '2026-11-10') returning id into t_id;
  ids := array_append(ids, t_id);
  perform public.reschedule_task(t_id, date '2026-11-12', date '2026-11-06');
  select * into m from public.task_moves where task_id = t_id;
  assert m.moved_on = date '2026-11-06', format('moved_on deveria ser 2026-11-06, veio %s', m.moved_on);
  assert m.from_date = date '2026-11-10', format('from_date deveria ser 2026-11-10, veio %s', m.from_date);
  assert m.to_date = date '2026-11-12', format('to_date deveria ser 2026-11-12, veio %s', m.to_date);

  -- 7. tarefa inexistente: erro proprio (PT404 vira 404 no PostgREST), sem gravar nada
  -- (conta so os movimentos das tarefas deste teste: ate aqui, um para cada uma das tres)
  begin
    perform public.reschedule_task(gen_random_uuid(), date '2026-11-12', date '2026-11-06');
    raise exception 'tarefa inexistente deveria dar erro';
  exception
    when sqlstate 'PT404' then null;
  end;
  assert (select count(*) from public.task_moves where task_id = any(ids)) = 3, 'tarefa inexistente nao pode gravar movimento';

  -- 8. o trigger de notify_at acompanha a nova data e rearma o aviso
  insert into public.tasks (title, date, start_time, notify_minutes)
  values ('teste reschedule: com aviso', date '2026-11-10', time '09:30', 15) returning id into t_id;
  ids := array_append(ids, t_id);
  update public.tasks set notified_at = now() where id = t_id;
  perform public.reschedule_task(t_id, date '2026-11-11', date '2026-11-06');
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-11-11 12:15:00+00',
    'notify_at deveria seguir a nova data';
  assert (select notified_at from public.tasks where id = t_id) is null, 'remarcar deveria zerar notified_at';
end
$$;

rollback;

-- confirma que nada do teste sobrou (as tarefas reais ficam fora da contagem)
select count(*) as tasks_restantes from public.tasks where title like 'teste reschedule:%';
