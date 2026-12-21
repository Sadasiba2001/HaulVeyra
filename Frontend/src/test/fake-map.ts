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
  getCenter = () => ({ lat: 20.5, lng: 80.25 })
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

class FakeOverlay {
  position = { lng: 0, lat: 0 }
  element: HTMLElement
  listeners = new Map<string, () => void>()

  constructor(element: HTMLElement) {
    this.element = element
  }

  setLngLat([lng, lat]: [number, number]) {
    this.position = { lng, lat }
    return this
  }

  getLngLat() {
    return this.position
  }

  addTo() {
    document.body.append(this.element)
    return this
  }

  on(type: string, listener: () => void) {
    this.listeners.set(type, listener)
  }

  remove() {
    this.element.remove()
  }
}

export class FakeMarker extends FakeOverlay {
  static shown: FakeMarker[] = []

  isDraggable: boolean

  constructor({ element, draggable }: { element: HTMLElement; draggable: boolean }) {
    super(element)
    this.isDraggable = draggable
  }

  static find(label: RegExp) {
    return FakeMarker.shown.find(({ element }) =>
      label.test(element.getAttribute('aria-label') ?? ''),
    )
  }

  addTo() {
    FakeMarker.shown.push(this)
    return super.addTo()
  }

  remove() {
    FakeMarker.shown = FakeMarker.shown.filter((marker) => marker !== this)
    super.remove()
  }

  drag(longitude: number, latitude: number) {
    this.setLngLat([longitude, latitude])
    this.listeners.get('dragend')?.()
  }
}

class FakePopup extends FakeOverlay {
  constructor() {
    super(document.createElement('div'))
  }

  setDOMContent(content: HTMLElement) {
    this.element.append(content)
    return this
  }
}

export { FakeMap as Map, FakeMarker as Marker, FakePopup as Popup }
export const setWorkerUrl = vi.fn()
