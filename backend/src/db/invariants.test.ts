import { pool } from './index.js';

async function runInvariantsTest() {
  console.log('Testing Overlap Constraint...');
  const app = await pool.query('SELECT * FROM appointments LIMIT 1');
  const existing = app.rows[0];
  console.log('Existing appointment:', existing.start_time, 'to', existing.end_time);

  let overlapBlocked = false;
  try {
    const overlapStart = new Date(new Date(existing.start_time).getTime() + 10 * 60000).toISOString();
    const overlapEnd = new Date(new Date(existing.end_time).getTime() + 10 * 60000).toISOString();
    
    await pool.query(
      `INSERT INTO appointments (patient_id, location_id, event_type, start_time, end_time, status)
       VALUES ($1, $2, 'consultation', $3, $4, 'scheduled')`,
      [existing.patient_id, existing.location_id, overlapStart, overlapEnd]
    );
  } catch (err: any) {
    if (err.message.includes('conflicting key value') || err.message.includes('no_overlapping_active_appointments')) {
      overlapBlocked = true;
      console.log('PASS: Overlap rejected by PostgreSQL constraint:', err.constraint || err.message);
    } else {
      console.error('Unexpected error:', err.message);
    }
  }

  if (!overlapBlocked) {
    throw new Error('FAIL: Database failed to reject overlapping appointment!');
  }

  console.log('Testing Audit Log Immutability Trigger...');
  let updateBlocked = false;
  try {
    await pool.query("UPDATE audit_logs SET action = 'TAMPERED'");
  } catch (err: any) {
    if (err.message.includes('Audit logs are append-only')) {
      updateBlocked = true;
      console.log('PASS: Audit log modification blocked:', err.message);
    } else {
      console.error('Unexpected error:', err.message);
    }
  }

  if (!updateBlocked) {
    throw new Error('FAIL: Audit log modification was not blocked!');
  }

  console.log('ALL DATABASE INVARIANT TESTS PASSED!');
  await pool.end();
  process.exit(0);
}

runInvariantsTest().catch((e) => {
  console.error(e);
  process.exit(1);
});
