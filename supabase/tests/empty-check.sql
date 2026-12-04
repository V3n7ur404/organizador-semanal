select 'tasks' as tabela, count(*) as linhas from public.tasks
union all select 'task_moves', count(*) from public.task_moves
union all select 'day_notes', count(*) from public.day_notes
union all select 'habits', count(*) from public.habits
union all select 'habit_entries', count(*) from public.habit_entries
union all select 'push_subscriptions', count(*) from public.push_subscriptions
order by 1;
