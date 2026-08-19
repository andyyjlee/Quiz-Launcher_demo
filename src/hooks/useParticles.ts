import { useRef } from 'react'

const COLORS = ['#FFD23F', '#5B3EFF', '#FF3E9A']

export function useParticles(canvasRef: React.RefObject<HTMLCanvasElement | null>, stageRef: React.RefObject<HTMLDivElement | null>) {
  const rafRef = useRef<number | null>(null)

  function burst(anchorEl: HTMLElement) {
    const canvas = canvasRef.current
    const stage  = stageRef.current
    if (!canvas || !stage) return

    const stageRect = stage.getBoundingClientRect()
    const r = anchorEl.getBoundingClientRect()
    const x = r.left - stageRect.left + r.width / 2
    const y = r.top  - stageRect.top  + r.height / 2
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const particles = Array.from({ length: 16 }, () => ({
      x, y,
      vx: (Math.random() - 0.5) * 7,
      vy: (Math.random() - 0.5) * 7 - 2,
      life: 1,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    }))

    if (rafRef.current) cancelAnimationFrame(rafRef.current)

    function tick() {
      ctx!.clearRect(0, 0, canvas!.width, canvas!.height)
      particles.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.vy += 0.25; p.life -= 0.035
        ctx!.globalAlpha = Math.max(p.life, 0)
        ctx!.fillStyle = p.color
        ctx!.beginPath(); ctx!.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx!.fill()
      })
      ctx!.globalAlpha = 1
      if (particles.some(p => p.life > 0)) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        ctx!.clearRect(0, 0, canvas!.width, canvas!.height)
      }
    }
    rafRef.current = requestAnimationFrame(tick)
  }

  return { burst }
}
