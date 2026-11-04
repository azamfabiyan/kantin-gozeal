import { NextRequest } from 'next/server'
import { db, isTurso, turso, toInt, toISO, genId } from '@/lib/db'
import { getAdminFromRequest } from '@/lib/auth'
import { broadcastEvent } from '@/lib/ws-broadcast'
import type { PrismaClient } from '@prisma/client'

export const dynamic = 'force-dynamic'

// DELETE /api/pickups/[id]
// Admin can delete a pickup record (undo wrong pickup).
// Side effects: restore variant stock +1, restore employee balance +1.
// Both Turso (production) and Prisma (local dev) modes supported.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminFromRequest(req)
  if (!admin) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { id } = await params

    if (isTurso && turso) {
      // 1) Lookup pickup (with variant + employee info for audit trail)
      const pickupR = await turso.execute({
        sql: `SELECT p.id, p.employeeId, p.variantId, p.type, p.period, p.timestamp,
                     e.id as e_id, e.name as e_name, e.code as e_code,
                     v.id as v_id, v.name as v_name, v.type as v_type, v.stock as v_stock
              FROM Pickup p
              LEFT JOIN Employee e ON e.id = p.employeeId
              LEFT JOIN Variant v ON v.id = p.variantId
              WHERE p.id = ?`,
        args: [id],
      })
      if (pickupR.rows.length === 0) {
        return Response.json({ error: 'Pickup tidak ditemukan' }, { status: 404 })
      }
      const row = pickupR.rows[0]
      const employeeId = String(row.employeeId)
      const variantId = String(row.variantId)
      const variantName = row.v_name !== null && row.v_name !== undefined ? String(row.v_name) : 'Variant'
      const employeeName = row.e_name !== null && row.e_name !== undefined ? String(row.e_name) : 'Karyawan'
      const employeeCode = row.e_code !== null && row.e_code !== undefined ? String(row.e_code) : ''
      const curStock = toInt(row.v_stock)
      const nowIso = new Date().toISOString()

      // 2) Lookup balance row (if exists)
      const balanceR = await turso.execute({
        sql: 'SELECT id, balance FROM EmployeeBalance WHERE employeeId = ? AND variantId = ?',
        args: [employeeId, variantId],
      })
      const balanceId = balanceR.rows.length > 0 ? String(balanceR.rows[0].id) : null
      const curBalance = balanceR.rows.length > 0 ? toInt(balanceR.rows[0].balance) : 0

      // 3) Atomic batch: delete pickup, restore stock +1, restore balance +1, audit log
      const batchStmts: { sql: string; args: unknown[] }[] = [
        {
          sql: 'DELETE FROM Pickup WHERE id = ?',
          args: [id],
        },
        {
          sql: 'UPDATE Variant SET stock = ?, updatedAt = ? WHERE id = ?',
          args: [curStock + 1, nowIso, variantId],
        },
        {
          sql: 'INSERT INTO StockHistory (id, variantId, changeType, amount, oldStock, newStock, note, changedBy, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          args: [
            genId(),
            variantId,
            'ADD',
            1,
            curStock,
            curStock + 1,
            `Pembatalan pengambilan oleh ${employeeName} (${employeeCode}) - dihapus oleh admin`,
            admin.name,
            nowIso,
          ],
        },
      ]
      if (balanceId) {
        batchStmts.push({
          sql: 'UPDATE EmployeeBalance SET balance = ?, updatedAt = ? WHERE id = ?',
          args: [curBalance + 1, nowIso, balanceId],
        })
      } else {
        // Balance row missing (e.g. variant deleted) - create it with balance 1
        batchStmts.push({
          sql: 'INSERT OR IGNORE INTO EmployeeBalance (id, employeeId, variantId, balance, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)',
          args: [genId(), employeeId, variantId, nowIso, nowIso],
        })
      }

      await turso.batch(batchStmts)

      await broadcastEvent('pickup:created', { id, action: 'deleted' })

      return Response.json({
        ok: true,
        message: `Pickup ${variantName} oleh ${employeeName} dibatalkan. Stok & saldo dipulihkan.`,
      })
    }

    // Prisma mode (local dev)
    const pickup = await (db as PrismaClient).pickup.findUnique({
      where: { id },
      include: { employee: true, variant: true },
    })
    if (!pickup) {
      return Response.json({ error: 'Pickup tidak ditemukan' }, { status: 404 })
    }

    await (db as PrismaClient).$transaction(async (tx) => {
      await tx.pickup.delete({ where: { id } })
      if (pickup.variant) {
        await tx.variant.update({
          where: { id: pickup.variantId },
          data: { stock: pickup.variant.stock + 1 },
        })
        await tx.stockHistory.create({
          data: {
            variantId: pickup.variantId,
            changeType: 'ADD',
            amount: 1,
            oldStock: pickup.variant.stock,
            newStock: pickup.variant.stock + 1,
            note: `Pembatalan pengambilan oleh ${pickup.employee?.name ?? 'Karyawan'} (${pickup.employee?.code ?? ''}) - dihapus oleh admin`,
            changedBy: admin.name,
          },
        })
      }
      const balance = await tx.employeeBalance.findUnique({
        where: { employeeId_variantId: { employeeId: pickup.employeeId, variantId: pickup.variantId } },
      })
      if (balance) {
        await tx.employeeBalance.update({
          where: { id: balance.id },
          data: { balance: balance.balance + 1 },
        })
      } else {
        await tx.employeeBalance.create({
          data: { employeeId: pickup.employeeId, variantId: pickup.variantId, balance: 1 },
        })
      }
    })

    await broadcastEvent('pickup:created', { id, action: 'deleted' })

    return Response.json({
      ok: true,
      message: `Pickup ${pickup.variant?.name ?? 'Variant'} oleh ${pickup.employee?.name ?? 'Karyawan'} dibatalkan. Stok & saldo dipulihkan.`,
    })
  } catch (e) {
    console.error('[pickups DELETE]', e)
    return Response.json({ error: 'Gagal menghapus pickup' }, { status: 500 })
  }
}

// Helper exports to keep tree-shaking happy (no-op)
export const _toInt = toInt
export const _toISO = toISO
