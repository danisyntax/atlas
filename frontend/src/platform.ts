// Platform-aware keyboard helpers: Apple devices use ⌘ in labels, Windows/Linux use Ctrl.
export type ShortcutEventLike = {
  key: string
  code?: string
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
  isComposing?: boolean
}

export function isAppleDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
  const platform = nav.userAgentData?.platform || nav.platform || ''
  if (/mac|iphone|ipad|ipod/i.test(platform)) return true
  if (/win|linux|android|cros/i.test(platform)) return false
  return /mac|iphone|ipad|ipod/i.test(nav.userAgent || '')
}

/** Modifier shown before a "+" in hints: "⌘" on Apple devices, "Ctrl" elsewhere. */
export function modifierLabel(): string {
  return isAppleDevice() ? '⌘' : 'Ctrl'
}

/** Compact shortcut hint such as "⌘K" on Apple devices or "Ctrl+K" on Windows/Linux. */
export function shortcutLabel(key: string): string {
  return isAppleDevice() ? `⌘${key}` : `Ctrl+${key}`
}

/**
 * The usual undo/redo chords on every device: Cmd+Z / Ctrl+Z to undo,
 * Shift+Z or Y with the same modifier to redo. Both primary modifiers are
 * accepted (never together) so external keyboards and cross-device habits work.
 */
export function undoRedoAction(e: ShortcutEventLike): 'undo' | 'redo' | null {
  if (e.isComposing || e.altKey) return null
  if (!(e.metaKey || e.ctrlKey) || (e.metaKey && e.ctrlKey)) return null
  const key = (e.key || '').toLowerCase()
  const code = e.code || ''
  if (key === 'z' || code === 'KeyZ') return e.shiftKey ? 'redo' : 'undo'
  if ((key === 'y' || code === 'KeyY') && !e.shiftKey) return 'redo'
  return null
}
