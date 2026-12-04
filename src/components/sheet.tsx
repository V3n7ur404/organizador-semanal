import { X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { MouseEvent, ReactNode, RefObject, SyntheticEvent } from 'react'

const CLOSE_ANIMATION_MS = 280
const SETTLE_MS = 800

function canAnimate(): boolean {
  return typeof window.matchMedia === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

type Props = {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  description?: ReactNode
  role?: 'dialog' | 'alertdialog'
  className?: string
  initialFocusRef?: RefObject<HTMLElement | null>
}

function useVisualViewportHeight(ref: RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    const viewport = window.visualViewport
    const dialog = ref.current
    if (!viewport || !dialog) return
    function update() {
      if (!viewport || !dialog) return
      dialog.style.setProperty('--altura-visivel', `${Math.round(viewport.height)}px`)
      dialog.style.setProperty('--topo-visivel', `${Math.round(viewport.offsetTop)}px`)
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      dialog.style.removeProperty('--altura-visivel')
      dialog.style.removeProperty('--topo-visivel')
    }
  }, [ref])
}

export function Sheet({ title, onClose, children, footer, description, role = 'dialog', className, initialFocusRef }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const openerRef = useRef<Element | null>(null)
  const titleId = useId()
  const descriptionId = useId()
  const isConfirm = role === 'alertdialog'
  const [isClosing, setIsClosing] = useState(false)
  const [isSettled, setIsSettled] = useState(false)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (closeTimer.current !== null) clearTimeout(closeTimer.current)
    },
    [],
  )

  function requestClose() {
    if (closeTimer.current !== null) return
    if (!canAnimate()) {
      onClose()
      return
    }
    setIsClosing(true)
    closeTimer.current = setTimeout(onClose, CLOSE_ANIMATION_MS)
  }

  useEffect(() => {
    const timer = setTimeout(() => setIsSettled(true), SETTLE_MS)
    return () => clearTimeout(timer)
  }, [])

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    openerRef.current = document.activeElement
    if (!dialog.open) dialog.showModal()
    const target = initialFocusRef?.current ?? titleRef.current
    target?.focus()
    return () => {
      if (dialog.open) dialog.close()
      const opener = openerRef.current
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [initialFocusRef])

  useVisualViewportHeight(dialogRef)

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault()
    requestClose()
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === dialogRef.current) requestClose()
  }

  const classes = ['janela', isConfirm ? 'confirma' : 'janela-fixa', isSettled && !isClosing && 'assentada', isClosing && 'fechando', className].filter(Boolean).join(' ')

  return (
    <dialog
      ref={dialogRef}
      className={classes}
      role={role}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
    >
      <span className="janela-pega" aria-hidden="true" />
      {isConfirm ? (
        <>
          <h2 id={titleId} ref={titleRef} tabIndex={-1}>
            {title}
          </h2>
          {description && <p id={descriptionId}>{description}</p>}
          {children}
        </>
      ) : (
        <>
          <div className="janela-cab">
            <h2 id={titleId} ref={titleRef} tabIndex={-1}>
              {title}
            </h2>
            <button className="janela-fechar" type="button" aria-label="Fechar" onClick={requestClose}>
              <X aria-hidden="true" />
            </button>
          </div>
          {children}
          {footer}
        </>
      )}
    </dialog>
  )
}
