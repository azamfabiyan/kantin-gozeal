'use client'

import Image from 'next/image'
import { useRouter, useEmployee } from '@/stores/router'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { ThemeToggle } from './ThemeToggle'
import { useAutoLogout } from '@/hooks/use-auto-logout'

interface EmployeeLayoutProps {
  children: ReactNode
  title?: string
  showBackToLogin?: boolean
}

export function EmployeeLayout({ children, title, showBackToLogin }: EmployeeLayoutProps) {
  const setRoute = useRouter((s) => s.setRoute)
  const employee = useEmployee((s) => s.employee)
  const employeeLogout = useEmployee((s) => s.logout)
  const year = new Date().getFullYear()

  // Auto-logout after 30 minutes of inactivity (only when employee is signed in)
  useAutoLogout({
    enabled: !!employee,
    onLogout: () => {
      employeeLogout()
      toast.info('Sesi karyawan berakhir karena tidak ada aktivitas.')
      setRoute('karyawan/login')
    },
  })

  return (
    <div className="app-shell min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 dark:from-slate-900/30 dark:to-slate-800/30">
      <header className="brand-gradient-employee text-white shadow-md safe-area-top">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 py-3 sm:py-4 flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="bg-white rounded-md p-1 flex items-center">
              <Image src="/gozeal-logo.png" alt="Kantin Gozeal" width={56} height={40} priority />
            </div>
            {title && (
              <span className="text-sm sm:text-base font-semibold hidden xs:inline sm:inline">
                {title}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {showBackToLogin && (
              <button
                onClick={() => setRoute('karyawan/login')}
                className="text-xs sm:text-sm bg-white/20 hover:bg-white/30 transition-colors rounded-md px-3 py-1.5 font-medium"
              >
                Kembali ke Login
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-4 py-4 sm:py-6">
        {children}
      </main>
      <footer className="app-footer text-center text-xs text-muted-foreground py-3 px-3 safe-area-bottom">
        © {year} Kantin Gozeal · Sistem Manajemen Jatah Makanan &amp; Minuman Karyawan
      </footer>
    </div>
  )
}
