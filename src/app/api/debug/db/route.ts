import { NextRequest } from 'next/server'
import { isTurso, turso } from '@/lib/db'
import { getAdminFromRequest } from '@/lib/auth'

export const dynamic = 'force-dynamic'

// GET /api/debug/db - admin-only database diagnostics
// TEMPORARY: used to diagnose employee creation failure. Remove after fix.
export async function GET(req: NextRequest) {
  const admin = await getAdminFromRequest(req)
  if (!admin) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const out: Record<string, unknown> = {
    mode: isTurso ? 'turso' : 'prisma-local',
    checks: {},
  }

  if (!isTurso || !turso) {
    return Response.json(out)
  }

  // 1. Schema of Employee table from sqlite_master
  try {
    const r = await turso.execute(
      "SELECT type, name, sql FROM sqlite_master WHERE tbl_name = 'Employee'",
    )
    out.checks.employeeSchema = r.rows.map((row) => ({
      type: String(row.type),
      name: String(row.name),
      sql: row.sql === null ? null : String(row.sql),
    }))
  } catch (e) {
    out.checks.employeeSchema = { error: e instanceof Error ? e.message : String(e) }
  }

  // 2. PRAGMA table_info(Employee) - column list
  try {
    const r = await turso.execute('PRAGMA table_info(Employee)')
    out.checks.employeeColumns = r.rows.map((row) => ({
      cid: Number(row.cid),
      name: String(row.name),
      type: String(row.type),
      notNull: Number(row.notnull),
      defaultValue: row.dflt_value === null ? null : String(row.dflt_value),
      pk: Number(row.pk),
    }))
  } catch (e) {
    out.checks.employeeColumns = { error: e instanceof Error ? e.message : String(e) }
  }

  // 3. Indexes on Employee
  try {
    const r = await turso.execute("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'Employee'")
    out.checks.employeeIndexes = r.rows.map((row) => ({
      name: String(row.name),
      sql: row.sql === null ? null : String(row.sql),
    }))
  } catch (e) {
    out.checks.employeeIndexes = { error: e instanceof Error ? e.message : String(e) }
  }

  // 4. Triggers on Employee
  try {
    const r = await turso.execute("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'Employee'")
    out.checks.employeeTriggers = r.rows.map((row) => ({
      name: String(row.name),
      sql: row.sql === null ? null : String(row.sql),
    }))
  } catch (e) {
    out.checks.employeeTriggers = { error: e instanceof Error ? e.message : String(e) }
  }

  // 5. Test INSERT + rollback (does not leave data behind)
  const testId = `debug-${Date.now()}`
  const testCode = `DBG${Date.now() % 100000}`
  const nowIso = new Date().toISOString()
  try {
    await turso.execute({
      sql: 'INSERT INTO Employee (id, code, name, dateOfBirth, active, createdAt, updatedAt) VALUES (?, ?, ?, NULL, 1, ?, ?)',
      args: [testId, testCode, 'DEBUG TEMP', nowIso, nowIso],
    })
    out.checks.testInsert = { ok: true, note: 'INSERT succeeded - rolled back below' }
    try {
      await turso.execute({ sql: 'DELETE FROM Employee WHERE id = ?', args: [testId] })
      out.checks.testCleanup = { ok: true }
    } catch (e) {
      out.checks.testCleanup = { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  } catch (e) {
    out.checks.testInsert = { ok: false, error: e instanceof Error ? e.message : String(e) }
    // Attempt cleanup in case partial state remains
    try {
      await turso.execute({ sql: 'DELETE FROM Employee WHERE id = ?', args: [testId] })
    } catch {
      /* ignore */
    }
  }

  // 6. Counts
  try {
    const r = await turso.execute('SELECT COUNT(*) as c FROM Employee')
    out.checks.employeeCount = Number(r.rows[0].c)
  } catch (e) {
    out.checks.employeeCount = { error: e instanceof Error ? e.message : String(e) }
  }

  return Response.json(out)
}
