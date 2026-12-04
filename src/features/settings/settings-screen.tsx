import { Bell, CircleX, Clock, Info, KeyRound, RefreshCw, Send } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { CircleCheckMockup, TriangleAlertMockup } from '@/features/access/mockup-icons'
import { getAccessKey } from '@/lib/access-key'
import type { PushState } from '@/lib/push'
import { navigate, routePath } from '@/lib/router'
import { formatSentAt } from './format-sent-at'
import { usePushStatus } from './use-push-status'
import type { TestFeedback } from './use-push-status'

type Tone = 'ok' | 'problema' | 'neutro'
type View = 'ok' | 'denied' | 'ask' | 'lost'
type SummaryView = View | 'failing'
type Busy = 'checking' | 'enabling' | 'testing' | null
type Handlers = { onRecheck: () => void; onEnable: () => void; onSendTest: () => void }

const APP_VERSION = '1.0'
const KEY_SUFFIX_LENGTH = 4

const SUMMARY: Record<SummaryView, { tone: Tone; Icon: LucideIcon; title: string; text: string }> = {
  ok: {
    tone: 'ok',
    Icon: CircleCheckMockup,
    title: 'Tudo certo para receber avisos',
    text: 'Os avisos das tarefas chegam no horário que você escolher.',
  },
  failing: {
    tone: 'problema',
    Icon: TriangleAlertMockup,
    title: 'O último aviso não foi entregue',
    text: 'Os avisos estão ligados, mas o último envio falhou. Toque em Enviar notificação de teste para tentar de novo.',
  },
  denied: {
    tone: 'problema',
    Icon: TriangleAlertMockup,
    title: 'Os avisos não vão chegar',
    text: 'O iPhone está bloqueando os avisos deste app.',
  },
  ask: {
    tone: 'neutro',
    Icon: Info,
    title: 'Os avisos ainda não estão ligados',
    text: 'Ligue os avisos para receber o lembrete das tarefas no horário que você escolher.',
  },
  lost: {
    tone: 'problema',
    Icon: TriangleAlertMockup,
    title: 'Os avisos não vão chegar',
    text: 'O iPhone permite os avisos, mas este app perdeu a ligação com eles. Toque em Ativar avisos para ligar de novo.',
  },
}

function viewOf(state: PushState): View {
  if (state.permission === 'denied') return 'denied'
  if (state.permission === 'default') return 'ask'
  return state.subscribed ? 'ok' : 'lost'
}

function summaryOf(state: PushState): SummaryView {
  const view = viewOf(state)
  return view === 'ok' && state.lastError !== null ? 'failing' : view
}

function Value({ tone, Icon, children }: { tone: Tone; Icon: LucideIcon; children: ReactNode }) {
  return (
    <span className={`valor ${tone}`}>
      <Icon />
      {children}
    </span>
  )
}

function DiagRow({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="diag-linha">
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function PermissionValue({ permission }: { permission: NotificationPermission }) {
  if (permission === 'granted') return <Value tone="ok" Icon={CircleCheckMockup}>Permitida</Value>
  if (permission === 'denied') return <Value tone="problema" Icon={CircleX}>Negada</Value>
  return <Value tone="neutro" Icon={Info}>Ainda não pedida</Value>
}

function SubscriptionValue({ state }: { state: PushState }) {
  if (state.subscribed) return <Value tone="ok" Icon={CircleCheckMockup}>Ativos</Value>
  const isBlocked = state.permission !== 'default'
  return (
    <Value tone={isBlocked ? 'problema' : 'neutro'} Icon={isBlocked ? CircleX : Info}>
      Desativados
    </Value>
  )
}

function LastSentValue({ lastSentAt, lastError }: Pick<PushState, 'lastSentAt' | 'lastError'>) {
  const text = lastSentAt === null ? null : formatSentAt(lastSentAt)
  return (
    <>
      <Value tone="neutro" Icon={Clock}>
        <span>{text ?? 'Nenhum aviso enviado ainda'}</span>
      </Value>
      {lastError !== null && <p className="ajuda">O último envio deu erro: {lastError}.</p>}
    </>
  )
}

function Diagnostics({ state }: { state: PushState | null }) {
  if (state === null) {
    return (
      <dl className="diag">
        <DiagRow name="Permissão do iPhone"><Value tone="neutro" Icon={Clock}>Verificando…</Value></DiagRow>
        <DiagRow name="Avisos neste iPhone"><Value tone="neutro" Icon={Clock}>Verificando…</Value></DiagRow>
        <DiagRow name="Último aviso enviado"><Value tone="neutro" Icon={Clock}>Verificando…</Value></DiagRow>
      </dl>
    )
  }
  return (
    <dl className="diag">
      <DiagRow name="Permissão do iPhone"><PermissionValue permission={state.permission} /></DiagRow>
      <DiagRow name="Avisos neste iPhone"><SubscriptionValue state={state} /></DiagRow>
      <DiagRow name="Último aviso enviado">
        <LastSentValue lastSentAt={state.lastSentAt} lastError={state.lastError} />
      </DiagRow>
    </dl>
  )
}

function Summary({ state }: { state: PushState | null }) {
  if (state === null) {
    return (
      <div className="estado-resumo neutro">
        <Clock aria-hidden="true" />
        <div role="status" aria-busy="true">
          <h3>Verificando…</h3>
        </div>
      </div>
    )
  }
  const { tone, Icon, title, text } = SUMMARY[summaryOf(state)]
  return (
    <div className={`estado-resumo ${tone}`}>
      <Icon aria-hidden="true" />
      <div role="status" aria-busy="false">
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
    </div>
  )
}

function HowToFix() {
  return (
    <div className="como-resolver">
      <h3>
        <Info aria-hidden="true" />
        Como resolver
      </h3>
      <ol>
        <li>Abra os <strong>Ajustes</strong> do iPhone.</li>
        <li>Toque em <strong>Notificações</strong> e depois em <strong>Organizador Semanal</strong>.</li>
        <li>Ligue <strong>Permitir Notificações</strong>.</li>
      </ol>
      <p>Depois, volte aqui e toque em <strong>Verificar de novo</strong>.</p>
    </div>
  )
}

type ActionsProps = Handlers & {
  view: View
  busy: Busy
  feedback: TestFeedback | null
}

const PRIMARY: Record<View, { Icon: LucideIcon; label: string; busyLabel: string; busy: Busy; handler: keyof Handlers }> = {
  ok: { Icon: Send, label: 'Enviar notificação de teste', busyLabel: 'Enviando…', busy: 'testing', handler: 'onSendTest' },
  denied: { Icon: RefreshCw, label: 'Verificar de novo', busyLabel: 'Verificando…', busy: 'checking', handler: 'onRecheck' },
  ask: { Icon: Bell, label: 'Ativar avisos', busyLabel: 'Ativando…', busy: 'enabling', handler: 'onEnable' },
  lost: { Icon: Bell, label: 'Ativar avisos', busyLabel: 'Ativando…', busy: 'enabling', handler: 'onEnable' },
}

function TestFeedbackMessage({ feedback }: { feedback: TestFeedback | null }) {
  const Icon = feedback?.tone === 'ok' ? CircleCheckMockup : TriangleAlertMockup
  return (
    <div className="resultado" role="status">
      {feedback && (
        <p className={feedback.tone}>
          <Icon aria-hidden="true" />
          <span>{feedback.text}</span>
        </p>
      )}
    </div>
  )
}

function RecheckButton({ busy, onRecheck }: { busy: Busy; onRecheck: () => void }) {
  const isBusy = busy === 'checking'
  return (
    <button className="botao sec" type="button" aria-busy={isBusy} aria-disabled={isBusy} onClick={onRecheck}>
      <RefreshCw aria-hidden="true" />
      {isBusy ? 'Verificando…' : 'Verificar de novo'}
    </button>
  )
}

function PrimaryAction({ view, busy, ...handlers }: Handlers & { view: View; busy: Busy }) {
  const { Icon, label, busyLabel, busy: ownBusy, handler } = PRIMARY[view]
  const isBusy = busy === ownBusy
  return (
    <button className="botao primario" type="button" aria-busy={isBusy} aria-disabled={isBusy} onClick={handlers[handler]}>
      <Icon aria-hidden="true" />
      {isBusy ? busyLabel : label}
    </button>
  )
}

function UnavailableTest({ view }: { view: View }) {
  const note = view === 'denied'
    ? 'O teste fica disponível quando os avisos voltarem a estar ativos.'
    : 'O teste fica disponível quando os avisos estiverem ativos.'
  return (
    <>
      <button className="botao sec" type="button" disabled aria-describedby="nota-teste">
        <Send aria-hidden="true" />
        Enviar notificação de teste
      </button>
      <p className="nota" id="nota-teste">{note}</p>
    </>
  )
}

function Actions({ view, busy, feedback: lastTest, onRecheck, onEnable, onSendTest }: ActionsProps) {
  const feedback = view === 'ok' ? lastTest : null
  return (
    <div className="acoes">
      <PrimaryAction view={view} busy={busy} onRecheck={onRecheck} onEnable={onEnable} onSendTest={onSendTest} />
      {view === 'ok' ? (
        <p className="nota">O aviso chega em alguns segundos. Se não aparecer, veja se o iPhone está com um modo Foco ligado.</p>
      ) : (
        <UnavailableTest view={view} />
      )}
      <TestFeedbackMessage feedback={feedback} />
      {feedback?.tone === 'ok' && <RecheckButton busy={busy} onRecheck={onRecheck} />}
    </div>
  )
}

function KeySection() {
  const key = getAccessKey()
  return (
    <section aria-labelledby="h-chave">
      <div className="secao-cab"><h2 id="h-chave">Chave de acesso</h2></div>
      <div className="card bloco">
        <div className="chave-guardada">
          <span className="marca-app"><KeyRound aria-hidden="true" /></span>
          <p>
            {key === null ? 'Nenhuma chave guardada' : 'Guardada neste iPhone'}
            {key !== null && <span className="fim">termina em {key.slice(-KEY_SUFFIX_LENGTH)}</span>}
          </p>
        </div>
        <p className="nota-simples">Se você receber uma chave nova, toque em Trocar chave e cole a nova.</p>
        <a
          className="botao sec"
          href={routePath({ name: 'change-key' })}
          onClick={(event) => {
            event.preventDefault()
            navigate({ name: 'change-key' })
          }}
        >
          Trocar chave
        </a>
      </div>
    </section>
  )
}

export function SettingsScreen() {
  const { state, busy, feedback, recheck, enable, sendTest } = usePushStatus()

  return (
    <main className="tela-ajustes">
      <header className="topo">
        <h1 tabIndex={-1}>Ajustes</h1>
      </header>

      <section aria-labelledby="h-avisos">
        <div className="secao-cab"><h2 id="h-avisos">Notificações</h2></div>
        <div className="card bloco">
          <Summary state={state} />
          <Diagnostics state={state} />
          {state !== null && viewOf(state) === 'denied' && <HowToFix />}
          {state !== null && (
            <Actions
              view={viewOf(state)}
              busy={busy}
              feedback={feedback}
              onRecheck={() => void recheck()}
              onEnable={() => void enable()}
              onSendTest={() => void sendTest()}
            />
          )}
        </div>
      </section>

      <KeySection />

      <section aria-labelledby="h-sobre">
        <div className="secao-cab"><h2 id="h-sobre">Sobre o app</h2></div>
        <div className="card bloco">
          <dl className="sobre">
            <div><dt>Versão</dt><dd>{APP_VERSION}</dd></div>
            <div><dt>Criado por</dt><dd>V3n7ur404</dd></div>
          </dl>
          <p className="nota-simples">Sem internet, você consegue ver suas notas, mas só consegue salvar quando a conexão voltar.</p>
        </div>
      </section>
    </main>
  )
}
