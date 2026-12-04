-- RLS por chave de acesso. A chave vai no cabeçalho x-planner-key; só o hash fica no banco.
-- Chave errada não dá erro: as políticas só devolvem zero linhas. O app confere com check_key().

create function private.has_valid_key()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.planner_key k
    where k.hash = encode(
      extensions.digest(
        coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-planner-key', ''),
        'sha256'
      ),
      'hex'
    )
  );
$$;

create function public.check_key()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select (select private.has_valid_key());
$$;

-- Tabelas privadas: ligar RLS sem política, e tirar tudo de quem não é dono.
alter table private.planner_key enable row level security;
alter table private.heartbeat enable row level security;

-- Privilégios de tabelas públicas: anon só faz DML (nada de truncate, references, trigger).
revoke all on public.tasks, public.task_moves, public.day_notes, public.habits,
  public.habit_entries, public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.tasks, public.task_moves, public.day_notes,
  public.habits, public.habit_entries, public.push_subscriptions to anon;

alter table public.tasks enable row level security;
alter table public.task_moves enable row level security;
alter table public.day_notes enable row level security;
alter table public.habits enable row level security;
alter table public.habit_entries enable row level security;
alter table public.push_subscriptions enable row level security;

create policy tasks_by_key on public.tasks for all to anon
  using ((select private.has_valid_key())) with check ((select private.has_valid_key()));
create policy task_moves_by_key on public.task_moves for all to anon
  using ((select private.has_valid_key())) with check ((select private.has_valid_key()));
create policy day_notes_by_key on public.day_notes for all to anon
  using ((select private.has_valid_key())) with check ((select private.has_valid_key()));
create policy habits_by_key on public.habits for all to anon
  using ((select private.has_valid_key())) with check ((select private.has_valid_key()));
create policy habit_entries_by_key on public.habit_entries for all to anon
  using ((select private.has_valid_key())) with check ((select private.has_valid_key()));
create policy push_subscriptions_by_key on public.push_subscriptions for all to anon
  using ((select private.has_valid_key())) with check ((select private.has_valid_key()));

-- Schema private: anon só enxerga o necessário para has_valid_key().
revoke all on schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant usage on schema private to anon;
grant execute on function private.has_valid_key() to anon;

-- check_key: executável por anon (o app confere a chave ao abrir).
revoke execute on function public.check_key() from public, anon, authenticated;
grant execute on function public.check_key() to anon;
