import { Share, Smartphone, SquarePlus } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useDocumentTitle } from '@/lib/router'
import { CalendarCheckMockup, CircleCheckMockup } from './mockup-icons'

type Step = { title: string; hint: string; Icon: LucideIcon }

const STEPS: Step[] = [
  {
    title: 'Toque em Compartilhar',
    hint: 'É o quadrado com uma seta para cima, na barra do Safari.',
    Icon: Share,
  },
  {
    title: 'Escolha “Adicionar à Tela de Início”',
    hint: 'Role a lista para baixo, se ela não aparecer logo.',
    Icon: SquarePlus,
  },
  {
    title: 'Toque em “Adicionar”',
    hint: 'Fica no canto de cima, à direita. O nome já vem preenchido.',
    Icon: CircleCheckMockup,
  },
]

export function InstallScreen() {
  useDocumentTitle('Instale na tela inicial')

  return (
    <div className="aparelho">
      <main className="tela-acesso no-safari">
        <header className="cab-tela">
          <span className="marca-app">
            <CalendarCheckMockup />
          </span>
          <h1 tabIndex={-1}>Instale na tela inicial</h1>
          <p className="lead">
            Assim, o app abre como qualquer outro e <strong>avisa das suas tarefas na hora certa</strong>, mesmo fechado.
          </p>
        </header>

        <section aria-labelledby="h-passos">
          <div className="secao-cab">
            <h2 id="h-passos">São 3 toques, no Safari</h2>
          </div>
          <ol className="card passos" role="list">
            {STEPS.map(({ title, hint, Icon }) => (
              <li key={title}>
                <div className="passo-texto">
                  <h3>{title}</h3>
                  <p>{hint}</p>
                </div>
                <span className="passo-icone">
                  <Icon />
                </span>
              </li>
            ))}
          </ol>
        </section>

        <div className="depois">
          <Smartphone />
          <p>
            Depois, abra o <strong>Organizador Semanal</strong> pelo ícone novo na tela inicial. Na primeira vez, ele pede a chave de acesso.
          </p>
        </div>
      </main>
    </div>
  )
}
