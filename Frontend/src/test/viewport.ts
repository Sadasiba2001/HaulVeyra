const PIXELS_PER_REM = 16

export function setViewportWidth(width: number): void {
  window.matchMedia = (query) => {
    const minimumRem = Number(/min-width: ([\d.]+)rem/.exec(query)?.[1] ?? 0)

    return Object.assign(new EventTarget(), {
      matches: width >= minimumRem * PIXELS_PER_REM,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
    })
  }
}
