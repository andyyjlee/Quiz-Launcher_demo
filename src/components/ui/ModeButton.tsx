import type { ReactNode } from 'react'

interface ModeButtonProps {
  active: boolean
  onClick: () => void
  children: ReactNode
}

export default function ModeButton({ active, onClick, children }: ModeButtonProps) {
  return (
    <button
      onClick={onClick}
      className={`btn-mode ${active ? 'active' : ''}`}
    >
      {children}
    </button>
  )
}
