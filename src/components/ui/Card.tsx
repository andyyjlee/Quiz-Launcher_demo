import type { ReactNode } from 'react'

interface CardProps {
  children: ReactNode
  /** Whole card scrolls as one block (legacy behaviour). */
  scrollable?: boolean
  /**
   * Pinned action area. When provided the card becomes a flex column:
   * `children` scroll inside `.card-body`, `footer` stays fixed at the
   * bottom (`flex-shrink: 0`) so buttons never get pushed off-screen
   * when the mobile keyboard opens or the viewport gets short.
   */
  footer?: ReactNode
  className?: string
}

export default function Card({ children, scrollable, footer, className = '' }: CardProps) {
  if (footer !== undefined) {
    return (
      <div className={`card card-flex ${className}`}>
        <div className="card-body">{children}</div>
        <div className="card-footer">{footer}</div>
      </div>
    )
  }

  return (
    <div className={`card ${scrollable ? 'card-scroll' : ''} ${className}`}>
      {children}
    </div>
  )
}
