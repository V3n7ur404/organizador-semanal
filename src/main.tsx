import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app'
import { AccessGate } from '@/features/access/access-gate'
import { Splash } from '@/features/shell/splash'
import { registerServiceWorker } from '@/lib/sw-update'
import '@/styles/app.css'

document.addEventListener('touchstart', () => {}, { passive: true })

registerServiceWorker()

const root = document.getElementById('root')
if (!root) throw new Error('#root não encontrado')

createRoot(root).render(
  <StrictMode>
    <Splash />
    <AccessGate>
      <App />
    </AccessGate>
  </StrictMode>,
)
