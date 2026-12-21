import type { SVGProps } from 'react'

export function BrandMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 28 20" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M7 0h7L7 20H0zM21 0h7l-7 20h-7z" />
    </svg>
  )
}
