/** Enterprise 860 · bloque 14: exportación completa de 5000 tarjetas en CSV, XLSX y PDF, con manifiesto verificable. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { exportAttendanceSnapshot } from '../lib/time-tracking/attendance-snapshot-export.mjs';
import { verifyAttendanceArchive } from '../lib/time-tracking/attendance-archive.mjs';

const ROWS = 5000;
const record = i => ({
  employeeName: 'Persona ' + (i % 250), employeeNumber: 'B-' + (i % 250), workDate: '2026-11-' + String(1 + (i % 20)).padStart(2, '0'),
  effectiveStart: '2026-11-01T14:00:00Z', effectiveEnd: '2026-11-01T22:00:00Z', workedMinutes: 480, regularMinutes: 480, overtimeMinutes: i % 3,
  cardStatus: 'APPROVED', scheduledBranch: 'Norte', department: 'Depto ' + (i % 5), departmentAtDate: 'Depto ' + ((i + 1) % 5),
  entryPresence: 'VERIFIED', presenceReview: null, verifiedBranch: 'Norte', entryCapturedAt: null, entryReceivedAt: null, entryTimezone: null,
  exitCapturedAt: null, exitReceivedAt: null, exitTimezone: null,
});
const rows = Array.from({ length: ROWS }, (_, i) => ({ ordinal: i + 1, row_data: record(i) }));

for (const format of ['csv', 'xlsx', 'pdf']) {
  test(`${format}: 5000 rows exported in verified parts`, { timeout: 180_000 }, async () => {
    const stored = new Map();
    const t0 = Date.now();
    const result = await exportAttendanceSnapshot({ format, expectedRows: ROWS, readPage: async (after, limit) => rows.slice(after, after + limit),
      store: { putVerified: async (name, bytes) => stored.set(name, bytes) } });
    const manifest = await verifyAttendanceArchive(stored.get('manifest.json'), result.manifestSha256, async name => stored.get(name));
    assert.equal(manifest.rowCount, ROWS);
    assert.equal(manifest.parts.reduce((n, p) => n + p.rowCount, 0), ROWS, 'no row lost or duplicated across parts');
    const ms = Date.now() - t0;
    console.log(`# ${format}: ${manifest.parts.length} partes, ${ms} ms`);
    assert.ok(ms < 120_000, `${format} tardó ${ms} ms`);
  });
}
