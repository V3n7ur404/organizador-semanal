-- Ordem entre remarcações do mesmo dia. moved_on só tem o dia, e id é uuid aleatório, então duas
-- linhas com o mesmo moved_on que cobrem o mesmo dia (ex.: 5→7, 7→5 e 5→9 na mesma tarde) não tinham
-- ordem garantida. A nota mostra a mais recente: moved_on e, no empate, created_at.
alter table public.task_moves
  add column created_at timestamptz not null default now();
