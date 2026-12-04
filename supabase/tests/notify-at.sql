-- Teste do trigger de notify_at e de claim_due_tasks.
-- Roda como postgres (execute_sql ou psql). Tudo dentro de uma transação que termina em rollback,
-- então não deixa linhas. Falha de assert aborta a transação e o rollback final nem é alcançado:
-- nesse caso a transação aberta é descartada pela conexão.
begin;

do $$
declare
  t_id uuid;
  r record;
  n int;
  l_due5 timestamp;
  l_due20 timestamp;
begin
  assert (select count(*) from public.tasks) = 0, 'tasks deveria começar vazia';

  -- 1. cálculo de notify_at (09:30 em Sao Paulo = 12:30 UTC, menos 15 min)
  insert into public.tasks (title, date, start_time, notify_minutes)
  values ('t1', date '2026-11-10', time '09:30', 15)
  returning id into t_id;
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:15:00+00',
    'notify_at deveria ser 12:15+00';

  -- 2. mudar start_time recalcula e zera notified_at
  update public.tasks set notified_at = now() where id = t_id;
  assert (select notified_at from public.tasks where id = t_id) is not null,
    'atualizar notified_at nao deve acionar o trigger';
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:15:00+00',
    'atualizar notified_at nao pode mexer em notify_at';
  update public.tasks set start_time = time '10:00' where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:45:00+00',
    'notify_at deveria ser 12:45+00';
  assert (select notified_at from public.tasks where id = t_id) is null,
    'mudar start_time deveria zerar notified_at';

  -- 3. mudar so o titulo nao mexe em notify_at nem em notified_at
  update public.tasks set notified_at = timestamptz '2026-11-10 12:46:00+00' where id = t_id;
  update public.tasks set title = 'outro titulo' where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:45:00+00',
    'mudar titulo nao pode mexer em notify_at';
  assert (select notified_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:46:00+00',
    'mudar titulo nao pode zerar notified_at';

  -- 3b. regravar o mesmo valor nao rearma o aviso (formulario que reenvia date/start_time/notify_minutes)
  update public.tasks set start_time = start_time where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:45:00+00'
     and (select notified_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:46:00+00',
    'start_time = start_time nao pode mexer em notify_at nem notified_at';
  update public.tasks set date = date where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:45:00+00'
     and (select notified_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:46:00+00',
    'date = date nao pode mexer em notify_at nem notified_at';
  update public.tasks set notify_minutes = notify_minutes where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:45:00+00'
     and (select notified_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:46:00+00',
    'notify_minutes = notify_minutes nao pode mexer em notify_at nem notified_at';
  update public.tasks set date = date, start_time = start_time, notify_minutes = notify_minutes,
    title = 'salvo de novo' where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:45:00+00'
     and (select notified_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:46:00+00',
    'regravar as tres colunas iguais nao pode mexer em notify_at nem notified_at';

  -- 3c. mudar so a data, ou so a antecedencia, recalcula e zera notified_at
  update public.tasks set date = date '2026-11-11' where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-11-11 12:45:00+00',
    'mudar so a data deveria dar 2026-11-11 12:45+00';
  assert (select notified_at from public.tasks where id = t_id) is null, 'mudar so a data deveria zerar notified_at';
  update public.tasks set notified_at = timestamptz '2026-11-11 12:46:00+00' where id = t_id;
  update public.tasks set notify_minutes = 30 where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-11-11 12:30:00+00',
    'mudar so notify_minutes deveria dar 12:30+00';
  assert (select notified_at from public.tasks where id = t_id) is null, 'mudar so notify_minutes deveria zerar notified_at';
  update public.tasks set date = date '2026-11-10', notify_minutes = 15 where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:45:00+00',
    'voltar data e antecedencia deveria dar 2026-11-10 12:45+00';

  -- 4. nulos: sem horario ou sem antecedencia, notify_at fica nulo
  update public.tasks set start_time = null where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) is null, 'start_time nulo deveria dar notify_at nulo';
  update public.tasks set start_time = time '10:00' where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-11-10 12:45:00+00',
    'voltar o horario deveria recalcular';
  update public.tasks set notify_minutes = null where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) is null, 'notify_minutes nulo deveria dar notify_at nulo';
  update public.tasks set date = date '2026-11-11' where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) is null, 'sem antecedencia continua nulo ao mudar o dia';
  insert into public.tasks (title, date) values ('t2', date '2026-11-10') returning id into t_id;
  assert (select notify_at from public.tasks where id = t_id) is null, 'tarefa sem horario deveria ter notify_at nulo';

  -- as linhas de data fixa sairiam na janela real de 15 min do dia 10: marcar como concluidas
  -- (done_on nao aciona o trigger) para nao entrarem no teste de claim
  update public.tasks set done_on = date '2026-11-10';

  -- 5. claim_due_tasks. date/start_time saem do mesmo instante local (Sao Paulo), certo na virada do dia.
  -- notify_minutes = 15: inicio em now()+10 min => venceu ha 5 min; inicio em now()-5 min => venceu ha 20 min.
  l_due5  := (now() + interval '10 minutes') at time zone 'America/Sao_Paulo';
  l_due20 := (now() - interval '5 minutes')  at time zone 'America/Sao_Paulo';

  insert into public.tasks (title, date, start_time, notify_minutes)
  values ('vencida5', l_due5::date, l_due5::time, 15);
  insert into public.tasks (title, date, start_time, notify_minutes)
  values ('vencida20', l_due20::date, l_due20::time, 15);
  insert into public.tasks (title, date, start_time, notify_minutes, done_on)
  values ('concluida', l_due5::date, l_due5::time, 15, l_due5::date);
  insert into public.tasks (title, date, start_time, notify_minutes)
  values ('ja-avisada', l_due5::date, l_due5::time, 15)
  returning id into t_id;
  update public.tasks set notified_at = now() where id = t_id;

  select count(*) into n from public.tasks where notify_at <= now() and title in ('vencida5', 'vencida20', 'concluida', 'ja-avisada');
  assert n = 4, format('as 4 tarefas deveriam estar vencidas, estao %s', n);

  select count(*) into n from public.claim_due_tasks() c where c.title = 'vencida5';
  assert n = 1, 'claim deveria devolver a vencida ha 5 min';
  assert (select notified_at from public.tasks where title = 'vencida5') is not null, 'claim deveria gravar notified_at';
  assert (select notify_at from public.tasks where title = 'vencida5') <= now()
     and (select notify_at from public.tasks where title = 'vencida5') > now() - interval '15 minutes',
    'claim nao pode recalcular notify_at (o trigger nao dispara em notified_at)';

  select count(*) into n from public.claim_due_tasks();
  assert n = 0, 'segunda chamada nao deveria devolver nada';

  assert (select notified_at from public.tasks where title = 'vencida20') is null, 'vencida ha 20 min nao pode ser avisada';
  assert (select notified_at from public.tasks where title = 'concluida') is null, 'concluida nao pode ser avisada';

  -- 6. release_task devolve a tarefa a fila uma vez
  select id into t_id from public.tasks where title = 'vencida5';
  perform public.release_task(t_id);
  assert (select notified_at from public.tasks where id = t_id) is null, 'release_task deveria zerar notified_at';
  select count(*) into n from public.claim_due_tasks();
  assert n = 1, 'depois do release, claim devolve de novo';
end
$$;

rollback;

-- confirma que nada sobrou
select count(*) as tasks_restantes from public.tasks;

-- Recálculo e cancelamento do aviso (fase 6, tarefa 2).
-- Mesmo padrão de reschedule.sql: o banco é o real e pode ter tarefas reais, então este bloco não
-- exige tabela vazia e só conta as linhas dele (títulos com o prefixo "teste recalculo:"). A chave de
-- acesso é descartável e existe só nesta transação, para chamar reschedule_task.
begin;

do $$
declare
  t_id uuid;
  n int;
  l_due timestamp;
  l_later timestamp;
begin
  insert into private.planner_key (hash)
  values (encode(extensions.digest('chave-descartavel-do-teste', 'sha256'), 'hex'));
  perform set_config('request.headers', json_build_object('x-planner-key', 'chave-descartavel-do-teste')::text, true);

  l_due   := (now() + interval '10 minutes') at time zone 'America/Sao_Paulo';
  l_later := (now() + interval '20 minutes') at time zone 'America/Sao_Paulo';

  -- 1. concluir com aviso pendente: claim_due_tasks não devolve
  insert into public.tasks (title, date, start_time, notify_minutes)
  values ('teste recalculo: concluir', l_due::date, l_due::time, 15)
  returning id into t_id;
  assert (select notify_at from public.tasks where id = t_id) <= now(), 'o aviso de "concluir" deveria estar vencido';
  update public.tasks set done_on = l_due::date where id = t_id;
  select count(*) into n from public.claim_due_tasks() c where c.title = 'teste recalculo: concluir';
  assert n = 0, 'tarefa concluída não pode ser devolvida pelo claim';
  assert (select notified_at from public.tasks where id = t_id) is null, 'concluída não pode ganhar notified_at';

  -- 2. desfazer a conclusão com notify_at futuro: o aviso continua no horário certo e sai quando vence
  insert into public.tasks (title, date, start_time, notify_minutes)
  values ('teste recalculo: desfazer', l_later::date, l_later::time, 15)
  returning id into t_id;
  assert (select notify_at from public.tasks where id = t_id) > now(), 'o aviso de "desfazer" deveria estar no futuro';
  update public.tasks set done_on = l_later::date where id = t_id;
  update public.tasks set done_on = null where id = t_id;
  assert (select notify_at from public.tasks where id = t_id)
       = ((l_later::date + l_later::time - interval '15 minutes') at time zone 'America/Sao_Paulo'),
    'desfazer a conclusão não pode mexer em notify_at';
  select count(*) into n from public.claim_due_tasks() c where c.title = 'teste recalculo: desfazer';
  assert n = 0, 'aviso futuro não pode sair antes da hora';
  update public.tasks set start_time = l_due::time, date = l_due::date where id = t_id;
  select count(*) into n from public.claim_due_tasks() c where c.title = 'teste recalculo: desfazer';
  assert n = 1, 'ao vencer, o aviso da tarefa reaberta deveria sair';

  -- 3. apagar: claim não devolve e task_moves some junto
  insert into public.tasks (title, date, start_time, notify_minutes)
  values ('teste recalculo: apagar', l_due::date, l_due::time, 15)
  returning id into t_id;
  perform public.reschedule_task(t_id, l_due::date + 3, l_due::date);
  assert (select count(*) from public.task_moves where task_id = t_id) = 1, 'o movimento deveria existir antes de apagar';
  delete from public.tasks where id = t_id;
  select count(*) into n from public.claim_due_tasks() c where c.title = 'teste recalculo: apagar';
  assert n = 0, 'tarefa apagada não pode ser devolvida pelo claim';
  assert (select count(*) from public.task_moves where task_id = t_id) = 0, 'apagar a tarefa deveria apagar os movimentos';

  -- 4. tarefa já avisada com start_time adiado: notified_at zera e notify_at é o novo
  insert into public.tasks (title, date, start_time, notify_minutes)
  values ('teste recalculo: adiar', date '2026-12-10', time '10:00', 15)
  returning id into t_id;
  update public.tasks set notified_at = now() where id = t_id;
  update public.tasks set start_time = time '11:00' where id = t_id;
  assert (select notified_at from public.tasks where id = t_id) is null, 'adiar o horário deveria rearmar o aviso';
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-12-10 13:45:00+00',
    'notify_at deveria seguir o novo horário (11:00 em São Paulo menos 15 min)';

  -- 5. remarcar por reschedule_task: notify_at segue a nova data e o aviso é rearmado
  update public.tasks set notified_at = now() where id = t_id;
  perform public.reschedule_task(t_id, date '2026-12-12', date '2026-12-01');
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-12-12 13:45:00+00',
    'notify_at deveria seguir a nova data (12 dez)';
  assert (select notified_at from public.tasks where id = t_id) is null, 'remarcar deveria rearmar o aviso';

  -- 6. desligar o aviso: notify_at nulo
  update public.tasks set notify_minutes = null where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) is null, 'sem antecedência o notify_at fica nulo';

  -- 7. a sessão em outro fuso não muda o notify_at (o cálculo é fixo em America/Sao_Paulo)
  perform set_config('timezone', 'Asia/Tokyo', true);
  insert into public.tasks (title, date, start_time, notify_minutes)
  values ('teste recalculo: fuso', date '2026-12-10', time '09:30', 15)
  returning id into t_id;
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-12-10 12:15:00+00',
    'em Asia/Tokyo o notify_at deveria ser o mesmo de São Paulo (12:15+00)';
  update public.tasks set start_time = time '10:00' where id = t_id;
  assert (select notify_at from public.tasks where id = t_id) = timestamptz '2026-12-10 12:45:00+00',
    'em Asia/Tokyo o recálculo também deveria dar 12:45+00';
end
$$;

rollback;

select count(*) as tasks_de_teste_restantes from public.tasks where title like 'teste recalculo:%';
