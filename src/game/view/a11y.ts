/** Lightweight screen-reader helpers for pointer-first Phaser UI. */

let live: HTMLElement | null = null
let last = ''
let lastAt = 0

function ensureLive(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  if (live && live.isConnected) return live
  live = document.getElementById('tapkeep-a11y')
  if (!live) {
    live = document.createElement('div')
    live.id = 'tapkeep-a11y'
    live.setAttribute('role', 'status')
    live.setAttribute('aria-live', 'polite')
    live.setAttribute('aria-atomic', 'true')
    live.style.cssText =
      'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;'
    document.body.appendChild(live)
  }
  return live
}

/** Announce a short label for assistive tech (deduped within 400ms). */
export function announce(label: string): void {
  const text = label.trim()
  if (!text) return
  const now = Date.now()
  if (text === last && now - lastAt < 400) return
  last = text
  lastAt = now
  const el = ensureLive()
  if (!el) return
  el.textContent = ''
  // Force a DOM mutation so polite live regions re-announce identical phrases after a gap.
  requestAnimationFrame(() => {
    if (el.isConnected) el.textContent = text
  })
}

export function focusLabel(parts: Array<string | null | undefined>): string {
  return parts.filter((p): p is string => Boolean(p && p.trim())).join(', ')
}
