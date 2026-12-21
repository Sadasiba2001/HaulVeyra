import { useEffect, useState } from 'react'

const SECOND_MS = 1000

function getSecondsUntil(timestamp: number | null): number {
  return timestamp === null ? 0 : Math.max(0, Math.ceil((timestamp - Date.now()) / SECOND_MS))
}

export function useSecondsUntil(timestamp: number | null): number {
  const [seconds, setSeconds] = useState(() => getSecondsUntil(timestamp))
  const isFinished = seconds === 0

  useEffect(() => {
    if (isFinished) return
    const timer = setInterval(() => setSeconds(getSecondsUntil(timestamp)), SECOND_MS)
    return () => clearInterval(timer)
  }, [timestamp, isFinished])

  return seconds
}
