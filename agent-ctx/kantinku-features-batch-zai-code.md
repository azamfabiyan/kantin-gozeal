# Task: Kantin Gozeal - Multiple New Features

## Task ID: `kantinku-features-batch`

## Summary of Work

Added 7 new features to the Kantin Gozeal app (Next.js 16 + Turso/libsql dual-mode + Prisma local). All Indonesian UI, grayscale theme preserved, mobile-friendly, sonner toasts, lucide icons, shadcn components.

### Files Created (NEW)

1. **`src/app/api/pickups/[id]/route.ts`** — `DELETE /api/pickups/[id]` admin endpoint
   - Requires admin auth (`getAdminFromRequest`)
   - Dual-mode: Turso (`turso.batch`) and Prisma (`$transaction`)
   - On delete: restores variant `stock +1`, employee `balance +1`, writes a `StockHistory` audit row (`changeType: 'ADD'`).
   - Returns 404 if pickup missing, 401 if no/invalid admin token.
   - Broadcasts `pickup:created` event (re-used as "data changed" signal so existing WS listeners refetch).

2. **`src/components/kantinku/ThemeToggle.tsx`** — Dark mode toggle button
   - Uses `useSyncExternalStore` (no setState-in-effect lint issues, no provider needed).
   - Toggles `dark` class on `document.documentElement` and persists to `localStorage['kantinku_theme']`.
   - Initial paint handled by inline script in `src/app/layout.tsx` (no flash of unstyled content).
   - Sun/Moon icons from `lucide-react`.

3. **`src/hooks/use-auto-logout.ts`** — Auto-logout hook
   - Tracks `mousemove`, `mousedown`, `keydown`, `click`, `scroll`, `touchstart`.
   - Default 30 min inactivity → calls `onLogout`.
   - Shows warning toast at 25 min ("Anda akan logout otomatis dalam 5 menit").
   - Checks every 10s; `enabled` prop gates the hook (e.g. only when authenticated).

### Files Modified (ADDITIVE only — no existing working code broken)

1. **`src/lib/api.ts`** — Added two client methods:
   - `api.deletePickup(id)` → `DELETE /api/pickups/{id}` (admin token header)
   - `api.resetEmployeeDob(id, currentName, currentActive)` → `PUT /api/employees/{id}` with `{ name, dateOfBirth: null, active }`. Reuses existing PUT endpoint (no API change needed).

2. **`src/components/kantinku/AdminDashboard.tsx`**
   - Added `Trash2` icon import.
   - New state: `deletePickupTarget`, `deletingPickup`.
   - New handler `handleDeletePickup` → calls `api.deletePickup`, refreshes data, toast success/error.
   - Each `<li>` in the "Aktivitas Pengambilan" feed now has a trash button (period badge hidden on mobile to make room).
   - AlertDialog confirmation: "Batalkan Pengambilan" with destructive action button.

3. **`src/components/kantinku/EmployeeDashboard.tsx`**
   - Added `useMemo` and `Search` icon imports.
   - Added `Input` import.
   - New state: `search`.
   - `filteredFood` / `filteredDrink` useMemo — case-insensitive name match.
   - Search input above variant cards with search icon.
   - Shows "Tidak ditemukan variant dengan nama ..." card when both lists empty.
   - Each section shows "Tidak ada makanan/minuman yang cocok" if its filter is empty due to search.

4. **`src/components/kantinku/AdminEmployees.tsx`**
   - Added `RotateCcw` icon and `cn` from `@/lib/utils`.
   - New state: `filter` ('all' | 'taken' | 'not_taken'), `resetDobTarget`, `resettingDob`.
   - `filtered` useMemo now also applies the `filter`:
     - `taken` → `e.totalPickups > 0`
     - `not_taken` → `e.totalPickups === 0`
   - Filter button row above employee list (Semua / Sudah Ambil / Belum Ambil) with count badges.
   - Reset DOB button (RotateCcw icon) only shown for employees that HAVE a DOB.
   - AlertDialog: "Reset Tanggal Lahir" — exact Indonesian text "Reset tanggal lahir [name]? Karyawan akan disuruh isi ulang saat login berikutnya."
   - Toast success on reset.
   - New `FilterButton` sub-component.

5. **`src/components/kantinku/AdminLayout.tsx`**
   - Imported `useAdmin` from router store, `ThemeToggle`, `useAutoLogout`.
   - Wired up auto-logout (only enabled when `admin` is set) → clears admin session + redirect to `admin/login`.
   - `handleLogout` now actually calls `api.adminLogout()` (was calling non-existent `api.logout()` which silently failed — small bug fix to make admin logout properly invalidate token & clear local state).
   - Added `<ThemeToggle />` next to Beranda/Keluar buttons in header.

6. **`src/components/kantinku/EmployeeLayout.tsx`**
   - Imported `useEmployee`, `toast`, `ThemeToggle`, `useAutoLogout`.
   - Wired up auto-logout (only enabled when `employee` is set).
   - Added `<ThemeToggle />` in header.

7. **`src/components/kantinku/AdminReports.tsx`**
   - Added `Printer` icon import.
   - Wrapped main content in `print-area` class.
   - Existing "Export CSV" button kept (now `variant="outline"`); new "Export PDF" button calls `window.print()`.
   - Filters card marked `no-print` (hidden when printing).
   - Added `print-only` header block (hidden on screen, visible on print) showing periode/tipe/datetime.
   - Table column cells changed `hidden sm:table-cell` → `hidden sm:table-cell print:table-cell` so all columns show when printing.

8. **`src/app/globals.css`**
   - Added `.print-only` (display:none on screen) and a full `@media print` block:
     - Forces light theme for print.
     - Hides `header`, `nav`, `footer`, `.no-print`.
     - Uses `visibility: hidden` on `body *` and `visibility: visible` on `.print-area` + descendants.
     - Repositions `.print-area` to top of page.
     - Print-friendly table borders/padding/font-size.
     - Resets card borders/shadows for print.
     - `tr { page-break-inside: avoid }` to keep rows together.
     - `@page { margin: 1.5cm }`.

9. **`src/app/layout.tsx`**
   - Inline script extended to apply theme class before paint (reads `localStorage['kantinku_theme']`, falls back to `prefers-color-scheme`). Existing SW registration preserved.

### Verification

- `bun run lint` → ✅ passes (0 errors, 0 warnings).
- Dev server compiles cleanly (Turbopack).
- Manual API smoke tests via curl:
  - `DELETE /api/pickups/{id}` without token → 401 ✓
  - `DELETE /api/pickups/{id}` with invalid token → 401 ✓
  - `DELETE /api/pickups/{id}` with valid admin token, nonexistent pickup → 404 with `"Pickup tidak ditemukan"` ✓

### Patterns Followed

- Dual-mode DB pattern (`isTurso && turso` first, then Prisma) — matches `src/lib/db.ts`.
- Admin auth via `getAdminFromRequest(req)` — matches existing endpoints.
- API client pattern: `request<T>(url, options)` with `getAdminToken()` header injection — matches `src/lib/api.ts`.
- Indonesian UI text throughout.
- Grayscale slate color palette preserved (no indigo/blue).
- shadcn/ui components used: `AlertDialog`, `Dialog`, `Button`, `Input`, `Badge`, `Card`, `Skeleton`, `Switch`, `Select`.
- `sonner` for toasts.
- `lucide-react` for icons.
- Mobile-first responsive: filter buttons wrap, table cells hide on small screens, icon buttons sized for touch.
