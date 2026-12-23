import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { setViewportWidth } from './viewport'

const TEST_NOW = new Date('2026-12-21T12:00:00Z')

class ResizeObserverStub implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

configure({ asyncUtilTimeout: 5000 })
vi.stubGlobal('ResizeObserver', ResizeObserverStub)
HTMLCanvasElement.prototype.getContext = () => null
Element.prototype.scrollIntoView = () => undefined
Element.prototype.hasPointerCapture = () => false
Element.prototype.setPointerCapture = () => undefined

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: TEST_NOW })
  setViewportWidth(1440)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
