import { registerSW } from 'virtual:pwa-register'
import '@/styles/sw-update.css'

const BANNER_ID = 'aviso-versao'

export function showUpdateBanner(onUpdate: () => void): HTMLElement {
  const existing = document.getElementById(BANNER_ID)
  if (existing) return existing

  const message = document.createElement('p')
  message.setAttribute('role', 'status')
  message.textContent = 'Nova versão disponível'

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'botao primario'
  button.textContent = 'Atualizar'
  button.addEventListener('click', () => {
    button.disabled = true
    onUpdate()
  })

  const banner = document.createElement('div')
  banner.id = BANNER_ID
  banner.className = 'aviso-versao card'
  banner.append(message, button)
  document.body.append(banner)
  return banner
}

export function registerServiceWorker(): void {
  const updateServiceWorker = registerSW({
    onNeedRefresh() {
      showUpdateBanner(() => void updateServiceWorker(true))
    },
  })
}
