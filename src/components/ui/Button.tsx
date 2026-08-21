import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'accent' | 'plain' | 'danger'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  children: ReactNode
}

// Variants set CSS custom properties that .btn-neo reads, so a theme
// override can never collapse primary / plain / danger into one colour.
const variantClass: Record<Variant, string> = {
  primary:   'btn-neo--primary',
  secondary: 'btn-neo--secondary',
  accent:    'btn-neo--accent',
  plain:     'btn-neo--plain',
  danger:    'btn-neo--danger',
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', children, className = '', ...rest }, ref,
) {
  return (
    <button ref={ref} className={`btn-neo ${variantClass[variant]} ${className}`} {...rest}>
      {children}
    </button>
  )
})

export default Button
