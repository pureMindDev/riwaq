import { useEffect, useRef } from 'react'

// A panel that slides up from the bottom (or in from the right) over the page: for settings, audio options and pickers.
// Keyboard: Escape closes it, Tab stays inside it, and focus goes back to what opened it. Phones: the page behind does not scroll.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export default function Sheet({ open, onClose, title, side = 'bottom', children, footer, className = '', testid }) {
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!open) return undefined
    const before = document.activeElement
    document.body.classList.add('sh-lock')
    const el = ref.current
    el?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current() }
      if (e.key === 'Tab' && el) {
        const items = [...el.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null)
        if (!items.length) { e.preventDefault(); return }
        const first = items[0]
        const last = items[items.length - 1]
        if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.classList.remove('sh-lock')
      if (before && document.contains(before)) before.focus?.()
    }
  }, [open])
  if (!open) return null
  return (
    <div className="sh-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={ref} className={`sh sh-${side} ${className}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} data-testid={testid}>
        <div className="sh-head">
          <h2>{title}</h2>
          <button type="button" className="sh-x" aria-label="Close" onClick={onClose}>&times;</button>
        </div>
        <div className="sh-body">{children}</div>
        {footer && <div className="sh-foot">{footer}</div>}
      </div>
    </div>
  )
}
