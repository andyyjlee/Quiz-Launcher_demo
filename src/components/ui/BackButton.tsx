interface BackButtonProps {
  onClick: () => void
  label: string
}

export default function BackButton({ onClick, label }: BackButtonProps) {
  return (
    <button onClick={onClick} className="back-btn">
      {label}
    </button>
  )
}
