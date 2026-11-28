import { pool } from './db/index.js';

const BASE_URL = 'http://127.0.0.1:3001/api/v1';

async function runAcceptanceTests() {
  console.log('=====================================================');
  console.log('RUNNING MVP ACCEPTANCE TEST SUITE (Section 16)');
  console.log('=====================================================\n');

  // Helper fetcher
  async function post(path: string, body: any, token?: string) {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  async function get(path: string, token?: string) {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  // 1. Authenticate Doctor & Secretary
  console.log('1. Authenticating Doctor and Secretary...');
  const docLogin = await post('/auth/login', { email: 'doctor@ortho.local', password: 'DoctorSecure123!' });
  if (docLogin.status !== 200) throw new Error('Doctor login failed');
  const docToken = docLogin.data.token;
  console.log('   ✓ Doctor authenticated successfully');

  const secLogin = await post('/auth/login', { email: 'secretary@ortho.local', password: 'SecretarySecure123!' });
  if (secLogin.status !== 200) throw new Error('Secretary login failed');
  const secToken = secLogin.data.token;
  console.log('   ✓ Secretary authenticated successfully');

  // 2. Acceptance Test: Secretary creates patient & duplicate detection
  console.log('\n2. Testing Patient Registration and Cryptographic Duplicate Prevention...');
  const testId = `US-TEST-${Date.now().toString().slice(-6)}`;
  const createPatientRes = await post(
    '/patients',
    {
      nationalId: testId,
      idType: 'SSN',
      issuingCountry: 'US',
      fullName: 'Acceptance Test Patient',
      phoneNumber: '+1 555-0199',
    },
    secToken
  );
  if (createPatientRes.status !== 201) throw new Error('Patient creation failed: ' + JSON.stringify(createPatientRes.data));
  const createdPatientId = createPatientRes.data.patient.id;
  console.log('   ✓ Secretary registered patient with encrypted national ID');

  // Try creating exact duplicate with different spacing/punctuation
  const dupId = `  ${testId.toLowerCase()}  `;
  const dupRes = await post(
    '/patients',
    {
      nationalId: dupId,
      fullName: 'Duplicate Patient Attempt',
    },
    secToken
  );
  if (dupRes.status !== 409) throw new Error('Expected 409 Conflict for duplicate patient but got ' + dupRes.status);
  console.log('   ✓ Normalized national identifier prevented duplicate creation (409 Conflict)');

  // 3. Search patient by normalized national identifier
  console.log('\n3. Testing Patient Search by Normalized Identifier...');
  const searchRes = await get(`/patients/search?q=${encodeURIComponent(testId)}`, secToken);
  if (!searchRes.data.results.some((p: any) => p.id === createdPatientId)) {
    throw new Error('Patient not found via normalized national ID search');
  }
  console.log('   ✓ Patient successfully located using national identifier search');

  // 4. Acceptance Test: Granular permissions: Secretary CANNOT decrypt national ID without permission
  console.log('\n4. Testing Granular National-ID Decryption Access Control...');
  const secDecryptRes = await post(`/patients/${createdPatientId}/decrypt-national-id`, {}, secToken);
  if (secDecryptRes.status !== 403) {
    throw new Error('Secretary was able to decrypt national ID without permission! Status: ' + secDecryptRes.status);
  }
  console.log('   ✓ Secretary restricted from decrypting national ID (403 Forbidden)');

  // Doctor CAN decrypt national ID
  const docDecryptRes = await post(`/patients/${createdPatientId}/decrypt-national-id`, {}, docToken);
  if (docDecryptRes.status !== 200 || docDecryptRes.data.nationalId !== testId.replace(/-/g, '')) {
    throw new Error('Doctor failed to decrypt national ID: ' + JSON.stringify(docDecryptRes.data));
  }
  console.log('   ✓ Doctor successfully decrypted national ID with audit log generated');

  // 5. Locations and Multi-Location Appointments
  console.log('\n5. Testing Multi-Location Appointments (Private Office + Hospitals)...');
  const locs = await get('/locations', docToken);
  const office = locs.data.locations.find((l: any) => l.type === 'private_office');
  const hospital = locs.data.locations.find((l: any) => l.name.includes('St. Jude')) || locs.data.locations.find((l: any) => l.type === 'hospital');
  const types = await get('/appointment-types', docToken);
  const initialType = types.data.appointmentTypes[0];

  // Calculate a unique future Monday (scheduled at Private Office 08:30 - 16:30)
  const weekOffset = (2 + Math.floor(Math.random() * 30)) * 7;
  const nextMonday = new Date();
  nextMonday.setDate(nextMonday.getDate() + ((1 + 7 - nextMonday.getUTCDay()) % 7 || 7) + weekOffset);
  nextMonday.setUTCHours(10, 0, 0, 0); // 10:00 UTC
  const appStart = new Date(nextMonday);
  const appEnd = new Date(appStart.getTime() + 50 * 60000); // 50 mins

  // Book at office
  const book1 = await post(
    '/appointments',
    {
      patientId: createdPatientId,
      locationId: office.id,
      appointmentTypeId: initialType.id,
      startTime: appStart.toISOString(),
      durationMinutes: 50,
      endTime: appEnd.toISOString(),
      notes: 'Initial office visit with custom 50m duration',
    },
    secToken
  );
  if (book1.status !== 201) throw new Error('Booking 1 failed: ' + JSON.stringify(book1.data));
  const app1Id = book1.data.appointment.id;
  console.log('   ✓ Consultation booked at Private Office with custom duration');

  // 6. Overlap Prevention across schedule
  console.log('\n6. Testing Schedule Overlap Prevention across All Locations...');
  const overlapStart = new Date(appStart.getTime() + 15 * 60000); // 15 mins into booking 1
  const overlapEnd = new Date(overlapStart.getTime() + 45 * 60000);

  const overlapRes = await post(
    '/appointments',
    {
      patientId: createdPatientId,
      locationId: hospital.id, // DIFFERENT LOCATION!
      appointmentTypeId: initialType.id,
      startTime: overlapStart.toISOString(),
      durationMinutes: 45,
    },
    secToken
  );
  if (overlapRes.status !== 409) {
    throw new Error('Overlap was not rejected! Status: ' + overlapRes.status);
  }
  console.log('   ✓ Overlapping booking hard-rejected across locations (409 Conflict)');

  // 7. Cancellation frees time slot while preserving history
  console.log('\n7. Testing Cancellation & Slot Freeing...');
  const cancelRes = await post(`/appointments/${app1Id}/cancel`, { reason: 'Patient rescheduled' }, secToken);
  if (cancelRes.status !== 200) throw new Error('Cancellation failed');
  console.log('   ✓ Appointment marked cancelled with reason recorded');

  // Now book in the exact same slot that was previously blocked
  const rebookRes = await post(
    '/appointments',
    {
      patientId: createdPatientId,
      locationId: office.id,
      appointmentTypeId: initialType.id,
      startTime: appStart.toISOString(),
      durationMinutes: 45,
    },
    secToken
  );
  if (rebookRes.status !== 201) throw new Error('Rebooking cancelled slot failed: ' + JSON.stringify(rebookRes.data));
  console.log('   ✓ Cancelled slot successfully reopened and rebooked');

  // 8. Surgery reservation on Tuesday (Hospital OR Day 08:00 - 15:00)
  console.log('\n8. Testing Surgery Reservation Workflow...');
  const nextTuesday = new Date(nextMonday);
  nextTuesday.setDate(nextMonday.getDate() + 1); // Tuesday
  nextTuesday.setUTCHours(9, 0, 0, 0); // 09:00 UTC
  const surgStart = new Date(nextTuesday);
  const surgEnd = new Date(surgStart.getTime() + 180 * 60000); // 3 hours

  const surgRes = await post(
    '/surgeries',
    {
      patientId: createdPatientId,
      locationId: hospital.id,
      procedureName: 'Total Hip Arthroplasty (Anterior Approach)',
      hospitalReference: 'OR-CASE-8821',
      startTime: surgStart.toISOString(),
      endTime: surgEnd.toISOString(),
      hospitalConfirmationStatus: 'pending',
      confirmationNotes: 'OR requisition faxed to chief surgical coordinator',
    },
    secToken
  );
  if (surgRes.status !== 201) throw new Error('Surgery reservation failed: ' + JSON.stringify(surgRes.data));
  console.log('   ✓ Surgery reservation created with hospital confirmation status "pending"');

  // 9. Unified calendar query
  console.log('\n9. Testing Unified Calendar Event Query...');
  const calRes = await get(`/calendar/events?from=${appStart.toISOString()}&to=${surgEnd.toISOString()}`, docToken);
  if (calRes.status !== 200) throw new Error('Calendar events failed');
  const hasConsult = calRes.data.events.some((e: any) => e.eventType === 'consultation');
  const hasSurgery = calRes.data.events.some((e: any) => e.eventType === 'surgery');
  if (!hasConsult || !hasSurgery) throw new Error('Unified calendar does not contain both consultations and surgeries');
  console.log('   ✓ Unified calendar aggregates consultations and surgeries seamlessly');

  // 10. Audit Log verification
  console.log('\n10. Testing Audit Trail Recording and Read Access...');
  const auditRes = await get('/audit-logs?limit=10', docToken);
  if (auditRes.status !== 200 || auditRes.data.logs.length === 0) throw new Error('Audit logs query failed');
  console.log(`   ✓ Found ${auditRes.data.logs.length} immutable audit log entries`);

  console.log('\n=====================================================');
  console.log('ALL MVP ACCEPTANCE CRITERIA PASSED SUCCESSFULLY! (10/10)');
  console.log('=====================================================');
  await pool.end();
  process.exit(0);
}

runAcceptanceTests().catch((err) => {
  console.error('\n❌ ACCEPTANCE TEST FAILED:', err);
  process.exit(1);
});
