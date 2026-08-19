interface BackButtonProps {
  onClick: () => void
  label: string
}

export default function BackButton({ onClick, label }: BackButtonProps) {
  return (
    <button
      onClick={onClick}
      className="bg-white text-ink border-[3px] border-ink rounded-[8px] font-bold text-[0.78rem] px-3 py-[6px] cursor-pointer mb-3"
      style={{ boxShadow: 'var(--shadow-md)', transition: 'transform .08s, box-shadow .08s' }}
      onMouseDown={e => {
        const el = e.currentTarget
        el.style.transform = 'translate(2px,2px)'
        el.style.boxShadow = 'var(--shadow-pressed)'
      }}
      onMouseUp={e => {
        const el = e.currentTarget
        el.style.transform = ''
        el.style.boxShadow = 'var(--shadow-md)'
      }}
    >
      {label}
    </button>
  )
}
