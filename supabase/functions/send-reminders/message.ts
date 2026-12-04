// TypeScript puro, sem imports de Deno ou jsr:, para o Vitest (Node) poder testar.

// Duplicado de src/lib/push-payload.ts (criado na tarefa 5). Manter os dois iguais.
// `url` é sempre um caminho de rota, como /dia/2026-11-10, nunca uma URL completa.
export type PushPayload = { title: string; body: string; url: string; tag?: string }

// Só as colunas de public.tasks que o aviso usa.
export type ReminderTask = {
  id: string
  title: string
  date: string // 'YYYY-MM-DD'
  start_time: string // 'HH:MM' ou 'HH:MM:SS'
  notify_minutes: number
  notify_at: string // timestamptz ISO; claim_due_tasks só devolve tarefas com notify_at preenchido
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// 5 -> "5 min", 60 -> "1 hora", 90 -> "1 h 30 min", 1440 -> "1 dia", 1500 -> "1 dia e 1 h".
function formatLead(totalMinutes: number): string {
  const days = Math.floor(totalMinutes / 1440)
  const rest = totalMinutes % 1440
  const hours = Math.floor(rest / 60)
  const minutes = rest % 60

  if (days === 0) {
    if (hours === 0) return `${minutes} min`
    if (minutes === 0) return plural(hours, 'hora', 'horas')
    return `${hours} h ${minutes} min`
  }

  const head = plural(days, 'dia', 'dias')
  if (hours === 0 && minutes === 0) return head
  if (minutes === 0) return `${head} e ${hours} h`
  if (hours === 0) return `${head} e ${minutes} min`
  return `${head} e ${hours} h ${minutes} min`
}

export function buildReminderMessage(task: ReminderTask): PushPayload {
  return {
    title: task.title,
    body: `Às ${task.start_time.slice(0, 5)}, em ${formatLead(task.notify_minutes)}`,
    url: `/dia/${task.date}`,
    tag: `task-${task.id}`,
  }
}

// Janela de reivindicação de claim_due_tasks (15 min), em segundos.
export const PUSH_WINDOW_SECONDS = 900

// TTL conta a partir do envio, e o claim aceita notify_at atrasado até a janela inteira. Descontar o atraso
// mantém a entrega tardia dentro de 15 min da hora do aviso; mínimo de 60 s para o serviço de push aceitar.
export function pushTtlSeconds(notifyAt: string, now: Date): number {
  const lateSeconds = Math.max(0, Math.floor((now.getTime() - Date.parse(notifyAt)) / 1000))
  return Math.max(60, PUSH_WINDOW_SECONDS - lateSeconds)
}

export type StatusKind = 'gone' | 'transient' | 'permanent'
export type Outcome = 'sent' | StatusKind

// 404 e 410: assinatura morta, apagar. 429 e 5xx: tentar de novo vale a pena. Os demais 4xx
// (400, 401, 403, 413...) não melhoram com nova tentativa.
export function classifyStatus(status: number): StatusKind {
  if (status === 404 || status === 410) return 'gone'
  if (status === 429 || status >= 500) return 'transient'
  return 'permanent'
}

// Devolve a tarefa à fila só quando nada foi entregue e alguma assinatura falhou por erro passageiro.
export function shouldRelease(outcomes: Outcome[]): boolean {
  return !outcomes.includes('sent') && outcomes.includes('transient')
}
