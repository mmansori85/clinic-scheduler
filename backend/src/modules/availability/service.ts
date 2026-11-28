import { query } from '../../db/index.js';
import { config } from '../../config/index.js';

export interface AvailabilityCheckResult {
  valid: boolean;
  hasConflict: boolean;
  conflicts: Array<{
    id: string;
    event_type: string;
    start_time: string;
    end_time: string;
    location_name: string;
    patient_name: string;
  }>;
  withinWorkingHours: boolean;
  warning?: string;
  error?: string;
}

export async function checkSurgeonAvailability(
  startTime: Date,
  endTime: Date,
  locationId: string,
  excludeAppointmentId?: string
): Promise<AvailabilityCheckResult> {
  // 1. Conflict Check: Overlapping active appointments across the entire schedule
  let conflictQuery = `
    SELECT a.id, a.event_type, a.start_time, a.end_time,
           l.name as location_name, p.full_name as patient_name
    FROM appointments a
    JOIN locations l ON a.location_id = l.id
    JOIN patients p ON a.patient_id = p.id
    WHERE a.status NOT IN ('cancelled', 'rescheduled')
      AND tstzrange(a.start_time, a.end_time, '[)') && tstzrange($1, $2, '[)')
  `;
  const conflictParams: any[] = [startTime.toISOString(), endTime.toISOString()];

  if (excludeAppointmentId) {
    conflictQuery += ` AND a.id != $3`;
    conflictParams.push(excludeAppointmentId);
  }

  const conflictRes = await query(conflictQuery, conflictParams);
  const hasConflict = conflictRes.rowCount !== null && conflictRes.rowCount > 0;
  const conflicts = conflictRes.rows;

  if (hasConflict) {
    return {
      valid: false,
      hasConflict: true,
      conflicts,
      withinWorkingHours: false,
      error: `Surgeon scheduling conflict: Surgeon already has a ${conflicts[0].event_type} booked with ${conflicts[0].patient_name} at ${conflicts[0].location_name} between ${new Date(conflicts[0].start_time).toLocaleTimeString()} and ${new Date(conflicts[0].end_time).toLocaleTimeString()}.`,
    };
  }

  // 2. Availability Exceptions Check (Blocked dates, vacations, conferences)
  const exceptionRes = await query(
    `SELECT * FROM availability_exceptions
     WHERE (location_id IS NULL OR location_id = $1)
       AND tstzrange(start_datetime, end_datetime, '[)') && tstzrange($2, $3, '[)')`,
    [locationId, startTime.toISOString(), endTime.toISOString()]
  );

  const blockedException = exceptionRes.rows.find(e => e.is_blocked);
  if (blockedException) {
    const isSurgeonWide = !blockedException.location_id;
    return {
      valid: false,
      hasConflict: false,
      conflicts: [],
      withinWorkingHours: false,
      error: isSurgeonWide
        ? `Surgeon is blocked schedule-wide: ${blockedException.reason || 'Surgeon Unavailable / Off-duty'}`
        : `Location is blocked: ${blockedException.reason || 'Location unavailable'}`,
    };
  }

  const extraException = exceptionRes.rows.find(e => !e.is_blocked);
  if (extraException) {
    // Explicit extra hours granted!
    return {
      valid: true,
      hasConflict: false,
      conflicts: [],
      withinWorkingHours: true,
    };
  }

  // 3. Weekly Recurring Availability Rules Check
  // Determine Day of Week (0=Sun, 1=Mon, ..., 6=Sat) in location's timezone or UTC
  const dayOfWeek = startTime.getUTCDay();
  const startHourMin = startTime.toISOString().slice(11, 19); // "HH:MM:SS"
  const endHourMin = endTime.toISOString().slice(11, 19);

  const rulesRes = await query(
    `SELECT * FROM availability_rules
     WHERE location_id = $1
       AND day_of_week = $2
       AND is_active = true
       AND start_time <= $3::time
       AND end_time >= $4::time`,
    [locationId, dayOfWeek, startHourMin, endHourMin]
  );

  const withinWorkingHours = (rulesRes.rowCount ?? 0) > 0;

  if (!withinWorkingHours) {
    if (config.availabilityPolicy === 'reject') {
      return {
        valid: false,
        hasConflict: false,
        conflicts: [],
        withinWorkingHours: false,
        error: `Requested slot (${startHourMin.slice(0, 5)} - ${endHourMin.slice(0, 5)}) is outside configured surgeon operating hours for this location on this day.`,
      };
    } else {
      return {
        valid: true,
        hasConflict: false,
        conflicts: [],
        withinWorkingHours: false,
        warning: `Notice: This booking falls outside standard operating hours for this location.`,
      };
    }
  }

  return {
    valid: true,
    hasConflict: false,
    conflicts: [],
    withinWorkingHours: true,
  };
}
