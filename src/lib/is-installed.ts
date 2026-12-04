function isGateSkipped() {
  return import.meta.env.MODE === 'e2e' && import.meta.env.VITE_SKIP_INSTALL_GATE === '1'
}

function isIosStandalone() {
  return 'standalone' in navigator && navigator.standalone === true
}

function isDisplayModeStandalone() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches
}

export function isInstalled(): boolean {
  return isGateSkipped() || isIosStandalone() || isDisplayModeStandalone()
}
