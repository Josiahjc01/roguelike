/** Duck-typed BitmapText surface used by HighResText adapters (no Phaser import). */
export type BitmapTextLike = {
  setMaxWidth: (w: number, wordWrapCharCode?: number) => unknown
  setCenterAlign: () => unknown
  setTint: (n: number) => unknown
}

export type HighResTextStyleShim = { color: string }

export type AdaptedBitmapText<T extends BitmapTextLike> = T & {
  style: HighResTextStyleShim
  setMaxWidth: (w: number) => AdaptedBitmapText<T>
  setCenterAlign: () => AdaptedBitmapText<T>
  setColor: (c: string) => AdaptedBitmapText<T>
}

export function toColorHex(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`
}

/**
 * Wrap a BitmapText so screens can use HighResText helpers without recursion.
 * Capture native setMaxWidth / setCenterAlign before overriding — assigning then
 * calling `bt.setMaxWidth` again stacks forever (Tavern/Recap crash).
 * Also shim Text-like `style.color` + `setColor` for HUD combo tint updates.
 */
export function adaptBitmapAsHighResText<T extends BitmapTextLike>(bt: T, colorNum: number): AdaptedBitmapText<T> {
  const style: HighResTextStyleShim = { color: toColorHex(colorNum) }
  const nativeSetMaxWidth = bt.setMaxWidth.bind(bt)
  const nativeSetCenterAlign = bt.setCenterAlign.bind(bt)
  const bmp = bt as AdaptedBitmapText<T>
  Object.defineProperty(bmp, 'style', {
    value: style,
    writable: true,
    configurable: true,
    enumerable: true,
  })
  bmp.setCenterAlign = () => {
    nativeSetCenterAlign()
    return bmp
  }
  bmp.setMaxWidth = (w: number) => {
    nativeSetMaxWidth(w)
    return bmp
  }
  bmp.setColor = (c: string) => {
    style.color = c
    const n = Number.parseInt(String(c).replace(/^#/, ''), 16)
    if (Number.isFinite(n)) bt.setTint(n)
    return bmp
  }
  return bmp
}
