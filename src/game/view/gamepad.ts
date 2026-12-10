import { session } from '../session'
import { INTERNAL_HEIGHT, INTERNAL_WIDTH } from '../config'

const CURSOR_ID = 97
const DEADZONE = 0.22
const SPEED = 280 // logical px / s at full stick

let attached = false
let cursorEl: HTMLDivElement | null = null
let x = INTERNAL_WIDTH / 2
let y = INTERNAL_HEIGHT / 2
let prevA = false
let hasPad = false
let lastTs = 0

function canvasRect(): DOMRect | null {
  const canvas = document.querySelector('canvas')
  return canvas?.getBoundingClientRect() ?? null
}

function ensureCursor(): HTMLDivElement {
  if (cursorEl) return cursorEl
  const el = document.createElement('div')
  el.id = 'tapkeep-pad-cursor'
  el.setAttribute('aria-hidden', 'true')
  Object.assign(el.style, {
    position: 'fixed',
    width: '14px',
    height: '14px',
    marginLeft: '-7px',
    marginTop: '-7px',
    borderRadius: '50%',
    border: '2px solid #f0d78c',
    background: 'rgba(40, 24, 18, 0.55)',
    pointerEvents: 'none',
    zIndex: '9999',
    display: 'none',
    boxSizing: 'border-box',
  } as CSSStyleDeclaration)
  document.body.appendChild(el)
  cursorEl = el
  return el
}

function placeCursor(): void {
  const rect = canvasRect()
  const el = ensureCursor()
  if (!rect || !hasPad) {
    el.style.display = 'none'
    return
  }
  el.style.display = 'block'
  el.style.left = `${rect.left + (x / INTERNAL_WIDTH) * rect.width}px`
  el.style.top = `${rect.top + (y / INTERNAL_HEIGHT) * rect.height}px`
}

function emit(phase: 'down' | 'up' | 'move'): void {
  session.pointer?.({ id: CURSOR_ID, x, y }, phase)
}

function stick(v: number): number {
  return Math.abs(v) < DEADZONE ? 0 : v
}

function tick(ts: number): void {
  requestAnimationFrame(tick)
  const pads = typeof navigator !== 'undefined' ? navigator.getGamepads?.() ?? [] : []
  const pad = Array.from(pads).find((p) => p && p.connected) ?? null
  const nowPad = Boolean(pad)
  if (nowPad !== hasPad) {
    hasPad = nowPad
    if (hasPad) window.dispatchEvent(new CustomEvent('tapkeep:gamepad', { detail: { connected: true } }))
    else window.dispatchEvent(new CustomEvent('tapkeep:gamepad', { detail: { connected: false } }))
  }
  if (!pad) {
    placeCursor()
    lastTs = ts
    return
  }
  const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0
  lastTs = ts
  const ax = stick(pad.axes[0] ?? 0)
  const ay = stick(pad.axes[1] ?? 0)
  if (ax || ay) {
    x = Math.max(0, Math.min(INTERNAL_WIDTH, x + ax * SPEED * dt))
    y = Math.max(0, Math.min(INTERNAL_HEIGHT, y + ay * SPEED * dt))
    emit('move')
  }
  // South face (A / Cross) → click at cursor. Also map right trigger as rapid tap.
  const aDown = Boolean(pad.buttons[0]?.pressed)
  const rt = (pad.buttons[7]?.value ?? 0) > 0.5
  const press = aDown || rt
  if (press && !prevA) emit('down')
  if (!press && prevA) emit('up')
  prevA = press
  placeCursor()
}

/** Attach once: left-stick cursor + A/RT tap. No-ops when Gamepad API is missing. */
export function attachGamepadBridge(): void {
  if (attached || typeof window === 'undefined' || !navigator.getGamepads) return
  attached = true
  ensureCursor()
  window.addEventListener('gamepadconnected', () => {
    hasPad = true
    window.dispatchEvent(new CustomEvent('tapkeep:gamepad', { detail: { connected: true } }))
  })
  window.addEventListener('gamepaddisconnected', () => {
    hasPad = Array.from(navigator.getGamepads?.() ?? []).some((p) => p && p.connected)
    if (!hasPad) window.dispatchEvent(new CustomEvent('tapkeep:gamepad', { detail: { connected: false } }))
  })
  requestAnimationFrame(tick)
}

export function gamepadConnected(): boolean {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return false
  return Array.from(navigator.getGamepads()).some((p) => p && p.connected)
}
