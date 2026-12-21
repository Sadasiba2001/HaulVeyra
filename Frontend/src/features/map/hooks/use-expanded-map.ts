import { useEffect } from 'react'
import { useMapStore } from '@/stores/map-store'

export function useExpandedMap() {
  const isExpanded = useMapStore((state) => state.isExpanded)
  const setExpanded = useMapStore((state) => state.setExpanded)

  useEffect(() => {
    if (!isExpanded) return
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) setExpanded(false)
    }
    const handleKeyDown = ({ key }: KeyboardEvent) => {
      if (key === 'Escape') setExpanded(false)
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isExpanded, setExpanded])

  const toggleExpanded = () => {
    setExpanded(!isExpanded)
    if (isExpanded && document.fullscreenElement) void document.exitFullscreen()
    if (!isExpanded && document.fullscreenEnabled) {
      document.documentElement.requestFullscreen().catch(() => undefined)
    }
  }

  return { isExpanded, toggleExpanded }
}
