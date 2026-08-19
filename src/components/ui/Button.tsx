import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'accent' | 'plain' | 'danger'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  children: ReactNode
}

const variantClass: Record<Variant, string> = {
  primary:   'bg-primary text-white',
  secondary: 'bg-secondary text-white',
  accent:    'bg-accent text-ink',
  plain:     'bg-white text-ink',
  danger:    'bg-danger text-white',
}

export default function Button({ variant = 'primary', children, className = '', ...rest }: ButtonProps) {
  return (
    <button className={`btn-neo ${variantClass[variant]} ${className}`} {...rest}>
      {children}
    </button>
  )
}
