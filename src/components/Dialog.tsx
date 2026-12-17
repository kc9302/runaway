import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export default function Dialog({ title, eyebrow, onClose, children, busy }: {
  title: string; eyebrow: string; onClose: () => void; children: ReactNode; busy?: boolean
}) {
  const node = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const before = document.activeElement as HTMLElement
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    node.current?.focus()
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) close.current()
      if (e.key !== 'Tab') return
      const targets = [...(node.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, a[href]') || [])]
      const first = targets[0]
      const last = targets[targets.length - 1]
      if (e.shiftKey && (document.activeElement === first || document.activeElement === node.current)) {
        e.preventDefault(); last?.focus()
      } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', key)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', key)
      before?.focus()
    }
  }, [busy])
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose() }}>
    <div className="dialog box" role="dialog" aria-modal="true" aria-labelledby="dialog-title" tabIndex={-1} ref={node}>
      <div className="dialog-title"><div><span className="eyebrow">{eyebrow}</span><h2 id="dialog-title">{title}</h2></div>
        <button className="icon-button" aria-label="닫기" disabled={busy} onClick={onClose}><X size={19}/></button>
      </div>{children}
    </div>
  </div>
}
