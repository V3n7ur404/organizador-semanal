-- Tabelas do organizador. Sem login: o acesso é protegido pela chave em x-planner-key (ver ..._rls.sql).

create extension if not exists pgcrypto with schema extensions;

-- Schema fora da API: nada aqui é exposto pelo PostgREST.
create schema if not exists private;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  color text not null default 'rosa'
    check (color in ('rosa', 'agua', 'lavanda', 'pessego', 'mel', 'salvia', 'ceu', 'malva')),
  date date not null,
  start_time time,
  end_time time,
  notify_minutes integer check (notify_minutes between 1 and 43200),
  notify_at timestamptz,
  notified_at timestamptz,
  done_on date,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);

create table public.task_moves (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  from_date date not null,
  to_date date not null,
  moved_on date not null
);

create table public.day_notes (
  date date primary key,
  body text not null default ''
);

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text not null default 'rosa'
    check (color in ('rosa', 'agua', 'lavanda', 'pessego', 'mel', 'salvia', 'ceu', 'malva')),
  kind text not null default 'yes_no' check (kind in ('yes_no', 'levels')),
  levels jsonb not null default '[]'::jsonb,
  start_date date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  archived_at timestamptz,
  position integer not null default 0
);

create table public.habit_entries (
  habit_id uuid not null references public.habits (id) on delete cascade,
  date date not null,
  level smallint not null default 1 check (level between 1 and 5),
  primary key (habit_id, date)
);

create table public.push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  last_sent_at timestamptz,
  last_error text
);

-- Índices. task_moves.task_id e habit_entries.date não são cobertos pelas chaves primárias.
create index tasks_date_idx on public.tasks (date);
create index task_moves_task_id_idx on public.task_moves (task_id);
create index habit_entries_date_idx on public.habit_entries (date);
create index tasks_notify_at_pending_idx on public.tasks (notify_at)
  where notified_at is null and done_on is null;

-- Tabelas privadas (nunca expostas).
create table private.planner_key (
  hash text primary key
);

create table private.heartbeat (
  id smallint primary key default 1 check (id = 1),
  at timestamptz not null default now()
);
