// Teste de RLS contra o projeto Supabase real. Uso: node scripts/test-rls.mjs
// Lê .env.local (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, PLANNER_KEY_TEST).
// Imprime só linhas PASS/FAIL, nunca a chave. Sai com 1 se qualquer verificação falhar.
// Cria linhas com a chave certa, nomeadas "__rls_test__", e remove todas no fim, mesmo em falha.
import { readFileSync } from 'node:fs'
import { randomBytes, randomUUID } from 'node:crypto'

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
)
const URL_BASE = env.VITE_SUPABASE_URL
const PUB = env.VITE_SUPABASE_PUBLISHABLE_KEY
const KEY = env.PLANNER_KEY_TEST
if (!URL_BASE || !PUB || !KEY) {
  console.log('FAIL  .env.local sem VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY ou PLANNER_KEY_TEST')
  process.exit(1)
}
const WRONG = randomBytes(36).toString('base64url')

let failures = 0
const check = (ok, name) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
  if (!ok) failures++
}

async function api(method, path, { key, body, prefer, schema } = {}) {
  const headers = { apikey: PUB, 'Content-Type': 'application/json' }
  if (key) headers['x-planner-key'] = key
  if (prefer) headers.Prefer = prefer
  if (schema) headers['Accept-Profile'] = schema
  const res = await fetch(`${URL_BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await res.text()
  let json
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = undefined
  }
  return { status: res.status, json }
}

const D = '2000-01-01'
// Cada tabela: como criar um pai, a linha, o filtro que a identifica e um PATCH de teste.
const tables = [
  {
    name: 'tasks',
    pk: 'id',
    // 2026: Sao Paulo sem horario de verao (em 2000 o fuso era -02)
    make: () => ({ title: '__rls_test__', date: '2026-01-01', start_time: '09:00', notify_minutes: 15 }),
    filter: (r) => `id=eq.${r.id}`,
    patch: { title: '__rls_hacked__' },
    patchField: 'title',
  },
  {
    name: 'task_moves',
    pk: 'id',
    parent: 'tasks',
    make: (p) => ({ task_id: p.id, from_date: D, to_date: '2000-01-02', moved_on: D }),
    filter: (r) => `id=eq.${r.id}`,
    patch: { to_date: '2000-02-02' },
    patchField: 'to_date',
  },
  {
    name: 'day_notes',
    pk: 'date',
    make: () => ({ date: D, body: '__rls_test__' }),
    filter: (r) => `date=eq.${r.date}`,
    patch: { body: '__rls_hacked__' },
    patchField: 'body',
  },
  {
    name: 'habits',
    pk: 'id',
    make: () => ({ name: '__rls_test__', color: 'rosa', kind: 'yes_no', position: 0 }),
    filter: (r) => `id=eq.${r.id}`,
    patch: { name: '__rls_hacked__' },
    patchField: 'name',
  },
  {
    name: 'habit_entries',
    pk: 'habit_id',
    parent: 'habits',
    make: (p) => ({ habit_id: p.id, date: D, level: 1 }),
    filter: (r) => `habit_id=eq.${r.habit_id}&date=eq.${r.date}`,
    patch: { level: 2 },
    patchField: 'level',
  },
  {
    name: 'push_subscriptions',
    pk: 'endpoint',
    make: () => ({ endpoint: `https://example.invalid/__rls_test__/${randomUUID()}`, p256dh: 'x', auth: 'y' }),
    filter: (r) => `endpoint=eq.${encodeURIComponent(r.endpoint)}`,
    patch: { last_error: '__rls_hacked__' },
    patchField: 'last_error',
  },
]
const byName = Object.fromEntries(tables.map((t) => [t.name, t]))

const parents = {} // linhas-pai vivas durante o teste: tasks e habits
const created = [] // [{table, row}] para a limpeza, na ordem de criação
const count = async (t) => {
  const r = await api('GET', `/rest/v1/${t.name}?select=${t.pk}`, { key: KEY })
  return Array.isArray(r.json) ? r.json.length : -1
}

async function createWithKey(t, parentRow) {
  const r = await api('POST', `/rest/v1/${t.name}`, { key: KEY, body: t.make(parentRow), prefer: 'return=representation' })
  const row = Array.isArray(r.json) ? r.json[0] : undefined
  if (row) created.push({ table: t, row })
  return { r, row }
}

async function cleanup() {
  for (const { table, row } of created.reverse()) {
    await api('DELETE', `/rest/v1/${table.name}?${table.filter(row)}`, { key: KEY })
  }
  created.length = 0
  // rede de seguranca: se uma escrita recusada passou (ex.: mudou um id), apaga pelo marcador
  const markers = ['tasks?title=like.__rls_test__*', 'habits?name=like.__rls_test__*', 'push_subscriptions?endpoint=like.*__rls_test__*']
  for (const m of markers) await api('DELETE', `/rest/v1/${m}`, { key: KEY })
}

async function testTable(t, baselines) {
  const parentRow = t.parent ? parents[t.parent] : undefined
  const { r: rc, row } = await createWithKey(t, parentRow)
  check(rc.status === 201 && !!row, `${t.name}: POST com a chave certa cria`)
  if (!row) return
  if (t.name === 'tasks') {
    check(
      new Date(row.notify_at).toISOString() === '2026-01-01T11:45:00.000Z',
      'tasks: trigger calcula notify_at quando o POST vem de anon com a chave',
    )
  }
  const f = t.filter(row)
  const before = (await api('GET', `/rest/v1/${t.name}?${f}`, { key: KEY })).json
  const nBefore = await count(t)

  for (const [label, key] of [['sem chave', undefined], ['chave errada', WRONG]]) {
    const g = await api('GET', `/rest/v1/${t.name}?select=*`, { key })
    check(g.status === 200 && Array.isArray(g.json) && g.json.length === 0, `${t.name}: GET ${label} devolve []`)

    const p = await api('POST', `/rest/v1/${t.name}`, { key, body: t.make(parentRow) })
    check(p.status === 401 || p.status === 403, `${t.name}: POST ${label} falha com 401/403 (veio ${p.status})`)
    check((await count(t)) === nBefore, `${t.name}: POST ${label} nao gravou nada`)

    const u = await api('PATCH', `/rest/v1/${t.name}?${f}`, { key, body: t.patch, prefer: 'return=representation' })
    check(
      (u.status === 200 && Array.isArray(u.json) && u.json.length === 0) || u.status === 401 || u.status === 403,
      `${t.name}: PATCH ${label} afeta 0 linhas (veio ${u.status})`,
    )
    const d = await api('DELETE', `/rest/v1/${t.name}?${f}`, { key, prefer: 'return=representation' })
    check(
      (d.status === 200 && Array.isArray(d.json) && d.json.length === 0) || d.status === 401 || d.status === 403,
      `${t.name}: DELETE ${label} afeta 0 linhas (veio ${d.status})`,
    )
    const after = (await api('GET', `/rest/v1/${t.name}?${f}`, { key: KEY })).json
    check(JSON.stringify(after) === JSON.stringify(before), `${t.name}: a linha existente segue intacta depois de ${label}`)
  }

  const g = await api('GET', `/rest/v1/${t.name}?${f}`, { key: KEY })
  check(g.status === 200 && Array.isArray(g.json) && g.json.length === 1, `${t.name}: GET com a chave certa devolve a linha`)
  const u = await api('PATCH', `/rest/v1/${t.name}?${f}`, { key: KEY, body: t.patch, prefer: 'return=representation' })
  check(u.status === 200 && Array.isArray(u.json) && u.json.length === 1 && u.json[0][t.patchField] === t.patch[t.patchField], `${t.name}: PATCH com a chave certa muda 1 linha`)
  const d = await api('DELETE', `/rest/v1/${t.name}?${f}`, { key: KEY, prefer: 'return=representation' })
  check(d.status === 200 && Array.isArray(d.json) && d.json.length === 1, `${t.name}: DELETE com a chave certa remove 1 linha`)
  const gone = await api('GET', `/rest/v1/${t.name}?${f}`, { key: KEY })
  check(gone.status === 200 && Array.isArray(gone.json) && gone.json.length === 0, `${t.name}: linha removida some do GET`)
  const idx = created.findIndex((c) => c.table === t && c.row === row)
  if (idx >= 0) created.splice(idx, 1)
  check((await count(t)) === baselines[t.name] + (parents[t.name] ? 1 : 0), `${t.name}: tabela de volta a contagem inicial`)
}

async function main() {
  const baselines = {}
  for (const t of tables) baselines[t.name] = await count(t)
  check(Object.values(baselines).every((n) => n >= 0), 'GET com a chave certa funciona nas 6 tabelas (contagem inicial)')

  // Pais primeiro: uma task e um habit que ficam vivos durante os testes dos filhos.
  const parentTask = await createWithKey(byName.tasks)
  const parentHabit = await createWithKey(byName.habits)
  check(!!parentTask.row && !!parentHabit.row, 'linhas-pai de teste criadas')
  if (!parentTask.row || !parentHabit.row) return
  parents.tasks = parentTask.row
  parents.habits = parentHabit.row

  for (const t of tables) {
    await testTable(t, baselines)
  }

  // Colunas controladas pelo banco: nem com a chave certa o anon escreve nelas.
  const taskRow = parents.tasks
  const taskUrl = `/rest/v1/tasks?id=eq.${taskRow.id}`
  const readTask = async () => (await api('GET', taskUrl, { key: KEY })).json
  const taskBefore = await readTask()
  const taskCountBefore = await count(byName.tasks)
  const reserved = { notify_at: '2026-01-01T00:00:00Z', notified_at: '2026-01-01T00:00:00Z', id: randomUUID(), created_at: '2026-01-01T00:00:00Z' }
  for (const [col, val] of Object.entries(reserved)) {
    const u = await api('PATCH', taskUrl, { key: KEY, body: { [col]: val }, prefer: 'return=representation' })
    check(u.status === 401 || u.status === 403, `tasks: PATCH com a chave certa em ${col} e recusado (veio ${u.status})`)
    const p = await api('POST', '/rest/v1/tasks', { key: KEY, body: { ...byName.tasks.make(), [col]: val } })
    check(p.status === 401 || p.status === 403, `tasks: POST com a chave certa em ${col} e recusado (veio ${p.status})`)
  }
  check(JSON.stringify(await readTask()) === JSON.stringify(taskBefore), 'tasks: a linha segue intacta depois das escritas recusadas')
  check((await count(byName.tasks)) === taskCountBefore, 'tasks: nenhuma linha nova depois dos POSTs recusados')
  const ok = await api('PATCH', taskUrl, { key: KEY, body: { title: '__rls_test__ editada' }, prefer: 'return=representation' })
  check(ok.status === 200 && Array.isArray(ok.json) && ok.json.length === 1 && ok.json[0].title === '__rls_test__ editada', 'tasks: PATCH normal do titulo continua funcionando')
  check(ok.json?.[0]?.notify_at === taskBefore[0].notify_at, 'tasks: editar o titulo nao mexe em notify_at')
  const same = await api('PATCH', taskUrl, { key: KEY, body: { date: taskRow.date, start_time: taskRow.start_time, notify_minutes: taskRow.notify_minutes }, prefer: 'return=representation' })
  check(same.status === 200 && same.json?.[0]?.notify_at === taskBefore[0].notify_at, 'tasks: regravar date/start_time/notify_minutes iguais mantem notify_at')

  // reschedule_task: sem chave ou com chave errada e negada e nao mexe em nada; com a chave certa grava
  // o movimento (from_date = data atual, moved_on = p_today), muda a data e o trigger recalcula notify_at.
  const reschedule = (key, p_to) =>
    api('POST', '/rest/v1/rpc/reschedule_task', { key, body: { p_task: taskRow.id, p_to, p_today: '2026-01-02' } })
  const movesBefore = await count(byName.task_moves)
  for (const [label, key] of [['sem chave', undefined], ['chave errada', WRONG]]) {
    const r = await reschedule(key, '2026-01-03')
    check(r.status === 401 || r.status === 403, `rpc/reschedule_task ${label} e negada (veio ${r.status})`)
  }
  check((await readTask())[0]?.date === taskRow.date, 'tasks: a data segue a mesma depois das remarcacoes negadas')
  check((await count(byName.task_moves)) === movesBefore, 'task_moves: nada gravado pelas remarcacoes negadas')
  const moved = await reschedule(KEY, '2026-01-03')
  check(moved.status === 200 || moved.status === 204, `rpc/reschedule_task com a chave certa funciona (veio ${moved.status})`)
  const afterMove = (await readTask())[0]
  check(afterMove?.date === '2026-01-03', 'rpc/reschedule_task muda tasks.date')
  check(
    typeof afterMove?.notify_at === 'string' && new Date(afterMove.notify_at).toISOString() === '2026-01-03T11:45:00.000Z',
    'rpc/reschedule_task recalcula notify_at para a nova data',
  )
  const moves = await api('GET', `/rest/v1/task_moves?task_id=eq.${taskRow.id}&select=from_date,to_date,moved_on`, { key: KEY })
  const move = Array.isArray(moves.json) && moves.json.length === 1 ? moves.json[0] : undefined
  check(
    !!move && move.from_date === '2026-01-01' && move.to_date === '2026-01-03' && move.moved_on === '2026-01-02',
    'rpc/reschedule_task grava um movimento com from_date, to_date e moved_on',
  )

  // Cascata: apagar a task apaga os task_moves.
  const mv = await api('POST', '/rest/v1/task_moves', { key: KEY, body: byName.task_moves.make(parents.tasks), prefer: 'return=representation' })
  const mvRow = Array.isArray(mv.json) ? mv.json[0] : undefined
  await api('DELETE', `/rest/v1/tasks?id=eq.${parents.tasks.id}`, { key: KEY })
  const orphan = mvRow ? await api('GET', `/rest/v1/task_moves?id=eq.${mvRow.id}`, { key: KEY }) : { json: [1] }
  check(!!mvRow && Array.isArray(orphan.json) && orphan.json.length === 0, 'task_moves: on delete cascade ao apagar a task')

  // Cor fora das 8 deve ser recusada pelo check.
  const bad = await api('POST', '/rest/v1/habits', { key: KEY, body: { name: '__rls_test__', color: 'verde-limao', kind: 'yes_no', position: 0 } })
  check(bad.status >= 400 && bad.status < 500, `habits: cor fora da paleta e recusada (veio ${bad.status})`)

  // planner_key nao responde dados
  for (const [label, opts] of [['sem chave', {}], ['com chave', { key: KEY }], ['schema private', { key: KEY, schema: 'private' }]]) {
    const r = await api('GET', '/rest/v1/planner_key?select=*', opts)
    check(r.status >= 400 || (Array.isArray(r.json) && r.json.length === 0), `planner_key: GET ${label} nao devolve dados (veio ${r.status})`)
  }

  // check_key
  const ck = async (key) => (await api('POST', '/rest/v1/rpc/check_key', { key, body: {} })).json
  check((await ck(undefined)) === false, 'rpc/check_key e false sem chave')
  check((await ck(WRONG)) === false, 'rpc/check_key e false com chave errada')
  check((await ck(KEY)) === true, 'rpc/check_key e true com a chave certa')

  // funcoes so do service_role
  for (const [label, key] of [['sem chave', undefined], ['com chave', KEY]]) {
    const c = await api('POST', '/rest/v1/rpc/claim_due_tasks', { key, body: {} })
    check(c.status >= 400 && c.status < 500, `rpc/claim_due_tasks negado com publishable ${label} (veio ${c.status})`)
    const r = await api('POST', '/rest/v1/rpc/release_task', { key, body: { id: randomUUID() } })
    check(r.status >= 400 && r.status < 500, `rpc/release_task negado com publishable ${label} (veio ${r.status})`)
  }
}

try {
  await main()
} catch (e) {
  check(false, `erro inesperado: ${e instanceof Error ? e.message : 'desconhecido'}`)
} finally {
  await cleanup().catch(() => {})
  // varredura final: nada de teste pode sobrar
  try {
    let left = 0
    for (const t of tables) {
      const r = await api('GET', `/rest/v1/${t.name}?select=*&limit=1000`, { key: KEY })
      left += Array.isArray(r.json) ? r.json.filter((x) => JSON.stringify(x).includes('__rls_')).length : 1
    }
    check(left === 0, 'nenhuma linha de teste sobrou nas 6 tabelas')
  } catch {
    check(false, 'varredura final falhou')
  }
}
process.exit(failures > 0 ? 1 : 0)
