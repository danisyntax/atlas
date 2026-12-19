import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'

export type ThemePref = 'light' | 'dark' | 'system'
type ResolvedTheme = 'light' | 'dark'

interface ThemeCtx {
  pref: ThemePref
  resolved: ResolvedTheme
  setPref: (p: ThemePref, sync?: boolean) => void
  toggle: () => void
}

const Ctx = createContext<ThemeCtx | null>(null)

function systemTheme(): ResolvedTheme {
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyTheme(resolved: ResolvedTheme) {
  document.documentElement.setAttribute('data-theme', resolved)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0b0b0e' : '#f5f5f7')
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(() => {
    try {
      const stored = localStorage.getItem('atlas-theme') as ThemePref | null
      if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
    } catch {}
    return 'system'
  })
  const [system, setSystem] = useState<ResolvedTheme>(systemTheme)
  const resolved: ResolvedTheme = pref === 'system' ? system : pref

  useEffect(() => {
    applyTheme(resolved)
  }, [resolved])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = () => setSystem(mq.matches ? 'dark' : 'light')
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  const setPref = (p: ThemePref, sync = true) => {
    setPrefState(p)
    try {
      localStorage.setItem('atlas-theme', p)
    } catch {}
    if (sync) {
      fetch('/api/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ theme: p }) }).catch(() => {})
    }
  }

  const value = useMemo<ThemeCtx>(() => ({
    pref,
    resolved,
    setPref,
    toggle: () => setPref(resolved === 'dark' ? 'light' : 'dark'),
  }), [pref, resolved])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useTheme(): ThemeCtx {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useTheme outside ThemeProvider')
  return ctx
}
