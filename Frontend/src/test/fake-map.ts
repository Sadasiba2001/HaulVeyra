import { vi } from 'vitest'

type Listener = (event: Record<string, unknown>) => void

export class FakeMap {
  static instances: FakeMap[] = []

  listeners = new Map<string, Set<Listener>>()
  source = { setData: vi.fn(), updateData: vi.fn(), setUrl: vi.fn() }
  canvas = document.createElement('canvas')
  style = {}
  painter = { context: { gl: { getExtension: () => ({}) } } }
  touchZoomRotate = { disableRotation: vi.fn() }
  keyboard = { disableRotation: vi.fn() }
  setGlobalStateProperty = vi.fn()
  setLayoutProperty = vi.fn()
  setFeatureState = vi.fn()
  addLayer = vi.fn()
  removeLayer = vi.fn()
  fitBounds = vi.fn()
  easeTo = vi.fn()
  zoomTo = vi.fn()
  resize = vi.fn()
  remove = vi.fn()
  queryRenderedFeatures = vi.fn((): unknown[] => [])
  project = () => ({ x: 0, y: 0 })
  getZoom = () => 4
  isMoving = () => false
  getCanvas = () => this.canvas
  getSource = () => this.source
  getContainer = () => ({ clientWidth: 1000, clientHeight: 600 })

  constructor() {
    FakeMap.instances.push(this)
    queueMicrotask(() => this.fire('style.load'))
  }

  on(type: string, listener: Listener) {
    const listeners = this.listeners.get(type) ?? new Set()
    this.listeners.set(type, listeners.add(listener))
  }

  once(type: string, listener: Listener) {
    this.on(type, listener)
  }

  off(type: string, listener: Listener) {
    this.listeners.get(type)?.delete(listener)
  }

  fire(type: string, event: Record<string, unknown> = {}) {
    this.listeners.get(type)?.forEach((listener) => listener(event))
  }

  countListeners() {
    return [...this.listeners.values()].reduce((total, { size }) => total + size, 0)
  }
}

export { FakeMap as Map }
export const setWorkerUrl = vi.fn()
