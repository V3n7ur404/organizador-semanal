import { useEffect, useState } from 'react'

const SPLASH_MS = 2500
const SKIPPED_MODES = ['test', 'e2e']

function shouldShowSplash(): boolean {
  if (SKIPPED_MODES.includes(import.meta.env.MODE)) return false
  return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

export function Splash() {
  const [isVisible, setIsVisible] = useState(shouldShowSplash)

  useEffect(() => {
    if (!isVisible) return
    const timer = setTimeout(() => setIsVisible(false), SPLASH_MS)
    return () => clearTimeout(timer)
  }, [isVisible])

  if (!isVisible) return null
  return (
    <div className="abertura" aria-hidden="true">
      <p className="abertura-texto">
        <span>Bem-vinda</span>
        <strong>Organizador</strong>
      </p>
    </div>
  )
}
