-- Privilégios de funções e tabelas. Só leitura (has_*_privilege), não altera nada.
do $$
declare
  fn text;
  r text;
begin
  -- funcoes que so o service_role pode executar
  foreach fn in array array['public.claim_due_tasks()', 'public.release_task(uuid)'] loop
    foreach r in array array['anon', 'authenticated'] loop
      assert not has_function_privilege(r, fn, 'execute'), format('%s nao deveria executar %s', r, fn);
    end loop;
    assert not has_function_privilege('public', fn, 'execute'), format('PUBLIC nao deveria executar %s', fn);
    assert has_function_privilege('service_role', fn, 'execute'), format('service_role precisa executar %s', fn);
  end loop;

  -- check_key, has_valid_key e reschedule_task: anon executa; authenticated e PUBLIC nao
  foreach fn in array array['public.check_key()', 'private.has_valid_key()', 'public.reschedule_task(uuid, date, date)'] loop
    assert has_function_privilege('anon', fn, 'execute'), format('anon precisa executar %s', fn);
    assert not has_function_privilege('authenticated', fn, 'execute'), format('authenticated nao deveria executar %s', fn);
    assert not has_function_privilege('public', fn, 'execute'), format('PUBLIC nao deveria executar %s', fn);
  end loop;

  -- funcao do trigger: ninguem alem do dono
  assert not has_function_privilege('anon', 'private.set_notify_at()', 'execute'), 'anon nao deveria executar set_notify_at';
  assert not has_function_privilege('authenticated', 'private.set_notify_at()', 'execute'), 'authenticated nao deveria executar set_notify_at';
  assert not has_function_privilege('public', 'private.set_notify_at()', 'execute'), 'PUBLIC nao deveria executar set_notify_at';

  -- tabelas privadas: anon e authenticated sem nada
  foreach fn in array array['private.planner_key', 'private.heartbeat'] loop
    foreach r in array array['anon', 'authenticated'] loop
      assert not has_table_privilege(r, fn, 'select, insert, update, delete, truncate, references, trigger'),
        format('%s nao deveria ter privilegio em %s', r, fn);
    end loop;
  end loop;
  assert has_schema_privilege('anon', 'private', 'usage'), 'anon precisa de usage em private (has_valid_key)';
  assert not has_schema_privilege('authenticated', 'private', 'usage'), 'authenticated nao deveria ter usage em private';
  assert not has_schema_privilege('anon', 'private', 'create'), 'anon nao deveria criar em private';

  -- tabelas publicas: authenticated sem nada; anon so DML
  foreach fn in array array['public.tasks', 'public.task_moves', 'public.day_notes', 'public.habits',
                            'public.habit_entries', 'public.push_subscriptions'] loop
    assert not has_table_privilege('authenticated', fn, 'select, insert, update, delete, truncate, references, trigger'),
      format('authenticated nao deveria ter privilegio em %s', fn);
    -- tasks tem INSERT/UPDATE so por coluna (testado abaixo); nas demais, no nivel da tabela
    assert has_table_privilege('anon', fn, 'select') and has_table_privilege('anon', fn, 'delete'),
      format('anon precisa de select e delete em %s', fn);
    assert fn = 'public.tasks' or (has_table_privilege('anon', fn, 'insert') and has_table_privilege('anon', fn, 'update')),
      format('anon precisa de insert e update em %s', fn);
    assert not has_table_privilege('anon', fn, 'truncate, references, trigger'), format('anon nao deveria ter truncate/references/trigger em %s', fn);
    assert (select relrowsecurity from pg_class where oid = fn::regclass), format('RLS desligada em %s', fn);
    -- service_role precisa do que claim_due_tasks e a Edge Function usam
    assert has_table_privilege('service_role', fn, 'select') and has_table_privilege('service_role', fn, 'insert')
      and has_table_privilege('service_role', fn, 'update') and has_table_privilege('service_role', fn, 'delete'), format('service_role precisa de DML em %s', fn);
  end loop;
  -- colunas de tasks: anon escreve so o que o app grava
  assert not has_table_privilege('anon', 'public.tasks', 'insert') and not has_table_privilege('anon', 'public.tasks', 'update'),
    'anon nao deveria ter insert/update no nivel da tabela tasks';
  foreach fn in array array['notify_at', 'notified_at', 'id', 'created_at'] loop
    assert not has_column_privilege('anon', 'public.tasks', fn, 'insert'), format('anon nao deveria inserir tasks.%s', fn);
    assert not has_column_privilege('anon', 'public.tasks', fn, 'update'), format('anon nao deveria atualizar tasks.%s', fn);
    assert has_column_privilege('anon', 'public.tasks', fn, 'select'), format('anon precisa ler tasks.%s', fn);
  end loop;
  foreach fn in array array['title', 'color', 'date', 'start_time', 'end_time', 'notify_minutes', 'done_on'] loop
    assert has_column_privilege('anon', 'public.tasks', fn, 'insert'), format('anon precisa inserir tasks.%s', fn);
    assert has_column_privilege('anon', 'public.tasks', fn, 'update'), format('anon precisa atualizar tasks.%s', fn);
  end loop;
  foreach fn in array array['notify_at', 'notified_at', 'id', 'created_at', 'title'] loop
    assert has_column_privilege('service_role', 'public.tasks', fn, 'update'), format('service_role precisa atualizar tasks.%s', fn);
  end loop;
  assert (select relrowsecurity from pg_class where oid = 'private.planner_key'::regclass), 'RLS desligada em private.planner_key';
  assert (select relrowsecurity from pg_class where oid = 'private.heartbeat'::regclass), 'RLS desligada em private.heartbeat';
end
$$;
