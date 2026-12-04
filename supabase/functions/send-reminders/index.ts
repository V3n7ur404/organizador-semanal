// Edge Function send-reminders: servidor de todo lembrete.
//  - x-cron-secret igual a CRON_SECRET: envia os avisos vencidos (chamada do pg_cron, 1x por minuto).
//  - x-planner-key válida e corpo { "test": true }: envia o push de teste (botão em Ajustes).
//  - qualquer outro caso: 401.
// Roda com verify_jwt desligado: a autenticação é feita aqui.
import * as webpush from 'jsr:@negrel/webpush@0.5.0'
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import {
  buildReminderMessage,
  classifyStatus,
  type Outcome,
  type PushPayload,
  pushTtlSeconds,
  type ReminderTask,
  shouldRelease,
} from './message.ts'

// O TTL de cada push é 15 min menos o atraso do claim (pushTtlSeconds): entrega tardia nunca chega
// muito depois da hora do aviso.
const PUSH_TIMEOUT_MS = 8000
const CHECK_KEY_TIMEOUT_MS = 5000
const TEST_TTL_SECONDS = 900

const CORS = {
  'Access-Control-Allow-Origin': '*', // a chave x-planner-key é quem protege, não a origem
  'Access-Control-Allow-Headers': 'x-planner-key, content-type, apikey, authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })

// Variável que pode vir como texto puro ou como JSON ({ "default": "..." }).
function envKey(...names: string[]): string | undefined {
  for (const name of names) {
    const raw = Deno.env.get(name)
    if (!raw) continue
    try {
      const parsed = JSON.parse(raw)
      if (typeof parsed === 'string') return parsed
      if (parsed && typeof parsed === 'object') {
        const first = Object.values(parsed).find((v) => typeof v === 'string')
        if (first) return first as string
      }
    } catch {
      return raw
    }
  }
  return undefined
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SECRET_KEY = envKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')!
const PUBLISHABLE_KEY = envKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')!

const db = createClient(SUPABASE_URL, SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

// Comparação em tempo constante: compara os SHA-256 (tamanho fixo), sem sair no primeiro byte diferente.
async function safeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder()
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ])
  const x = new Uint8Array(ha)
  const y = new Uint8Array(hb)
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i]
  return diff === 0
}

// Confere a chave pelo PostgREST com a chave pública (anon) + x-planner-key: mesma checagem do RLS.
async function plannerKeyIsValid(key: string): Promise<boolean> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/check_key`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE_KEY, 'x-planner-key': key, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(CHECK_KEY_TIMEOUT_MS),
  })
  return res.ok && (await res.json()) === true
}

// --- VAPID -------------------------------------------------------------------------------

const b64uToBytes = (s: string) =>
  Uint8Array.from(
    atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')),
    (c) => c.charCodeAt(0),
  )
const bytesToB64u = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

let appServerPromise: Promise<webpush.ApplicationServer> | undefined

// Os secrets guardam as chaves em base64url cru (web-push generate-vapid-keys); a biblioteca importa JWK.
function getAppServer(): Promise<webpush.ApplicationServer> {
  appServerPromise ??= (async () => {
    const pub = b64uToBytes(Deno.env.get('VAPID_PUBLIC_KEY')!) // 65 bytes: 0x04 | x | y
    const d = Deno.env.get('VAPID_PRIVATE_KEY')!
    const x = bytesToB64u(pub.slice(1, 33))
    const y = bytesToB64u(pub.slice(33, 65))
    const vapidKeys = await webpush.importVapidKeys(
      {
        publicKey: { kty: 'EC', crv: 'P-256', x, y, ext: true, key_ops: ['verify'] },
        privateKey: { kty: 'EC', crv: 'P-256', x, y, d, ext: true, key_ops: ['sign'] },
      },
      { extractable: false },
    )
    return webpush.ApplicationServer.new({
      contactInformation: Deno.env.get('VAPID_SUBJECT')!,
      vapidKeys,
    })
  })().catch((e) => {
    appServerPromise = undefined // tenta de novo na próxima chamada
    throw e
  })
  return appServerPromise
}

// --- Envio -------------------------------------------------------------------------------

type Subscription = { endpoint: string; p256dh: string; auth: string }

// A biblioteca de push não aceita AbortSignal: o prazo vale para esta função, e o fetch pendente
// morre com a invocação.
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout após ${ms} ms`)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

async function sendOne(
  appServer: webpush.ApplicationServer,
  sub: Subscription,
  payload: PushPayload,
  ttl: number,
): Promise<Outcome> {
  // O push e a escrita no banco ficam separados: falha de banco não faz um envio entregue virar erro.
  try {
    await withTimeout(
      appServer
        .subscribe({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } })
        .pushTextMessage(JSON.stringify(payload), { urgency: webpush.Urgency.High, ttl }),
      PUSH_TIMEOUT_MS,
    )
  } catch (e) {
    if (e instanceof webpush.PushMessageError) {
      const status = e.response.status
      const kind = classifyStatus(status)
      if (kind === 'gone') {
        // assinatura morta: o iPhone desinstalou o app ou revogou a permissão
        const { error } = await db.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        if (error) console.error('falha ao apagar assinatura', error.code)
      } else {
        await recordError(sub.endpoint, `HTTP ${status}`)
      }
      return kind
    }
    // rede, timeout, p256dh malformado etc.: falha passageira desta assinatura, não derruba o lote
    const err = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
    await recordError(sub.endpoint, err)
    return 'transient'
  }
  const { error } = await db
    .from('push_subscriptions')
    .update({ last_sent_at: new Date().toISOString(), last_error: null })
    .eq('endpoint', sub.endpoint)
  if (error) console.error('falha ao gravar last_sent_at', error.code)
  return 'sent'
}

async function recordError(endpoint: string, message: string) {
  const { error } = await db
    .from('push_subscriptions')
    .update({ last_error: message.slice(0, 200) })
    .eq('endpoint', endpoint)
  if (error) console.error('falha ao gravar last_error', error.code)
}

async function loadSubscriptions(): Promise<Subscription[]> {
  const { data, error } = await db.from('push_subscriptions').select('endpoint, p256dh, auth')
  if (error) throw new Error(`push_subscriptions: ${error.code ?? error.message}`)
  return data ?? []
}

async function sendToAll(
  appServer: webpush.ApplicationServer,
  subs: Subscription[],
  payload: PushPayload,
  ttl: number,
) {
  const outcomes = await Promise.all(subs.map((s) => sendOne(appServer, s, payload, ttl)))
  return {
    outcomes,
    sent: outcomes.filter((o) => o === 'sent').length,
    gone: subs.filter((_, i) => outcomes[i] === 'gone'),
    failed: outcomes.filter((o) => o === 'transient' || o === 'permanent').length,
  }
}

// --- Modos -------------------------------------------------------------------------------

async function releaseTask(id: string): Promise<boolean> {
  const { error } = await db.rpc('release_task', { id })
  if (error) console.error('release_task', error.code)
  return !error
}

async function runDue(): Promise<Response> {
  let subs = await loadSubscriptions()
  // Sem assinatura não há para quem enviar: não reivindica nada. A tarefa continua na fila e, se uma
  // assinatura surgir dentro da janela de 15 min, ainda avisa; passada a janela, o aviso se perde.
  if (subs.length === 0) return json({ claimed: 0, sent: 0, failed: 0, released: 0 })

  // Antes do claim: VAPID errado falha aqui, sem deixar tarefa reivindicada.
  const appServer = await getAppServer()

  const { data, error } = await db.rpc('claim_due_tasks')
  if (error) throw new Error(`claim_due_tasks: ${error.code ?? error.message}`)
  const tasks = (data ?? []) as ReminderTask[]

  let sent = 0
  let failed = 0
  let released = 0
  for (const task of tasks) {
    // Todas as assinaturas morreram no meio do lote: devolve as que sobraram, a janela de 15 min cuida do resto.
    let giveBack = subs.length === 0
    if (!giveBack) {
      try {
        const result = await sendToAll(
          appServer,
          subs,
          buildReminderMessage(task),
          pushTtlSeconds(task.notify_at, new Date()),
        )
        sent += result.sent
        failed += result.failed + result.gone.length
        const goneEndpoints = new Set(result.gone.map((s) => s.endpoint))
        subs = subs.filter((s) => !goneEndpoints.has(s.endpoint))
        giveBack = shouldRelease(result.outcomes)
      } catch (e) {
        // Erro inesperado nesta tarefa: devolve à fila e segue com as outras.
        console.error('send-reminders task', e instanceof Error ? `${e.name}: ${e.message}` : 'erro')
        failed++
        giveBack = true
      }
    }
    if (giveBack && (await releaseTask(task.id))) released++
  }
  return json({ claimed: tasks.length, sent, failed, released })
}

async function runTest(): Promise<Response> {
  const subs = await loadSubscriptions()
  if (subs.length === 0) return json({ sent: 0, failed: 0 })
  const appServer = await getAppServer()
  const result = await sendToAll(
    appServer,
    subs,
    {
      title: 'Teste de notificação',
      body: 'Se você está lendo isto, os avisos estão funcionando.',
      url: '/',
      tag: 'test',
    },
    TEST_TTL_SECONDS,
  )
  return json({ sent: result.sent, failed: result.failed + result.gone.length })
}

// --- Entrada -----------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (req.method !== 'POST') return json({ error: 'unauthorized' }, 401)

  try {
    const cronSecret = Deno.env.get('CRON_SECRET') ?? ''
    const cronHeader = req.headers.get('x-cron-secret')
    if (cronHeader && cronSecret && (await safeEqual(cronHeader, cronSecret))) return await runDue()

    const plannerKey = req.headers.get('x-planner-key')
    if (plannerKey) {
      const body = await req.json().catch(() => null)
      if (body?.test === true && (await plannerKeyIsValid(plannerKey))) return await runTest()
    }
    return json({ error: 'unauthorized' }, 401)
  } catch (e) {
    console.error('send-reminders', e instanceof Error ? `${e.name}: ${e.message}` : 'erro')
    return json({ error: 'internal' }, 500)
  }
})
