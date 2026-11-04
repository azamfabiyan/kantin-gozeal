'use client'

import { useEffect, useRef } from 'react'
import { toast } from 'sonner'

interface UseAutoLogoutOptions {
  /** Called when the inactivity timeout fires (e.g. clear session & redirect). */
  onLogout: () => void
  /** Total inactivity ms before logout. Default 30 minutes. */
  timeoutMs?: number
  /** Ms before logout to show a warning toast. Default 5 minutes (5 * 60 * 1000). */
  warningMs?: number
  /** Whether the auto-logout is enabled (e.g. only when authenticated). */
  enabled?: boolean
}

/**
 * Tracks user activity (mousemove, keypress, click, scroll, touchstart).
 * After `timeoutMs` of inactivity, calls `onLogout` and (optionally) shows a
 * warning toast `warningMs` before the deadline.
 *
 * Usage:
 *   useAutoLogout({ onLogout: () => { logout(); setRoute('login') } })
 */
export function useAutoLogout({
  onLogout,
  timeoutMs = 30 * 60 * 1000,
  warningMs = 5 * 60 * 1000,
  enabled = true,
}: UseAutoLogoutOptions) {
  const lastActivityRef = useRef<number>(Date.now())
  const warnedRef = useRef<boolean>(false)
  const onLogoutRef = useRef(onLogout)

  // Keep the latest callback without re-subscribing listeners
  useEffect(() => {
    onLogoutRef.current = onLogout
  }, [onLogout])

  useEffect(() => {
    if (!enabled) return

    const activityEvents: (keyof WindowEventMap)[] = [
      'mousemove',
      'mousedown',
      'keydown',
      'click',
      'scroll',
      'touchstart',
    ]

    const updateActivity = () => {
      lastActivityRef.current = Date.now()
      // Reset warning flag if user becomes active again before timeout
      warnedRef.current = false
    }

    activityEvents.forEach((evt) => {
      window.addEventListener(evt, updateActivity, { passive: true })
    })

    const interval = setInterval(() => {
      const now = Date.now()
      const elapsed = now - lastActivityRef.current
      const timeLeft = timeoutMs - elapsed

      // Show warning toast at warningMs before logout (only once per idle period)
      if (!warnedRef.current && timeLeft <= warningMs && timeLeft > 0) {
        warnedRef.current = true
        const minutesLeft = Math.ceil(timeLeft / 60000)
        toast.warning(
          `Anda akan logout otomatis dalam ${minutesLeft} menit karena tidak ada aktivitas.`,
          { duration: 10000, closeButton: true },
        )
      }

      // Trigger logout when timeout reached
      if (elapsed >= timeoutMs) {
        clearInterval(interval)
        toast.info('Anda telah logout otomatis karena tidak ada aktivitas.', { duration: 6000 })
        try {
          onLogoutRef.current()
        } catch (e) {
          console.error('[useAutoLogout] onLogout threw', e)
        }
      }
    }, 10 * 1000) // check every 10s

    return () => {
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, updateActivity)
      })
      clearInterval(interval)
    }
  }, [enabled, timeoutMs, warningMs])
}
