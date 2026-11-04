'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useAdmin } from '@/stores/router'
import { api } from '@/lib/api'
import { AdminLayout } from './AdminLayout'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Search, Plus, Pencil, Trash2, Utensils, CupSoda, Info, Users, Loader2,
  UserCheck, UserX, Cake, Check, RotateCcw,
} from 'lucide-react'
import { toast } from 'sonner'
import { useWebSocket } from '@/hooks/use-websocket'
import { formatDateOfBirth, formatPeriod } from '@/lib/auth-client'
import type { EmployeeWithPickups } from '@/lib/types'
import { cn } from '@/lib/utils'

export function AdminEmployees() {
  const setRoute = useRouter((s) => s.setRoute)
  const admin = useAdmin((s) => s.admin)
  const [employees, setEmployees] = useState<EmployeeWithPickups[]>([])
  const [activePeriod, setActivePeriod] = useState('')
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [editTarget, setEditTarget] = useState<EmployeeWithPickups | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<EmployeeWithPickups | null>(null)
  // Form hanya nama + active (TANPA dateOfBirth - karyawan isi sendiri saat login pertama)
  const [form, setForm] = useState<{ name: string; active: boolean }>({ name: '', active: true })
  const [saving, setSaving] = useState(false)
  // Filter: 'all' | 'taken' (totalPickups > 0) | 'not_taken' (totalPickups === 0)
  const [filter, setFilter] = useState<'all' | 'taken' | 'not_taken'>('all')
  // Reset DOB target
  const [resetDobTarget, setResetDobTarget] = useState<EmployeeWithPickups | null>(null)
  const [resettingDob, setResettingDob] = useState(false)

  const fetchData = useCallback(async () => {
    if (!admin) {
      setRoute('admin/login')
      return
    }
    setLoading(true)
    try {
      const res = await api.listEmployees()
      setEmployees(res.employees)
      setActivePeriod(res.activePeriod)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat data karyawan')
    } finally {
      setLoading(false)
    }
  }, [admin, setRoute])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useWebSocket({
    'employee:changed': () => fetchData(),
    'pickup:created': () => fetchData(),
    'period:reset': () => fetchData(),
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = employees
    if (q) {
      list = list.filter((e) => e.name.toLowerCase().includes(q))
    }
    if (filter === 'taken') {
      list = list.filter((e) => e.totalPickups > 0)
    } else if (filter === 'not_taken') {
      list = list.filter((e) => e.totalPickups === 0)
    }
    return list
  }, [employees, search, filter])

  // Quick stats
  const stats = useMemo(() => {
    const total = employees.length
    const active = employees.filter(e => e.active).length
    const withDob = employees.filter(e => e.dateOfBirth).length
    const withoutDob = total - withDob
    return { total, active, inactive: total - active, withDob, withoutDob }
  }, [employees])

  const openAdd = () => {
    setEditTarget(null)
    setForm({ name: '', active: true })
    setDialogOpen(true)
  }

  const openEdit = (emp: EmployeeWithPickups) => {
    setEditTarget(emp)
    setForm({ name: emp.name, active: emp.active })
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!form.name.trim() || form.name.trim().length < 2) {
      toast.error('Nama minimal 2 karakter')
      return
    }
    setSaving(true)
    try {
      if (editTarget) {
        await api.updateEmployee(editTarget.id, form)
        toast.success('Karyawan diperbarui')
      } else {
        await api.createEmployee(form)
        toast.success('Karyawan ditambahkan')
      }
      setDialogOpen(false)
      await fetchData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.deleteEmployee(deleteTarget.id)
      toast.success('Karyawan dihapus')
      setDeleteTarget(null)
      await fetchData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus')
    } finally {
      setSaving(false)
    }
  }

  const handleResetDob = async () => {
    if (!resetDobTarget) return
    setResettingDob(true)
    try {
      // Send full payload (preserving name + active) with dateOfBirth: null
      await api.resetEmployeeDob(resetDobTarget.id, resetDobTarget.name, resetDobTarget.active)
      toast.success(`Tanggal lahir ${resetDobTarget.name} direset. Karyawan akan diminta mengisi ulang saat login berikutnya.`)
      setResetDobTarget(null)
      await fetchData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal reset tanggal lahir')
    } finally {
      setResettingDob(false)
    }
  }

  if (!admin) {
    return (
      <AdminLayout title="Karyawan">
        <div className="text-center py-12">Mengarahkan ke login...</div>
      </AdminLayout>
    )
  }

  return (
    <AdminLayout title="Karyawan" activeTab="employees">
      <div className="space-y-4">
        {/* Header - compact */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold truncate">Karyawan</h1>
            <p className="text-xs text-muted-foreground">Periode: {formatPeriod(activePeriod)}</p>
          </div>
          <Button onClick={openAdd} size="sm" className="brand-gradient text-white shrink-0">
            <Plus className="w-4 h-4 mr-1" />
            Tambah
          </Button>
        </div>

        {/* Stats - compact grid */}
        <div className="grid grid-cols-4 gap-2">
          <div className="bg-card border rounded-lg p-2 sm:p-3">
            <div className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="text-[10px] sm:text-xs text-muted-foreground font-medium">Total</span>
            </div>
            <p className="text-lg sm:text-xl font-bold mt-0.5">{stats.total}</p>
          </div>
          <div className="bg-card border rounded-lg p-2 sm:p-3">
            <div className="flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="text-[10px] sm:text-xs text-muted-foreground font-medium">Aktif</span>
            </div>
            <p className="text-lg sm:text-xl font-bold mt-0.5">{stats.active}</p>
          </div>
          <div className="bg-card border rounded-lg p-2 sm:p-3">
            <div className="flex items-center gap-1.5">
              <Cake className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="text-[10px] sm:text-xs text-muted-foreground font-medium">Punya DOB</span>
            </div>
            <p className="text-lg sm:text-xl font-bold mt-0.5">{stats.withDob}</p>
          </div>
          <div className="bg-card border rounded-lg p-2 sm:p-3">
            <div className="flex items-center gap-1.5">
              <UserX className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="text-[10px] sm:text-xs text-muted-foreground font-medium">Belum DOB</span>
            </div>
            <p className="text-lg sm:text-xl font-bold mt-0.5">{stats.withoutDob}</p>
          </div>
        </div>

        {/* Search - compact */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama karyawan..."
            className="pl-9 h-10"
          />
        </div>

        {/* Filter buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <FilterButton active={filter === 'all'} onClick={() => setFilter('all')} label="Semua" count={stats.total} />
          <FilterButton active={filter === 'taken'} onClick={() => setFilter('taken')} label="Sudah Ambil" count={employees.filter((e) => e.totalPickups > 0).length} />
          <FilterButton active={filter === 'not_taken'} onClick={() => setFilter('not_taken')} label="Belum Ambil" count={employees.filter((e) => e.totalPickups === 0).length} />
        </div>

        {/* Employee List - compact cards */}
        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16" />)}
          </div>
        ) : filtered.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              <Users className="w-10 h-10 mx-auto mb-2 opacity-40" />
              {search ? 'Tidak ada karyawan yang cocok' : 'Belum ada karyawan'}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {filtered.map((e) => (
              <div
                key={e.id}
                className="bg-card border rounded-lg p-3 hover:shadow-sm transition-shadow"
              >
                <div className="flex items-start justify-between gap-2">
                  {/* Left: Name + badges */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-sm sm:text-base truncate">{e.name}</p>
                      {e.active ? (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5">
                          <Check className="w-2.5 h-2.5 mr-0.5" /> Aktif
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-5">
                          <UserX className="w-2.5 h-2.5 mr-0.5" /> Nonaktif
                        </Badge>
                      )}
                      {!e.dateOfBirth && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5">
                          Belum DOB
                        </Badge>
                      )}
                    </div>
                    {/* Info row - compact */}
                    <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Utensils className="w-3 h-3" />
                        {e.foodPickups} diambil
                      </span>
                      <span className="flex items-center gap-1">
                        <CupSoda className="w-3 h-3" />
                        {e.drinkPickups} diambil
                      </span>
                      {e.dateOfBirth && (
                        <span className="flex items-center gap-1">
                          <Cake className="w-3 h-3" />
                          {formatDateOfBirth(e.dateOfBirth)}
                        </span>
                      )}
                    </div>
                  </div>
                  {/* Right: Actions - Edit, Reset DOB (if has DOB) & Hapus */}
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="icon-btn h-8 w-8 p-0"
                      onClick={() => openEdit(e)}
                      title="Edit Karyawan"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    {e.dateOfBirth && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="icon-btn h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                        onClick={() => setResetDobTarget(e)}
                        title="Reset Tanggal Lahir"
                        aria-label="Reset tanggal lahir"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="icon-btn h-8 w-8 p-0 text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(e)}
                      title="Hapus Karyawan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Info note - compact */}
        <div className="flex items-start gap-2 p-2.5 rounded-md bg-muted/50 text-xs text-muted-foreground">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <p>
            Karyawan mengisi tanggal lahir sendiri saat login pertama. Tanggal lahir disimpan otomatis dan digunakan untuk login berikutnya.
          </p>
        </div>
      </div>

      {/* Add/Edit dialog - TANPA DateOfBirthPicker */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">{editTarget ? 'Edit Karyawan' : 'Tambah Karyawan'}</DialogTitle>
            <DialogDescription className="text-xs">
              {editTarget ? 'Perbarui data karyawan' : 'Isi data karyawan baru. Kode akan dibuat otomatis.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Nama Lengkap <span className="text-destructive">*</span></label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Nama lengkap"
                className="h-10"
              />
            </div>
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-md bg-muted/50">
              <div>
                <label className="text-sm font-medium">Status Aktif</label>
                <p className="text-xs text-muted-foreground">Karyawan nonaktif tidak bisa login</p>
              </div>
              <Switch checked={form.active} onCheckedChange={(c) => setForm({ ...form, active: c })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>Batal</Button>
            <Button onClick={handleSave} disabled={saving} className="brand-gradient text-white">
              {saving ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : null}
              {saving ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base">Hapus Karyawan</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Apakah Anda yakin ingin menghapus <strong>{deleteTarget?.name}</strong>? Tindakan ini tidak bisa dibatalkan dan semua riwayat pengambilan akan ikut terhapus.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={saving} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {saving ? 'Menghapus...' : 'Ya, Hapus'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset DOB confirmation */}
      <AlertDialog open={!!resetDobTarget} onOpenChange={(open) => !open && setResetDobTarget(null)}>
        <AlertDialogContent className="max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base flex items-center gap-2">
              <RotateCcw className="w-4 h-4" /> Reset Tanggal Lahir
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Reset tanggal lahir <strong>{resetDobTarget?.name}</strong>? Karyawan akan disuruh isi ulang saat login berikutnya.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={resettingDob}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleResetDob}
              disabled={resettingDob}
              className="brand-gradient text-white"
            >
              {resettingDob ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : null}
              {resettingDob ? 'Memproses...' : 'Ya, Reset'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  )
}

// Small filter button with active state + count badge
function FilterButton({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean
  onClick: () => void
  label: string
  count: number
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors border',
        active
          ? 'bg-primary text-primary-foreground border-primary'
          : 'bg-background hover:bg-accent text-foreground border-border'
      )}
      aria-pressed={active}
    >
      {label}
      <span
        className={cn(
          'inline-flex items-center justify-center min-w-5 h-5 px-1 rounded text-[10px] font-semibold',
          active ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
        )}
      >
        {count}
      </span>
    </button>
  )
}
