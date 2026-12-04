import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { clearScreenCaches } from '@/lib/screen-cache'

afterEach(cleanup)
afterEach(() => clearScreenCaches())

if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
}
