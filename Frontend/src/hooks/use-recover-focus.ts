import { useEffect, useRef } from 'react'

export function useRecoverFocus<T extends HTMLElement>(isEnabled = true) {
  const elementRef = useRef<T>(null)

  useEffect(() => {
    if (isEnabled && document.activeElement === document.body) elementRef.current?.focus()
  }, [isEnabled])

  return elementRef
}
