import { CircleAlert, KeyRound, Lock, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { normalizeKey, saveAccessKey } from '@/lib/access-key'
import { navigate, routePath, useDocumentTitle } from '@/lib/router'
import { checkKey } from '@/lib/supabase'

type Mode = 'first' | 'change'
type Status = 'idle' | 'checking' | 'empty' | 'invalid' | 'offline'

type Props = { mode: Mode; onSaved: () => void }

const COPY = {
  first: {
    title: 'Cole a chave de acesso',
    documentTitle: 'Chave de acesso',
    lead: 'Você recebeu uma chave junto com o link. Cole aqui, uma única vez.',
    placeholder: 'Cole a chave aqui',
    help: 'A chave fica guardada só neste iPhone. Você não vai precisar colar de novo.',
    submit: 'Entrar',
    submitting: 'Entrando…',
  },
  change: {
    title: 'Trocar a chave',
    documentTitle: 'Trocar a chave de acesso',
    lead: 'Cole a chave nova que você recebeu. A atual continua valendo até você salvar.',
    placeholder: 'Cole a chave nova aqui',
    help: 'A chave fica guardada só neste iPhone.',
    submit: 'Salvar chave',
    submitting: 'Salvando…',
  },
} satisfies Record<Mode, Record<string, string>>

function KeyError({ status }: { status: 'empty' | 'invalid' | 'offline' }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ref.current?.focus()
  }, [status])

  return (
    <div className="msg-erro" id="erro-chave" role="alert" tabIndex={-1} ref={ref}>
      {status === 'offline' ? <WifiOff /> : <CircleAlert />}
      {status === 'invalid' && (
        <p>
          <strong>O app não reconheceu essa chave.</strong>{' '}
          Confira se ela foi colada inteira, sem espaço no começo ou no fim. Se continuar assim, peça uma chave nova a quem enviou o link.
        </p>
      )}
      {status === 'offline' && (
        <p>
          <strong>Sem conexão. Tente de novo quando estiver on-line.</strong>
        </p>
      )}
      {status === 'empty' && (
        <p>
          <strong>Cole a chave de acesso para continuar.</strong>
        </p>
      )}
    </div>
  )
}

export function KeyScreen({ mode, onSaved }: Props) {
  const copy = COPY[mode]
  const [value, setValue] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  useDocumentTitle(copy.documentTitle)

  const isChecking = status === 'checking'
  const errorStatus = status === 'empty' || status === 'invalid' || status === 'offline' ? status : null
  const isFieldWrong = status === 'empty' || status === 'invalid'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isChecking) return
    const key = normalizeKey(value)
    if (key === '') return setStatus('empty')
    setStatus('checking')
    const result = await checkKey(key)
    if (result === 'valid') {
      saveAccessKey(key)
      return onSaved()
    }
    setStatus(result)
  }

  function handleChange(nextValue: string) {
    setValue(nextValue)
    if (status !== 'checking') setStatus('idle')
  }

  return (
    <div className="aparelho">
      <main className="tela-acesso">
        {mode === 'change' && (
          <a
            className="voltar"
            href={routePath({ name: 'settings' })}
            onClick={(event) => {
              event.preventDefault()
              navigate({ name: 'settings' })
            }}
          >
            Voltar aos Ajustes
          </a>
        )}
        <header className="cab-tela">
          <span className="marca-app">
            <KeyRound />
          </span>
          <h1 tabIndex={-1}>{copy.title}</h1>
          <p className="lead">{copy.lead}</p>
        </header>

        <form className="form-chave" method="post" onSubmit={handleSubmit}>
          <div>
            <label className="rotulo" htmlFor="chave">
              Chave de acesso
            </label>
            <textarea
              className="campo campo-chave"
              id="chave"
              name="chave"
              rows={4}
              placeholder={copy.placeholder}
              value={value}
              onChange={(event) => handleChange(event.target.value)}
              aria-invalid={isFieldWrong ? true : undefined}
              aria-describedby={errorStatus ? 'erro-chave ajuda-chave' : 'ajuda-chave'}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
            {errorStatus && <KeyError status={errorStatus} />}
            <p className="ajuda-campo" id="ajuda-chave">
              <Lock />
              <span>{copy.help}</span>
            </p>
          </div>
          <button className="botao primario" type="submit" aria-busy={isChecking} aria-disabled={isChecking}>
            {isChecking ? copy.submitting : copy.submit}
          </button>
        </form>
      </main>
    </div>
  )
}
