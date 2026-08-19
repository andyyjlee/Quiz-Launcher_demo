import type { ReactNode } from 'react'

interface CardProps {
  children: ReactNode
  scrollable?: boolean
  className?: string
}

export default function Card({ children, scrollable, className = '' }: CardProps) {
  return (
    <div className={`card ${scrollable ? 'card-scroll' : ''} ${className}`}>
      {children}
    </div>
  )
}
