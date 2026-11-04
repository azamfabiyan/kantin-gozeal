'use client'

import { useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'

const THEME_STORAGE_KEY = 'kantinku_theme'

type Theme = 'light' | 'dark'

// ===== Module-level store (singleton, browser-only) =====
let currentTheme: Theme = 'light'
const subscribers = new Set<() => void>()

function applyTheme(theme: Theme) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (theme === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
  // Update theme-color meta for mobile
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#0a0a0a' : '#1a1a1a')
  }
}

function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light'
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    if (stored === 'dark' || stored === 'light') return stored
  } catch {}
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark'
  }
  return 'light'
}

// Initialize module state on the client. The inline script in layout.tsx
// has already applied the class to <html> before React hydrates, so reading
// from the DOM here is consistent.
if (typeof window !== 'undefined') {
  currentTheme = document.documentElement.classList.contains('dark') ? 'dark' : 'light'
  // Guard: if for some reason the inline script didn't run, fall back
  if (!document.documentElement.classList.contains('dark') && !document.documentElement.classList.contains('light')) {
    currentTheme = getInitialTheme()
    applyTheme(currentTheme)
  }
}

function subscribe(cb: () => void): () => void {
  subscribers.add(cb)
  return () => {
    subscribers.delete(cb)
  }
}

function getSnapshot(): Theme {
  return currentTheme
}

function getServerSnapshot(): Theme {
  return 'light'
}

function setTheme(next: Theme) {
  currentTheme = next
  applyTheme(next)
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next)
  } catch {}
  subscribers.forEach((cb) => cb())
}

/**
 * Toggle dark/light mode.
 * Uses simple class toggle on <html> and persists to localStorage.
 * No provider needed - first paint handled by inline script in layout.
 */
export function ThemeToggle({ className }: { className?: string }) {
  // useSyncExternalStore avoids setState-in-effect lint issues and keeps
  // the icon in sync with the actual <html> class.
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  const toggle = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark')
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
      title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
      className={cn(
        'inline-flex items-center justify-center h-9 w-9 rounded-md bg-white/15 hover:bg-white/25 transition-colors text-white',
        className,
      )}
    >
      {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  )
}
